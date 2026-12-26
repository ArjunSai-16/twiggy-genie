import hashlib
import json
import math
import secrets
import sqlite3
import time
from typing import Any

from backend.app.core.config import PREVIEW_TTL_SECONDS, TRAVEL_MINUTES_PER_KM
from backend.app.db.database import connect

DIETS = {"veg", "nonveg", "jain", "eggetarian"}
TERMINAL_STATUSES = {"DELIVERED", "CANCELLED"}
CITY_CENTERS = {
    "Bengaluru": (12.9716, 77.5946),
    "Mumbai": (19.0760, 72.8777),
    "Delhi": (28.6139, 77.2090),
    "Hyderabad": (17.3850, 78.4867),
    "Chennai": (13.0827, 80.2707),
    "Pune": (18.5204, 73.8567),
}


class CommerceError(Exception):
    def __init__(self, status_code: int, detail: str):
        self.status_code = status_code
        self.detail = detail
        super().__init__(detail)


def _profile(connection: sqlite3.Connection, user_id: str) -> dict[str, Any]:
    row = connection.execute("SELECT * FROM users WHERE id=?", (user_id,)).fetchone()
    if row is None:
        raise CommerceError(404, "User not found.")
    return {
        "id": row["id"],
        "name": row["name"],
        "email": row["email"],
        "diet": row["diet"],
        "allergens": json.loads(row["allergens_json"]),
        "city": row["city"],
        "budget": row["budget"],
        "address": row["address"],
        "address_lat": row["address_lat"],
        "address_lng": row["address_lng"],
    }


def get_profile(user_id: str) -> dict[str, Any]:
    with connect() as connection:
        return _profile(connection, user_id)


def update_profile(user_id: str, changes: dict[str, Any]) -> dict[str, Any]:
    allowed = {"name", "diet", "allergens", "city", "budget", "address", "address_lat", "address_lng"}
    fields = {key: value for key, value in changes.items() if key in allowed}
    if "diet" in fields and fields["diet"] not in DIETS:
        raise CommerceError(422, "Diet must be veg, nonveg, jain, or eggetarian.")
    if "budget" in fields and (not isinstance(fields["budget"], int) or fields["budget"] < 0):
        raise CommerceError(422, "Budget must be a non-negative whole number of rupees.")
    if "allergens" in fields:
        fields["allergens_json"] = json.dumps(sorted({str(x).strip().lower() for x in fields.pop("allergens") if str(x).strip()}))
    if not fields:
        return get_profile(user_id)
    assignments = ",".join(f"{key}=?" for key in fields)
    with connect() as connection:
        connection.execute(
            f"UPDATE users SET {assignments} WHERE id=?",
            (*fields.values(), user_id),
        )
        return _profile(connection, user_id)


def _safe_for_profile(dish: sqlite3.Row | dict[str, Any], profile: dict[str, Any]) -> bool:
    diet = profile["diet"]
    veg_type = dish["veg_type"]
    if diet == "veg" and veg_type != "veg":
        return False
    if diet == "jain" and (veg_type != "veg" or not dish["jain_friendly"]):
        return False
    if diet == "eggetarian" and veg_type == "nonveg":
        return False
    present = {str(item).strip().lower() for item in json.loads(dish["allergens_json"])}
    restricted = {str(item).strip().lower() for item in profile["allergens"]}
    return present.isdisjoint(restricted)


def _restaurant_dict(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "name": row["name"],
        "city": row["city"],
        "cuisine": row["cuisine"],
        "description": row["description"],
        "lat": row["lat"],
        "lng": row["lng"],
        "rating": row["rating"],
        "open_hours": row["open_hours"],
        "is_open": bool(row["is_open"]),
        "price_band": row["price_band"],
    }


def _dish_dict(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "restaurant_id": row["restaurant_id"],
        "name": row["name"],
        "veg_type": row["veg_type"],
        "jain_friendly": bool(row["jain_friendly"]),
        "spice_level": row["spice_level"],
        "allergens": json.loads(row["allergens_json"]),
        "price": row["price"],
        "prep_minutes": row["prep_minutes"],
        "rating": row["rating"],
    }


def _distance_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    radius = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    delta_phi = math.radians(lat2 - lat1)
    delta_lambda = math.radians(lng2 - lng1)
    a = math.sin(delta_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(delta_lambda / 2) ** 2
    return radius * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def travel_minutes(restaurant: sqlite3.Row, profile: dict[str, Any]) -> int:
    target = (profile["address_lat"], profile["address_lng"])
    if target[0] is None or target[1] is None:
        target = CITY_CENTERS.get(profile["city"], (restaurant["lat"], restaurant["lng"]))
    distance = _distance_km(restaurant["lat"], restaurant["lng"], target[0], target[1])
    return math.ceil(distance * TRAVEL_MINUTES_PER_KM)


def estimated_eta(restaurant: sqlite3.Row, dish: sqlite3.Row, profile: dict[str, Any]) -> int:
    return int(dish["prep_minutes"]) + travel_minutes(restaurant, profile)


def _dish_with_eta(row: sqlite3.Row, restaurant: sqlite3.Row, profile: dict[str, Any]) -> dict[str, Any]:
    return {**_dish_dict(row), "eta_minutes": estimated_eta(restaurant, row, profile)}


def search_restaurants(
    user_id: str,
    query: str = "",
    city: str | None = None,
    cuisine: str | None = None,
    max_price: int | None = None,
    min_rating: float | None = None,
    max_eta: int | None = None,
    min_spice: int | None = None,
) -> list[dict[str, Any]]:
    with connect() as connection:
        profile = _profile(connection, user_id)
        selected_city = city or profile["city"]
        restaurants = connection.execute(
            "SELECT * FROM restaurants WHERE city=? ORDER BY rating DESC, id",
            (selected_city,),
        ).fetchall()
        found = []
        needle = query.casefold().strip()
        for restaurant in restaurants:
            if cuisine and restaurant["cuisine"].casefold() != cuisine.casefold():
                continue
            if min_rating is not None and restaurant["rating"] < min_rating:
                continue
            text = f'{restaurant["name"]} {restaurant["cuisine"]}'.casefold()
            dishes = connection.execute("SELECT * FROM dishes WHERE restaurant_id=?", (restaurant["id"],)).fetchall()
            matching = [
                dish for dish in dishes
                if _safe_for_profile(dish, profile)
                and (max_price is None or dish["price"] <= max_price)
                and (min_spice is None or dish["spice_level"] >= min_spice)
                and (not needle or needle in text or needle in dish["name"].casefold())
                and (max_eta is None or estimated_eta(restaurant, dish, profile) <= max_eta)
            ]
            if not matching:
                continue
            best_eta = min(estimated_eta(restaurant, dish, profile) for dish in matching)
            found.append({
                **_restaurant_dict(restaurant),
                "eta_minutes": best_eta,
                "matching_dishes": [_dish_with_eta(dish, restaurant, profile) for dish in matching[:5]],
            })
        return found


def get_menu(user_id: str, restaurant_id: str) -> dict[str, Any]:
    with connect() as connection:
        profile = _profile(connection, user_id)
        restaurant = connection.execute("SELECT * FROM restaurants WHERE id=?", (restaurant_id,)).fetchone()
        if restaurant is None:
            raise CommerceError(404, "Restaurant not found.")
        dishes = connection.execute(
            "SELECT * FROM dishes WHERE restaurant_id=? ORDER BY id", (restaurant_id,)
        ).fetchall()
        return {
            "restaurant": _restaurant_dict(restaurant),
            "items": [
                _dish_with_eta(dish, restaurant, profile)
                for dish in dishes
                if _safe_for_profile(dish, profile)
            ],
        }


def get_catalog(user_id: str, query: str = "") -> list[dict[str, Any]]:
    with connect() as connection:
        profile = _profile(connection, user_id)
        needle = query.casefold().strip()
        rows = connection.execute(
            """SELECT d.*, r.name AS restaurant_name, r.city AS restaurant_city,
                      r.cuisine AS restaurant_cuisine, r.is_open, r.lat AS restaurant_lat,
                      r.lng AS restaurant_lng, r.open_hours
               FROM dishes d JOIN restaurants r ON r.id=d.restaurant_id
               WHERE r.city=? ORDER BY d.id""",
            (profile["city"],),
        ).fetchall()
        result = []
        for row in rows:
            if not _safe_for_profile(row, profile):
                continue
            searchable = f'{row["name"]} {row["restaurant_name"]} {row["restaurant_cuisine"]}'.casefold()
            if needle and needle not in searchable:
                continue
            dish = _dish_dict(row)
            dish.update({
                "restaurant_name": row["restaurant_name"],
                "restaurant_city": row["restaurant_city"],
                "restaurant_cuisine": row["restaurant_cuisine"],
                "restaurant_is_open": bool(row["is_open"]),
                "open_hours": row["open_hours"],
                "eta_minutes": row["prep_minutes"] + travel_minutes(
                    {"lat": row["restaurant_lat"], "lng": row["restaurant_lng"]}, profile
                ),
            })
            result.append(dish)
        return result


def _ensure_cart(connection: sqlite3.Connection, user_id: str) -> int:
    connection.execute(
        "INSERT OR IGNORE INTO carts (user_id,version) VALUES (?,0)", (user_id,)
    )
    return connection.execute("SELECT version FROM carts WHERE user_id=?", (user_id,)).fetchone()["version"]


def _cart(connection: sqlite3.Connection, user_id: str) -> dict[str, Any]:
    version = _ensure_cart(connection, user_id)
    rows = connection.execute(
        """SELECT ci.quantity, d.*, r.name AS restaurant_name, r.city AS restaurant_city,
                  r.cuisine AS restaurant_cuisine, r.is_open, r.lat AS restaurant_lat,
                  r.lng AS restaurant_lng, r.open_hours
           FROM cart_items ci
           JOIN dishes d ON d.id=ci.dish_id
           JOIN restaurants r ON r.id=d.restaurant_id
           WHERE ci.user_id=? ORDER BY d.id""",
        (user_id,),
    ).fetchall()
    items = []
    for row in rows:
        dish = _dish_dict(row)
        dish.update({
            "restaurant_name": row["restaurant_name"],
            "restaurant_city": row["restaurant_city"],
            "restaurant_cuisine": row["restaurant_cuisine"],
            "restaurant_is_open": bool(row["is_open"]),
            "open_hours": row["open_hours"],
        })
        items.append({"dish": dish, "quantity": row["quantity"], "line_total": row["price"] * row["quantity"]})
    subtotal = sum(line["line_total"] for line in items)
    restaurant = None
    eta = None
    if rows:
        restaurant = connection.execute(
            "SELECT * FROM restaurants WHERE id=?", (rows[0]["restaurant_id"],)
        ).fetchone()
        profile = _profile(connection, user_id)
        eta = max(estimated_eta(restaurant, row, profile) for row in rows)
    return {
        "version": version,
        "restaurant": _restaurant_dict(restaurant) if restaurant else None,
        "items": items,
        "subtotal": subtotal,
        "total": subtotal,
        "charges": [],
        "eta_minutes": eta,
        "budget": _profile(connection, user_id)["budget"],
    }


def get_cart(user_id: str) -> dict[str, Any]:
    with connect() as connection:
        return _cart(connection, user_id)


def _set_quantity(connection: sqlite3.Connection, user_id: str, dish_id: str, quantity: int) -> dict[str, Any]:
    if quantity < 0 or quantity > 99:
        raise CommerceError(422, "Quantity must be between 0 and 99.")
    dish = connection.execute("SELECT * FROM dishes WHERE id=?", (dish_id,)).fetchone()
    if dish is None:
        raise CommerceError(404, "Dish not found.")
    restaurant = connection.execute("SELECT * FROM restaurants WHERE id=?", (dish["restaurant_id"],)).fetchone()
    profile = _profile(connection, user_id)
    if quantity:
        if not restaurant["is_open"]:
            raise CommerceError(409, "This restaurant is closed and cannot accept orders.")
        if not _safe_for_profile(dish, profile):
            raise CommerceError(409, "This dish does not meet your saved diet or allergen restrictions.")
        current_restaurant = connection.execute(
            """SELECT DISTINCT d.restaurant_id FROM cart_items ci
               JOIN dishes d ON d.id=ci.dish_id WHERE ci.user_id=?""",
            (user_id,),
        ).fetchall()
        if current_restaurant and current_restaurant[0]["restaurant_id"] != dish["restaurant_id"]:
            raise CommerceError(409, "Your cart already contains items from another restaurant. Clear the cart before switching.")
        connection.execute(
            """INSERT INTO cart_items (user_id,dish_id,quantity) VALUES (?,?,?)
               ON CONFLICT(user_id,dish_id) DO UPDATE SET quantity=excluded.quantity""",
            (user_id, dish_id, quantity),
        )
    else:
        connection.execute("DELETE FROM cart_items WHERE user_id=? AND dish_id=?", (user_id, dish_id))
    connection.execute("UPDATE carts SET version=version+1 WHERE user_id=?", (user_id,))
    connection.execute(
        "UPDATE order_confirmations SET used=1 WHERE user_id=? AND used=0",
        (user_id,),
    )
    return _cart(connection, user_id)


def set_cart_quantity(user_id: str, dish_id: str, quantity: int) -> dict[str, Any]:
    with connect() as connection:
        _ensure_cart(connection, user_id)
        return _set_quantity(connection, user_id, dish_id, quantity)


def add_to_cart(user_id: str, dish_id: str, quantity: int = 1) -> dict[str, Any]:
    if quantity < 1:
        raise CommerceError(422, "Quantity must be at least 1.")
    with connect() as connection:
        _ensure_cart(connection, user_id)
        existing = connection.execute(
            "SELECT quantity FROM cart_items WHERE user_id=? AND dish_id=?",
            (user_id, dish_id),
        ).fetchone()
        target = (existing["quantity"] if existing else 0) + quantity
        return _set_quantity(connection, user_id, dish_id, target)


def clear_cart(user_id: str) -> dict[str, Any]:
    with connect() as connection:
        _ensure_cart(connection, user_id)
        connection.execute("DELETE FROM cart_items WHERE user_id=?", (user_id,))
        connection.execute("UPDATE carts SET version=version+1 WHERE user_id=?", (user_id,))
        connection.execute("UPDATE order_confirmations SET used=1 WHERE user_id=? AND used=0", (user_id,))
        return _cart(connection, user_id)


def preview_order(user_id: str, address: str | None = None) -> dict[str, Any]:
    with connect() as connection:
        cart = _cart(connection, user_id)
        if not cart["items"]:
            raise CommerceError(409, "Add at least one item before reviewing an order.")
        restaurant = connection.execute(
            "SELECT * FROM restaurants WHERE id=?", (cart["restaurant"]["id"],)
        ).fetchone()
        if not restaurant["is_open"]:
            raise CommerceError(409, "This restaurant is closed and cannot accept orders.")
        profile = _profile(connection, user_id)
        resolved_address = (address or profile["address"] or profile["city"]).strip()
        if not resolved_address:
            raise CommerceError(422, "A delivery address is required.")
        confirmation_id = secrets.token_urlsafe(32)
        expires_at = time.time() + PREVIEW_TTL_SECONDS
        connection.execute(
            """INSERT INTO order_confirmations
               (id,user_id,cart_version,total,address,expires_at) VALUES (?,?,?,?,?,?)""",
            (confirmation_id, user_id, cart["version"], cart["total"], resolved_address, expires_at),
        )
        return {
            "confirmation_id": confirmation_id,
            "expires_at": expires_at,
            "cart": cart,
            "address": resolved_address,
            "requires_budget_confirmation": cart["total"] > 2000,
        }


def place_order(user_id: str, confirmation_id: str, confirm_over_2000: bool = False) -> dict[str, Any]:
    with connect() as connection:
        row = connection.execute(
            "SELECT * FROM order_confirmations WHERE id=? AND user_id=?",
            (confirmation_id, user_id),
        ).fetchone()
        if row is None or row["used"] or row["expires_at"] <= time.time():
            raise CommerceError(409, "Order confirmation is missing, expired, or already used. Preview the cart again.")
        cart = _cart(connection, user_id)
        if row["cart_version"] != cart["version"] or row["total"] != cart["total"]:
            raise CommerceError(409, "Your cart changed after review. Preview it again before placing the order.")
        if row["total"] > 2000 and not confirm_over_2000:
            raise CommerceError(409, "This order is over ₹2,000. Ask the user for an additional confirmation.")
        profile = _profile(connection, user_id)
        restaurant = connection.execute(
            "SELECT * FROM restaurants WHERE id=?", (cart["restaurant"]["id"],)
        ).fetchone()
        if not restaurant["is_open"]:
            raise CommerceError(409, "This restaurant is closed and cannot accept orders.")
        for line in cart["items"]:
            dish = connection.execute("SELECT * FROM dishes WHERE id=?", (line["dish"]["id"],)).fetchone()
            if not _safe_for_profile(dish, profile):
                raise CommerceError(409, f'{dish["name"]} no longer meets your saved restrictions.')
        order_id = f"TG-{secrets.token_hex(5).upper()}"
        now = time.time()
        connection.execute(
            """INSERT INTO orders (id,user_id,restaurant_id,status,total,address,created_at,updated_at)
               VALUES (?,?,?,'PLACED',?,?,?,?)""",
            (order_id, user_id, restaurant["id"], cart["total"], row["address"], now, now),
        )
        for line in cart["items"]:
            dish = line["dish"]
            connection.execute(
                """INSERT INTO order_items (order_id,dish_id,dish_name,quantity,unit_price)
                   VALUES (?,?,?,?,?)""",
                (order_id, dish["id"], dish["name"], line["quantity"], dish["price"]),
            )
        connection.execute("UPDATE order_confirmations SET used=1 WHERE id=?", (confirmation_id,))
        connection.execute("DELETE FROM cart_items WHERE user_id=?", (user_id,))
        connection.execute("UPDATE carts SET version=version+1 WHERE user_id=?", (user_id,))
        return get_order(connection, user_id, order_id)


def _advance_orders(connection: sqlite3.Connection, user_id: str | None = None) -> None:
    now = time.time()
    query = "SELECT id,created_at,status FROM orders"
    parameters: tuple[Any, ...] = ()
    if user_id is not None:
        query += " WHERE user_id=?"
        parameters = (user_id,)
    rows = connection.execute(query, parameters).fetchall()
    for row in rows:
        if row["status"] in TERMINAL_STATUSES:
            continue
        elapsed = now - row["created_at"]
        status = "PLACED" if elapsed < 15 else "ACCEPTED" if elapsed < 30 else "PREPARING" if elapsed < 60 else "OUT_FOR_DELIVERY" if elapsed < 120 else "DELIVERED"
        if status != row["status"]:
            connection.execute("UPDATE orders SET status=?,updated_at=? WHERE id=?", (status, now, row["id"]))


def advance_order_lifecycle() -> None:
    with connect() as connection:
        _advance_orders(connection)


def get_order(connection: sqlite3.Connection, user_id: str, order_id: str) -> dict[str, Any]:
    row = connection.execute(
        """SELECT o.*,r.name AS restaurant_name,r.city AS city
           FROM orders o JOIN restaurants r ON r.id=o.restaurant_id
           WHERE o.user_id=? AND o.id=?""",
        (user_id, order_id),
    ).fetchone()
    if row is None:
        raise CommerceError(404, "Order not found.")
    items = connection.execute(
        """SELECT oi.dish_id,oi.dish_name,oi.quantity,oi.unit_price,d.prep_minutes,
                  r.id AS order_restaurant_id
           FROM order_items oi
           JOIN dishes d ON d.id=oi.dish_id
           JOIN restaurants r ON r.id=d.restaurant_id WHERE oi.order_id=?""",
        (order_id,),
    ).fetchall()
    profile = _profile(connection, user_id)
    restaurant = connection.execute("SELECT * FROM restaurants WHERE id=?", (row["restaurant_id"],)).fetchone()
    eta = max((estimated_eta(restaurant, item, profile) for item in items), default=None)
    return {
        "id": row["id"],
        "restaurant_id": row["restaurant_id"],
        "restaurant": row["restaurant_name"],
        "city": row["city"],
        "items": [
            {"dish_id": item["dish_id"], "name": item["dish_name"], "quantity": item["quantity"], "unit_price": item["unit_price"]}
            for item in items
        ],
        "status": row["status"],
        "total": row["total"],
        "address": row["address"],
        "created_at": row["created_at"],
        "eta_minutes": eta,
    }


def list_orders(user_id: str) -> list[dict[str, Any]]:
    with connect() as connection:
        _advance_orders(connection, user_id)
        order_ids = connection.execute(
            "SELECT id FROM orders WHERE user_id=? ORDER BY created_at DESC", (user_id,)
        ).fetchall()
        return [get_order(connection, user_id, row["id"]) for row in order_ids]


def track_order(user_id: str, order_id: str) -> dict[str, Any]:
    with connect() as connection:
        _advance_orders(connection, user_id)
        return get_order(connection, user_id, order_id)


def cancel_order(user_id: str, order_id: str) -> dict[str, Any]:
    with connect() as connection:
        _advance_orders(connection, user_id)
        row = connection.execute(
            "SELECT status FROM orders WHERE id=? AND user_id=?", (order_id, user_id)
        ).fetchone()
        if row is None:
            raise CommerceError(404, "Order not found.")
        if row["status"] != "PLACED":
            raise CommerceError(409, "This order can no longer be cancelled.")
        connection.execute(
            "UPDATE orders SET status='CANCELLED',updated_at=? WHERE id=?",
            (time.time(), order_id),
        )
        return get_order(connection, user_id, order_id)
