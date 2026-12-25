from typing import Literal

from pydantic import BaseModel, Field


Diet = Literal["veg", "jain", "eggetarian", "nonveg"]


class ProfileInput(BaseModel):
    diet: Diet
    allergens: list[str] = Field(default_factory=list)
    city: str
    budget: int = Field(default=500, ge=0)


class SignUpInput(ProfileInput):
    name: str = Field(min_length=1, max_length=100)
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=8, max_length=200)


class LoginInput(BaseModel):
    email: str
    password: str


class ProfileUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    diet: Diet | None = None
    allergens: list[str] | None = None
    city: str | None = None
    budget: int | None = Field(default=None, ge=0)
    address: str | None = None
    address_lat: float | None = Field(default=None, ge=-90, le=90)
    address_lng: float | None = Field(default=None, ge=-180, le=180)


class CartItemInput(BaseModel):
    dish_id: str
    quantity: int = Field(default=1, ge=1, le=99)


class QuantityInput(BaseModel):
    quantity: int = Field(ge=0, le=99)


class PreviewInput(BaseModel):
    address: str | None = None


class PlaceOrderInput(BaseModel):
    confirmation_id: str
    confirm_over_2000: bool = False


class AgentInput(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    conversation_id: str | None = None
