from typing import Literal, Optional
from pydantic import BaseModel, Field

Diet = Literal["veg", "jain", "eggetarian", "nonveg"]

SUPPORTED_CITIES = (
    "Bengaluru",
    "Mumbai",
    "Delhi",
    "Hyderabad",
    "Chennai",
    "Pune",
)


class Restaurant(BaseModel):
    id: str
    name: str
    city: str
    cuisine: str
    description: str
    lat: float
    lng: float
    rating: float
    is_open: bool
    open_hours: Optional[str] = None
    price_band: Optional[int] = Field(default=None, ge=1, le=5)


class Dish(BaseModel):
    id: str
    restaurant_id: str
    name: str
    veg_type: Literal["veg", "egg", "nonveg"]
    jain_friendly: bool
    spice_level: int = Field(ge=0, le=5)
    allergens: Optional[list[str]] = Field(default_factory=list)
    price: float = Field(gt=0)
    prep_minutes: int = Field(ge=1)
    rating: Optional[float] = Field(default=None, ge=0, le=5)


class Profile(BaseModel):
    diet: Diet
    allergens: list[str] = Field(default_factory=list)
    city: str
    budget: float = Field(default=1000.0, gt=0)
    address: Optional[str] = Field(default=None, max_length=240)
    name: Optional[str] = Field(default=None, max_length=100)


class CartItem(BaseModel):
    dish_id: str
    quantity: int = Field(1, ge=0, le=10)


class CartQuantityPatch(BaseModel):
    quantity: int = Field(..., ge=0, le=10)


class OrderPreviewRequest(BaseModel):
    delivery_address: Optional[str] = Field(default=None, max_length=240)


class PlaceOrder(BaseModel):
    confirmation_id: str
    confirm_high_value: bool = False
    delivery_address: Optional[str] = Field(default=None, max_length=240)


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1500)


class GroupOrderCreate(BaseModel):
    title: str = Field(default="Group Feast", min_length=1, max_length=100)
    restaurant_id: Optional[str] = None


class GroupOrderItem(BaseModel):
    dish_id: str
    quantity: int = Field(1, ge=0, le=10)
    participant_name: Optional[str] = Field(default=None, max_length=60)


class GroupOrderPlace(BaseModel):
    confirmation_id: str
    confirm_high_value: bool = False
