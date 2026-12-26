from typing import Optional
from fastapi import APIRouter, Depends, Header, HTTPException
from app.core.security import authenticate, create_user
from app.db.mongodb import get_db
from app.schemas.api import (
    CartItem,
    CartQuantityPatch,
    GroupOrderCreate,
    GroupOrderItem,
    GroupOrderPlace,
    OrderPreviewRequest,
    PlaceOrder,
    Profile,
)
from app.services import catalog, context_suggestions, group_orders, ordering

router = APIRouter(prefix="/api")


def current_user(authorization: Optional[str] = Header(None)):
    user = authenticate(get_db(), authorization)
    if not user:
        raise HTTPException(401, "Invalid or missing bearer token")
    return user


@router.post("/eval/token")
def eval_token(profile: Profile):
    data = profile.model_dump()
    data["allergens"] = [
        a.strip().lower() for a in data.get("allergens", []) if a.strip()
    ]
    token = create_user(get_db(), data)
    return {"token": token}


@router.get("/restaurants")
def search(
    query: str = "",
    max_price: Optional[float] = None,
    min_spice: Optional[int] = None,
    max_eta: Optional[int] = None,
    max_prep_minutes: Optional[int] = None,
    cuisine: Optional[str] = None,
    min_rating: Optional[float] = None,
    include_closed: bool = False,
    veg_only: Optional[bool] = None,
    jain_only: Optional[bool] = None,
    sort_by: Optional[str] = None,
    limit: int = 8,
    lat: Optional[float] = None,
    lng: Optional[float] = None,
    user=Depends(current_user),
):
    return catalog.search_restaurants(
        get_db(),
        user,
        query=query,
        max_price=max_price,
        min_spice=min_spice,
        max_eta=max_eta,
        lat=lat,
        lng=lng,
        limit=limit,
        cuisine=cuisine,
        min_rating=min_rating,
        max_prep_minutes=max_prep_minutes,
        include_closed=include_closed,
        veg_only=veg_only,
        jain_only=jain_only,
        sort_by=sort_by,
    )


@router.get("/restaurants/{restaurant_id}/menu")
def menu(
    restaurant_id: str,
    query: Optional[str] = None,
    veg_only: Optional[bool] = None,
    jain_only: Optional[bool] = None,
    min_spice: Optional[int] = None,
    max_price: Optional[float] = None,
    max_prep_minutes: Optional[int] = None,
    user=Depends(current_user),
):
    return catalog.get_menu(
        get_db(),
        user,
        restaurant_id,
        query=query,
        veg_only=veg_only,
        jain_only=jain_only,
        min_spice=min_spice,
        max_price=max_price,
        max_prep_minutes=max_prep_minutes,
    )


@router.get("/cart")
def cart(user=Depends(current_user)):
    return ordering.view_cart(get_db(), user)


@router.post("/cart")
def add(item: CartItem, user=Depends(current_user)):
    return ordering.add_to_cart(get_db(), user, item.dish_id, item.quantity)


@router.patch("/cart/{dish_id}")
def update_cart_item(dish_id: str, body: CartQuantityPatch, user=Depends(current_user)):
    return ordering.add_to_cart(get_db(), user, dish_id, body.quantity)


@router.delete("/cart/{dish_id}")
def remove_cart_item(dish_id: str, user=Depends(current_user)):
    return ordering.add_to_cart(get_db(), user, dish_id, 0)


@router.delete("/cart")
def empty_cart(user=Depends(current_user)):
    return ordering.clear_cart(get_db(), user)


@router.post("/orders/preview")
def preview(body: Optional[OrderPreviewRequest] = None, user=Depends(current_user)):
    addr = body.delivery_address if body else None
    return ordering.preview_order(get_db(), user, delivery_address=addr)


@router.post("/orders")
def place(body: PlaceOrder, user=Depends(current_user)):
    return ordering.place_order(
        get_db(),
        user,
        body.confirmation_id,
        body.confirm_high_value,
        delivery_address=body.delivery_address,
    )


@router.get("/orders/{order_id}")
def track(order_id: str, user=Depends(current_user)):
    return ordering.track_order(get_db(), user, order_id)


@router.post("/orders/{order_id}/cancel")
def cancel(order_id: str, user=Depends(current_user)):
    return ordering.cancel_order(get_db(), user, order_id)


# --- Bonus: Time & Weather Suggestions ---
@router.get("/suggestions")
def suggestions(user=Depends(current_user)):
    return context_suggestions.get_suggestions(get_db(), user)


# --- Bonus: Group Orders ---
@router.get("/groups")
def my_groups(user=Depends(current_user)):
    return group_orders.list_my_groups(get_db(), user)


@router.post("/groups")
def create_group_order(body: GroupOrderCreate, user=Depends(current_user)):
    return group_orders.create_group(get_db(), user, body.title, body.restaurant_id)


@router.get("/groups/{invite_code}")
def get_group_order(invite_code: str, user=Depends(current_user)):
    return group_orders.get_group(get_db(), user, invite_code)


@router.post("/groups/{invite_code}/join")
def join_group_order(invite_code: str, user=Depends(current_user)):
    return group_orders.join_group(get_db(), user, invite_code)


@router.post("/groups/{invite_code}/items")
def add_group_item(invite_code: str, body: GroupOrderItem, user=Depends(current_user)):
    return group_orders.set_group_item(
        get_db(),
        user,
        invite_code,
        body.dish_id,
        body.quantity,
        body.participant_name,
    )


@router.post("/groups/{invite_code}/preview")
def preview_group_order(invite_code: str, user=Depends(current_user)):
    return group_orders.preview_group(get_db(), user, invite_code)


@router.post("/groups/{invite_code}/place")
def place_group_order(invite_code: str, body: GroupOrderPlace, user=Depends(current_user)):
    return group_orders.place_group(
        get_db(),
        user,
        invite_code,
        body.confirmation_id,
        body.confirm_high_value,
    )
