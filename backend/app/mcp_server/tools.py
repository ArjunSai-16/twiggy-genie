from pydantic import BaseModel, ConfigDict, Field

from backend.app.services import commerce


class ToolInput(BaseModel):
    model_config = ConfigDict(extra="forbid")


class SearchRestaurantsInput(ToolInput):
    query: str = ""
    city: str | None = None
    cuisine: str | None = None
    max_price: int | None = Field(default=None, ge=0)
    min_rating: float | None = Field(default=None, ge=0, le=5)
    max_eta: int | None = Field(default=None, ge=0)
    min_spice: int | None = Field(default=None, ge=1, le=5)


class GetMenuInput(ToolInput):
    restaurant_id: str


class AddToCartInput(ToolInput):
    dish_id: str
    quantity: int = Field(default=1, ge=1, le=99)


class ViewCartInput(ToolInput):
    pass


class SetCartQuantityInput(ToolInput):
    dish_id: str
    quantity: int = Field(ge=0, le=99)


class PreviewOrderInput(ToolInput):
    address: str | None = None


class PlaceOrderInput(ToolInput):
    confirmation_id: str
    confirm_over_2000: bool = False


class OrderIdInput(ToolInput):
    order_id: str


TOOL_INPUTS: dict[str, type[ToolInput]] = {
    "search_restaurants": SearchRestaurantsInput,
    "get_menu": GetMenuInput,
    "add_to_cart": AddToCartInput,
    "view_cart": ViewCartInput,
    "set_cart_quantity": SetCartQuantityInput,
    "preview_order": PreviewOrderInput,
    "place_order": PlaceOrderInput,
    "track_order": OrderIdInput,
    "cancel_order": OrderIdInput,
}

TOOL_DESCRIPTIONS = {
    "search_restaurants": "Search the user's city for restaurants and matching dishes. Every returned dish already respects the user's saved diet and allergens.",
    "get_menu": "Get a restaurant menu. Unsafe dishes for the user's saved diet and allergens are omitted.",
    "add_to_cart": "Add the requested quantity of a safe dish to the user's single-restaurant cart. Server-side restrictions are enforced.",
    "view_cart": "View the user's current cart, subtotal, and delivery estimate.",
    "set_cart_quantity": "Set a cart dish quantity to a number from 0 to 99; use 0 to remove it. Cart safety checks are enforced.",
    "preview_order": "Preview the current cart and obtain an expiring confirmation ID. This does not place an order.",
    "place_order": "Place an order using an unexpired confirmation ID from preview_order. Never call without the user's explicit confirmation.",
    "track_order": "Track the latest status of one of this user's orders.",
    "cancel_order": "Cancel one of this user's orders if it is still in PLACED status.",
}


def execute_tool(user_id: str, name: str, arguments: dict):
    input_model = TOOL_INPUTS.get(name)
    if input_model is None:
        raise commerce.CommerceError(422, f"Unknown commerce tool: {name}.")
    values = input_model.model_validate(arguments).model_dump()
    if name == "search_restaurants":
        return commerce.search_restaurants(user_id, **values)
    if name == "get_menu":
        return commerce.get_menu(user_id, **values)
    if name == "add_to_cart":
        return commerce.add_to_cart(user_id, **values)
    if name == "view_cart":
        return commerce.get_cart(user_id)
    if name == "set_cart_quantity":
        return commerce.set_cart_quantity(user_id, **values)
    if name == "preview_order":
        return commerce.preview_order(user_id, **values)
    if name == "place_order":
        return commerce.place_order(user_id, **values)
    if name == "track_order":
        return commerce.track_order(user_id, **values)
    return commerce.cancel_order(user_id, **values)


def openai_tool_definitions(*, include_place_order: bool = False) -> list[dict]:
    definitions = []
    for name, input_model in TOOL_INPUTS.items():
        if name == "place_order" and not include_place_order:
            continue
        definitions.append({
            "type": "function",
            "function": {
                "name": name,
                "description": TOOL_DESCRIPTIONS[name],
                "parameters": input_model.model_json_schema(),
            },
        })
    return definitions
