import json
import re
import secrets
import time
from collections.abc import Iterator

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from fastapi.responses import StreamingResponse

from backend.app.api.schemas import (
    AgentInput,
    CartItemInput,
    LoginInput,
    PlaceOrderInput,
    PreviewInput,
    ProfileInput,
    ProfileUpdate,
    QuantityInput,
    SignUpInput,
)
from backend.app.core.security import hash_password, issue_token, user_id_for_token, verify_password
from backend.app.db.database import connect, database_integrity_errors
from backend.app.services import commerce


router = APIRouter(prefix="/api")


def current_user(authorization: str | None = Header(default=None)) -> str:
    scheme, _, token = (authorization or "").partition(" ")
    user_id = user_id_for_token(token) if scheme.lower() == "bearer" and token else None
    if user_id is None:
        raise HTTPException(status_code=401, detail="A valid bearer token is required.")
    return user_id


def _new_user(profile: ProfileInput, *, name: str = "Twiggy user", email: str | None = None,
              password_hash: str | None = None) -> str:
    user_id = secrets.token_urlsafe(18)
    with connect() as connection:
        connection.execute(
            """INSERT INTO users
               (id,email,password_hash,name,diet,allergens_json,city,budget,created_at)
               VALUES (?,?,?,?,?,?,?,?,?)""",
            (user_id, email, password_hash, name, profile.diet,
             json.dumps(sorted({item.strip().lower() for item in profile.allergens if item.strip()})),
             profile.city, profile.budget, time.time()),
        )
    return user_id


def _normalize_email(email: str) -> str:
    value = email.strip().casefold()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
        raise HTTPException(status_code=422, detail="Enter a valid email address.")
    return value


@router.post("/eval/token")
def create_eval_token(profile: ProfileInput) -> dict[str, str]:
    user_id = _new_user(profile)
    return {"token": issue_token(user_id)}


@router.post("/auth/signup")
def signup(data: SignUpInput) -> dict:
    email = _normalize_email(data.email)
    profile = ProfileInput(diet=data.diet, allergens=data.allergens, city=data.city, budget=data.budget)
    try:
        user_id = _new_user(profile, name=data.name.strip(), email=email, password_hash=hash_password(data.password))
    except database_integrity_errors() as error:
        raise HTTPException(status_code=409, detail="An account with that email already exists.") from error
    token = issue_token(user_id)
    return {"token": token, "user": commerce.get_profile(user_id)}


@router.post("/auth/login")
def login(data: LoginInput) -> dict:
    email = _normalize_email(data.email)
    with connect() as connection:
        user = connection.execute("SELECT id,password_hash FROM users WHERE email=?", (email,)).fetchone()
    if user is None or not user["password_hash"] or not verify_password(data.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Email or password is incorrect.")
    return {"token": issue_token(user["id"]), "user": commerce.get_profile(user["id"])}


@router.post("/auth/logout")
def logout(authorization: str | None = Header(default=None), user_id: str = Depends(current_user)) -> dict:
    from backend.app.core.security import revoke_token

    token = (authorization or "").partition(" ")[2]
    revoke_token(token)
    return {"ok": True}


@router.get("/me")
def get_me(user_id: str = Depends(current_user)) -> dict:
    return commerce.get_profile(user_id)


@router.patch("/me")
def patch_me(changes: ProfileUpdate, user_id: str = Depends(current_user)) -> dict:
    return commerce.update_profile(user_id, changes.model_dump(exclude_unset=True))


@router.get("/catalog")
def catalog(query: str = "", user_id: str = Depends(current_user)) -> list[dict]:
    return commerce.get_catalog(user_id, query)


@router.get("/restaurants")
def restaurants(
    query: str = "",
    city: str | None = None,
    cuisine: str | None = None,
    max_price: int | None = Query(default=None, ge=0),
    min_rating: float | None = Query(default=None, ge=0, le=5),
    max_eta: int | None = Query(default=None, ge=0),
    min_spice: int | None = Query(default=None, ge=1, le=5),
    user_id: str = Depends(current_user),
) -> list[dict]:
    return commerce.search_restaurants(user_id, query, city, cuisine, max_price, min_rating, max_eta, min_spice)


@router.get("/restaurants/{restaurant_id}/menu")
def menu(restaurant_id: str, user_id: str = Depends(current_user)) -> dict:
    return commerce.get_menu(user_id, restaurant_id)


@router.get("/cart")
def cart(user_id: str = Depends(current_user)) -> dict:
    return commerce.get_cart(user_id)


@router.post("/cart/items")
def cart_add(item: CartItemInput, user_id: str = Depends(current_user)) -> dict:
    return commerce.add_to_cart(user_id, item.dish_id, item.quantity)


@router.put("/cart/items/{dish_id}")
def cart_quantity(dish_id: str, item: QuantityInput, user_id: str = Depends(current_user)) -> dict:
    return commerce.set_cart_quantity(user_id, dish_id, item.quantity)


@router.delete("/cart/items/{dish_id}")
def cart_remove(dish_id: str, user_id: str = Depends(current_user)) -> dict:
    return commerce.set_cart_quantity(user_id, dish_id, 0)


@router.delete("/cart")
def cart_clear(user_id: str = Depends(current_user)) -> dict:
    return commerce.clear_cart(user_id)


@router.post("/orders/preview")
def order_preview(data: PreviewInput, user_id: str = Depends(current_user)) -> dict:
    return commerce.preview_order(user_id, data.address)


@router.post("/orders/place")
def order_place(data: PlaceOrderInput, user_id: str = Depends(current_user)) -> dict:
    return commerce.place_order(user_id, data.confirmation_id, data.confirm_over_2000)


@router.get("/orders")
def orders(user_id: str = Depends(current_user)) -> list[dict]:
    return commerce.list_orders(user_id)


@router.get("/orders/{order_id}")
def track(order_id: str, user_id: str = Depends(current_user)) -> dict:
    return commerce.track_order(user_id, order_id)


@router.post("/orders/{order_id}/cancel")
def cancel(order_id: str, user_id: str = Depends(current_user)) -> dict:
    return commerce.cancel_order(user_id, order_id)


@router.post("/agent/stream")
def agent_stream(data: AgentInput, user_id: str = Depends(current_user)) -> StreamingResponse:
    from backend.app.agent.genie import run_turn

    def events() -> Iterator[str]:
        try:
            for event in run_turn(user_id, data.conversation_id, data.message):
                yield f"data: {json.dumps(event, separators=(',', ':'))}\n\n"
        except commerce.CommerceError as error:
            yield f"data: {json.dumps({'type': 'error', 'message': error.detail})}\n\n"
        yield "data: [DONE]\n\n"

    return StreamingResponse(events(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"})
