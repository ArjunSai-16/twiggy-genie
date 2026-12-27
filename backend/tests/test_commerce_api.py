import copy
import json
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from backend.app.agent import genie as genie_module
from backend.app.db import database
from backend.app.main import app


@pytest.fixture(scope="session")
def client(tmp_path_factory):
    original_database_url = database.DATABASE_URL
    original_database_path = database.DATABASE_PATH
    original_genie_api_key = genie_module.GENIE_API_KEY
    database.DATABASE_URL = None
    genie_module.GENIE_API_KEY = ""
    database.DATABASE_PATH = tmp_path_factory.mktemp("twiggy-test") / "test.sqlite3"
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        database.DATABASE_URL = original_database_url
        database.DATABASE_PATH = original_database_path
        genie_module.GENIE_API_KEY = original_genie_api_key


def token(client: TestClient, **profile) -> str:
    response = client.post(
        "/api/eval/token",
        json={"diet": "veg", "allergens": [], "city": "Bengaluru", "budget": 500, **profile},
    )
    assert response.status_code == 200
    return response.json()["token"]


def headers(value: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {value}"}


def test_eval_token_is_fresh_and_cart_is_user_scoped(client):
    first = token(client)
    second = token(client)
    assert client.get("/api/me", headers=headers(first)).status_code == 200
    assert client.get("/api/me", headers=headers(second)).status_code == 200

    catalog = client.get("/api/catalog", headers=headers(first)).json()
    assert catalog
    dish_id = catalog[0]["id"]
    assert client.post("/api/cart/items", headers=headers(first), json={"dish_id": dish_id}).status_code == 200
    assert client.get("/api/cart", headers=headers(second)).json()["items"] == []


def test_profile_guardrails_confirmation_and_order_item_names(client):
    user_token = token(client, diet="veg", allergens=["peanut"])
    with database.connect() as connection:
        forbidden = connection.execute("SELECT id FROM dishes WHERE veg_type='nonveg' LIMIT 1").fetchone()["id"]
        peanut = connection.execute(
            "SELECT id FROM dishes WHERE allergens_json LIKE '%peanut%' LIMIT 1"
        ).fetchone()["id"]
    for dish_id in (forbidden, peanut):
        response = client.post("/api/cart/items", headers=headers(user_token), json={"dish_id": dish_id})
        assert response.status_code == 409

    allowed = client.get("/api/catalog", headers=headers(user_token)).json()[0]
    assert client.post(
        "/api/cart/items", headers=headers(user_token), json={"dish_id": allowed["id"], "quantity": 1}
    ).status_code == 200
    preview = client.post("/api/orders/preview", headers=headers(user_token), json={}).json()
    invalid = client.post(
        "/api/orders/place", headers=headers(user_token), json={"confirmation_id": "not-a-preview"}
    )
    assert invalid.status_code == 409
    placed = client.post(
        "/api/orders/place", headers=headers(user_token),
        json={"confirmation_id": preview["confirmation_id"]},
    )
    assert placed.status_code == 200
    assert placed.json()["items"][0]["name"] == allowed["name"]
    assert client.get(f"/api/orders/{placed.json()['id']}", headers=headers(user_token)).status_code == 200


def test_expired_budget_or_stale_preview_cannot_place_order(client):
    user_token = token(client, budget=500)
    with database.connect() as connection:
        dish = connection.execute(
            """SELECT d.id FROM dishes d JOIN restaurants r ON r.id=d.restaurant_id
               WHERE d.veg_type='veg' AND r.is_open=1 LIMIT 1"""
        ).fetchone()["id"]
    client.post("/api/cart/items", headers=headers(user_token), json={"dish_id": dish})
    preview = client.post("/api/orders/preview", headers=headers(user_token), json={}).json()
    client.post("/api/cart/items", headers=headers(user_token), json={"dish_id": dish})
    stale = client.post(
        "/api/orders/place", headers=headers(user_token),
        json={"confirmation_id": preview["confirmation_id"]},
    )
    assert stale.status_code == 409


def test_orders_over_2000_require_an_additional_confirmation(client):
    user_token = token(client, budget=3000)
    with database.connect() as connection:
        dish = connection.execute(
            """SELECT d.id,d.price FROM dishes d JOIN restaurants r ON r.id=d.restaurant_id
               WHERE d.veg_type='veg' AND r.is_open=1 AND d.price > 20
               ORDER BY d.price DESC LIMIT 1"""
        ).fetchone()
    quantity = int(2000 / dish["price"]) + 1
    assert quantity <= 99
    added = client.post(
        "/api/cart/items", headers=headers(user_token),
        json={"dish_id": dish["id"], "quantity": quantity},
    )
    assert added.status_code == 200
    preview = client.post("/api/orders/preview", headers=headers(user_token), json={}).json()
    assert preview["cart"]["total"] > 2000

    requires_confirmation = client.post(
        "/api/orders/place", headers=headers(user_token),
        json={"confirmation_id": preview["confirmation_id"]},
    )
    assert requires_confirmation.status_code == 409
    placed = client.post(
        "/api/orders/place", headers=headers(user_token),
        json={"confirmation_id": preview["confirmation_id"], "confirm_over_2000": True},
    )
    assert placed.status_code == 200


def test_profile_update_and_signup_login(client):
    response = client.post(
        "/api/auth/signup",
        json={
            "name": "Asha", "email": "asha@example.com", "password": "secure-pass-123",
            "diet": "jain", "allergens": ["peanut"], "city": "Pune", "budget": 700,
        },
    )
    assert response.status_code == 200
    user_token = response.json()["token"]
    profile = client.patch("/api/me", headers=headers(user_token), json={"address": "Home, Pune"}).json()
    assert profile["address"] == "Home, Pune"
    logged_in = client.post(
        "/api/auth/login", json={"email": "ASHA@example.com", "password": "secure-pass-123"}
    )
    assert logged_in.status_code == 200


def _stream_events(response):
    return [
        json.loads(line[6:])
        for line in response.text.splitlines()
        if line.startswith("data: ") and line[6:] != "[DONE]"
    ]


def test_genie_clarifies_and_requires_order_confirmation(client):
    user_token = token(client, diet="veg", allergens=["dairy"], city="Bengaluru")
    auth = headers(user_token)
    unclear = _stream_events(client.post(
        "/api/agent/stream", headers=auth, json={"message": "something nice"}
    ))
    assert any("would you prefer" in event.get("text", "").casefold() for event in unclear)
    assert client.get("/api/cart", headers=auth).json()["items"] == []

    first = _stream_events(client.post(
        "/api/agent/stream",
        headers=auth,
        json={"message": "a vegetarian dinner without dairy under 350"},
    ))
    assert any(event["type"] == "preview" for event in first)
    assert not any(event["type"] == "order" for event in first)
    conversation_id = next(event["conversation_id"] for event in first if event["type"] == "meta")

    confirmed = _stream_events(client.post(
        "/api/agent/stream",
        headers=auth,
        json={"message": "yes", "conversation_id": conversation_id},
    ))
    order = next(event["order"] for event in confirmed if event["type"] == "order")
    assert order["status"] == "PLACED"


def test_llm_history_omits_old_tool_turns_and_coalesces_unanswered_user_turns(client):
    user_token = token(client)
    user_id = client.get("/api/me", headers=headers(user_token)).json()["id"]
    conversation_id, _ = genie_module._conversation(user_id, None)
    genie_module._save_message(conversation_id, "user", "First request")
    genie_module._save_message(
        conversation_id,
        "assistant",
        "",
        tool_calls=[{
            "id": "call-search",
            "type": "function",
            "function": {"name": "search_restaurants", "arguments": "{}"},
        }],
    )
    genie_module._save_message(
        conversation_id, "tool", '{"ok":true}', tool_call_id="call-search"
    )
    genie_module._save_message(conversation_id, "assistant", "Here is a safe dessert.")
    genie_module._save_message(conversation_id, "user", "A dessert under 150")

    history = genie_module._history(conversation_id)
    assert history == [
        {"role": "user", "content": "First request"},
        {"role": "assistant", "content": "Here is a safe dessert."},
        {"role": "user", "content": "A dessert under 150"},
    ]


def test_postgres_query_adapter_rewrites_placeholders():
    from backend.app.db.database import PostgresConnection, PostgresRow

    statement = PostgresConnection._query(
        "INSERT OR IGNORE INTO carts (user_id,version) VALUES (?,0)", ("user-1",)
    )
    assert statement == (
        "INSERT INTO carts (user_id,version) VALUES (%s,0) ON CONFLICT DO NOTHING"
    )
    named = PostgresConnection._query(
        "INSERT INTO dishes (id,name) VALUES (:id,:name)", {"id": "D1", "name": "Idli"}
    )
    assert named == "INSERT INTO dishes (id,name) VALUES (%(id)s,%(name)s)"
    assert PostgresRow({"dish_id": "D1", "name": "Idli"})[0] == "D1"


def test_llm_tool_calls_share_mcp_services_and_wait_for_yes(client, monkeypatch):
    profile_token = token(client, diet="veg", allergens=["peanut"], city="Bengaluru")
    auth = headers(profile_token)
    with database.connect() as connection:
        rows = connection.execute(
            """SELECT d.id,d.allergens_json FROM dishes d JOIN restaurants r ON r.id=d.restaurant_id
               WHERE r.city='Bengaluru' AND r.is_open=1 AND d.veg_type='veg' ORDER BY d.id"""
        ).fetchall()
    safe_dish = next(
        row["id"] for row in rows
        if "peanut" not in {value.casefold() for value in json.loads(row["allergens_json"])}
    )

    def tool_chunk(name, arguments):
        tool_call = SimpleNamespace(
            index=0,
            id=f"call-{name}",
            function=SimpleNamespace(name=name, arguments=json.dumps(arguments)),
        )
        return SimpleNamespace(
            choices=[SimpleNamespace(
                delta=SimpleNamespace(content=None, tool_calls=[tool_call]),
                finish_reason="tool_calls",
            )],
            usage=None,
        )

    def text_chunk(text):
        return SimpleNamespace(
            choices=[SimpleNamespace(delta=SimpleNamespace(content=text, tool_calls=None), finish_reason="stop")],
            usage=None,
        )

    class FakeCompletions:
        def __init__(self):
            self.round = 0
            self.tool_schemas = []
            self.messages_by_round = []

        def create(self, **kwargs):
            self.tool_schemas = kwargs["tools"]
            self.messages_by_round.append(copy.deepcopy(kwargs["messages"]))
            self.round += 1
            if self.round == 1:
                return iter([tool_chunk("search_restaurants", {"query": ""})])
            if self.round == 2:
                return iter([tool_chunk("add_to_cart", {"dish_id": safe_dish, "quantity": 1})])
            if self.round == 3:
                return iter([tool_chunk("preview_order", {"address": None})])
            return iter([text_chunk("Your safe cart preview is ready. Reply yes to place it.")])

    completions = FakeCompletions()

    class FakeOpenAI:
        def __init__(self, **kwargs):
            self.chat = SimpleNamespace(completions=completions)

        def close(self):
            pass

    monkeypatch.setattr(genie_module, "GENIE_API_KEY", "fake-test-key")
    monkeypatch.setattr(genie_module, "OpenAI", FakeOpenAI)

    first = _stream_events(client.post(
        "/api/agent/stream",
        headers=auth,
        json={"message": "Find a vegetarian option and prepare a preview."},
    ))
    conversation_id = next(event["conversation_id"] for event in first if event["type"] == "meta")
    names = [event["name"] for event in first if event["type"] == "tool"]
    assert names == ["search_restaurants", "add_to_cart", "preview_order"]
    assert all(tool["function"]["name"] != "place_order" for tool in completions.tool_schemas)
    assert completions.messages_by_round[1][-1]["role"] == "tool"
    assert completions.messages_by_round[1][-1]["name"] == "search_restaurants"
    assert not any(event["type"] == "order" for event in first)

    confirmed = _stream_events(client.post(
        "/api/agent/stream",
        headers=auth,
        json={"message": "yes", "conversation_id": conversation_id},
    ))
    assert any(event["type"] == "order" for event in confirmed)
    assert completions.round == 4
