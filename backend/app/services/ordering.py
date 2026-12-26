import hashlib
import json
import time
import uuid
from datetime import datetime, timezone
from typing import Optional
from pymongo.errors import DuplicateKeyError
from app.core.config import settings
from app.services.catalog import CommerceError, eta, location, violations

STATES = [
    "PLACED",
    "ACCEPTED",
    "PREPARING",
    "READY_FOR_PICKUP",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
]
CANCELLABLE_STATES = ("PLACED", "ACCEPTED")
HIGH_VALUE = 2000.0
ALLERGEN_DISCLAIMER = (
    "Listed allergen data cannot rule out kitchen cross-contact."
)


def _iso(ts: float) -> str:
    return datetime.fromtimestamp(ts, tz=timezone.utc).isoformat()


def _items_hash(lines: list[dict]) -> str:
    payload = sorted(
        [(line["dish_id"], line["quantity"], line["price"]) for line in lines]
    )
    return hashlib.sha256(json.dumps(payload).encode("utf-8")).hexdigest()


def _cart(db, user: dict) -> dict:
    cart = db.carts.find_one({"_id": user["_id"]})
    if cart:
        return cart
    try:
        db.carts.insert_one({"_id": user["_id"], "items": {}, "version": 0})
    except DuplicateKeyError:
        pass
    return db.carts.find_one({"_id": user["_id"]})


def _price(db, user: dict, items: dict) -> dict:
    """Re-validate every line against live MongoDB data; never trust client totals."""
    lines = []
    restaurants = {}
    here = location(db, user) if items else None
    max_eta_minutes = 0
    has_unknown_allergen = False

    dish_ids = list(items.keys())
    dish_map = (
        {d["_id"]: d for d in db.dishes.find({"_id": {"$in": dish_ids}})}
        if dish_ids
        else {}
    )
    rest_ids = list({d["restaurant_id"] for d in dish_map.values()})
    rest_map = (
        {r["_id"]: r for r in db.restaurants.find({"_id": {"$in": rest_ids}})}
        if rest_ids
        else {}
    )

    for dish_id, qty in items.items():
        if isinstance(qty, bool) or not isinstance(qty, int) or not 1 <= qty <= 10:
            raise CommerceError("Quantity must be an integer between 1 and 10")
        d = dish_map.get(dish_id)
        if not d:
            raise CommerceError(f"Dish {dish_id} is not available")
        r = rest_map.get(d["restaurant_id"])
        if not r or r.get("is_open") is not True:
            raise CommerceError("This restaurant is currently closed and cannot accept orders")
        if r["city"] != user["city"]:
            raise CommerceError(f"This restaurant is in {r['city']} and does not deliver to {user['city']}")
        bad = violations(user, d)
        if bad:
            raise CommerceError(f'{d["name"]} rejected: {"; ".join(bad)}')

        restaurants[r["id"]] = r
        dish_eta = eta(r, d, here) if here else d["prep_minutes"]
        max_eta_minutes = max(max_eta_minutes, dish_eta)
        allergen_known = isinstance(d.get("allergens"), list)
        if not allergen_known:
            has_unknown_allergen = True

        lines.append(
            {
                "dish_id": dish_id,
                "name": d["name"],
                "price": d["price"],
                "quantity": qty,
                "line_total": round(d["price"] * qty, 2),
                "veg_type": d.get("veg_type"),
                "jain_friendly": bool(d.get("jain_friendly", False)),
                "allergens": d.get("allergens") if allergen_known else None,
                "allergen_data_known": allergen_known,
                "eta_minutes": dish_eta,
            }
        )

    if len(restaurants) > 1:
        raise CommerceError("A cart can hold dishes from only one restaurant")

    subtotal = round(sum(line["price"] * line["quantity"] for line in lines), 2)
    delivery_fee = 0.0
    taxes = 0.0
    total = round(subtotal + delivery_fee + taxes, 2)
    user_budget = float(user.get("budget", 1000))
    if total > user_budget:
        raise CommerceError(
            f"Total ₹{total:g} exceeds your budget of ₹{user_budget:g}"
        )

    restaurant = next(iter(restaurants.values()), None)
    return {
        "restaurant_id": restaurant["id"] if restaurant else None,
        "restaurant_name": restaurant["name"] if restaurant else None,
        "item_count": sum(line["quantity"] for line in lines),
        "items": lines,
        "subtotal": subtotal,
        "delivery_fee": delivery_fee,
        "taxes": taxes,
        "total": total,
        "budget_limit": user_budget,
        "budget_remaining": round(max(0.0, user_budget - total), 2),
        "eta_minutes": max_eta_minutes if lines else None,
        "requires_high_value_confirmation": total > settings.high_value_threshold,
        "has_unknown_allergen_data": has_unknown_allergen,
    }


def _invalidate_user_previews(db, user_id: str, reason: str) -> int:
    res = db.confirmations.update_many(
        {"user_id": user_id, "used": False, "group_id": {"$exists": False}},
        {"$set": {"used": True, "invalidated_reason": reason, "invalidated_at": time.time()}},
    )
    return int(res.modified_count)


def view_cart(db, user: dict) -> dict:
    return _price(db, user, _cart(db, user)["items"])


def add_to_cart(db, user: dict, dish_id: str, quantity: int = 1) -> dict:
    """Sets the quantity of a dish; 0 removes it."""
    clean_id = (dish_id or "").strip()
    if not clean_id:
        raise CommerceError("dish_id is required")
    if isinstance(quantity, bool) or not isinstance(quantity, int) or not 0 <= quantity <= 10:
        raise CommerceError("Quantity must be between 0 and 10")
    cart = _cart(db, user)
    items = dict(cart["items"])
    if quantity == 0 and clean_id not in items:
        return {**_price(db, user, items), "previous_preview_invalidated": False}
    if quantity:
        items[clean_id] = quantity
    else:
        items.pop(clean_id, None)
    priced = _price(db, user, items)
    result = db.carts.update_one(
        {"_id": user["_id"], "version": cart["version"]},
        {"$set": {"items": items}, "$inc": {"version": 1}},
    )
    if not result.modified_count:
        raise CommerceError("Cart changed at the same time, please retry")
    invalidated = _invalidate_user_previews(db, user["_id"], "cart_modified")
    return {**priced, "previous_preview_invalidated": invalidated > 0}


def clear_cart(db, user: dict) -> dict:
    _cart(db, user)
    db.carts.update_one(
        {"_id": user["_id"]},
        {"$set": {"items": {}}, "$inc": {"version": 1}},
    )
    _invalidate_user_previews(db, user["_id"], "cart_cleared")
    return _price(db, user, {})


def preview_order(
    db,
    user: dict,
    delivery_address: Optional[str] = None,
    turn_id: Optional[str] = None,
) -> dict:
    cart = _cart(db, user)
    if not cart["items"]:
        raise CommerceError("Your cart is empty")
    priced = _price(db, user, cart["items"])
    now = time.time()
    expires = now + settings.confirm_ttl
    cid = uuid.uuid4().hex
    addr = (delivery_address or user.get("address") or f"Default address, {user['city']}").strip()

    _invalidate_user_previews(db, user["_id"], "superseded_by_new_preview")
    db.confirmations.insert_one(
        {
            "_id": cid,
            "user_id": user["_id"],
            "version": cart["version"],
            "items_hash": _items_hash(priced["items"]),
            "total": priced["total"],
            "used": False,
            "created": now,
            "expires": expires,
            "expires_at": datetime.fromtimestamp(expires, tz=timezone.utc),
            "delivery_address": addr,
            "created_turn_id": turn_id,
        }
    )

    next_step = (
        f"Show this preview to the user and place the order ONLY after explicit confirmation."
    )
    if priced["total"] > settings.high_value_threshold:
        next_step = (
            f"Order exceeds ₹{settings.high_value_threshold:,.0f}: show this preview and ask for "
            "explicit high-value reconfirmation before calling place_order with confirm_high_value=true."
        )

    return {
        **priced,
        "delivery_address": addr,
        "confirmation_id": cid,
        "expires_in_seconds": settings.confirm_ttl,
        "expires_at": _iso(expires),
        "requires_high_value_confirmation": priced["total"] > settings.high_value_threshold,
        "allergen_disclaimer": ALLERGEN_DISCLAIMER,
        "next_step": next_step,
    }


def place_order(
    db,
    user: dict,
    confirmation_id: str,
    confirm_high_value: bool = False,
    delivery_address: Optional[str] = None,
    current_turn_id: Optional[str] = None,
    idempotency_key: Optional[str] = None,
) -> dict:
    clean_cid = (confirmation_id or "").strip()
    if not clean_cid:
        raise CommerceError("confirmation_id is required")

    clean_idem = (idempotency_key or "").strip() or None
    if clean_idem:
        existing_idem = db.orders.find_one({"user_id": user["_id"], "idempotency_key": clean_idem})
        if existing_idem:
            return track_order(db, user, existing_idem["_id"])

    now = time.time()
    query = {
        "_id": clean_cid,
        "user_id": user["_id"],
        "used": False,
        "expires": {"$gt": now},
    }
    conf = db.confirmations.find_one(query)
    if not conf:
        any_conf = db.confirmations.find_one({"_id": clean_cid, "user_id": user["_id"]})
        if any_conf and any_conf.get("invalidated_reason") in ("cart_modified", "cart_cleared"):
            raise CommerceError("Cart changed after preview; please generate a new order preview")
        raise CommerceError("Confirmation is invalid, expired or already used")

    if current_turn_id and conf.get("created_turn_id") == current_turn_id:
        raise CommerceError(
            "Explicit user confirmation is required in a follow-up message after previewing the order."
        )

    if conf["total"] > settings.high_value_threshold and not confirm_high_value:
        raise CommerceError(
            "Order is above ₹2,000: ask the user to confirm again, then pass confirm_high_value=true."
        )

    cart = _cart(db, user)
    if cart["version"] != conf["version"]:
        raise CommerceError("Cart changed after preview; please generate a new order preview")
    if not cart["items"]:
        raise CommerceError("Your cart is empty; please add dishes and preview the order again")

    priced = _price(db, user, cart["items"])
    if priced["total"] != conf["total"] or _items_hash(priced["items"]) != conf.get("items_hash"):
        raise CommerceError("Prices or cart items changed; please preview the order again")

    # Atomically claim confirmation so duplicate requests cannot place two orders
    if not db.confirmations.update_one(query, {"$set": {"used": True, "used_at": now}}).modified_count:
        raise CommerceError("Confirmation already used")

    # Atomically claim cart
    claimed = db.carts.update_one(
        {"_id": user["_id"], "version": conf["version"]},
        {"$set": {"items": {}}, "$inc": {"version": 1}},
    )
    if not claimed.modified_count:
        raise CommerceError("Cart changed concurrently; please preview the order again")

    addr = (delivery_address or conf.get("delivery_address") or user.get("address") or f"Default address, {user['city']}").strip()
    order_id = uuid.uuid4().hex
    order = {
        "_id": order_id,
        "user_id": user["_id"],
        **priced,
        "delivery_address": addr,
        "created": now,
        "created_at": _iso(now),
        "status": "PLACED",
        "status_history": [{"status": "PLACED", "at": _iso(now)}],
        "cancelled": False,
        "cancelled_at": None,
        "confirmation_id": clean_cid,
        **({"idempotency_key": clean_idem} if clean_idem else {}),
    }
    db.orders.insert_one(order)
    return track_order(db, user, order_id)


def _compute_status_history(created: float, step_seconds: int) -> tuple[str, list[dict]]:
    elapsed = max(0.0, time.time() - created)
    step = min(int(elapsed / max(1, step_seconds)), len(STATES) - 1)
    history = [
        {"status": STATES[i], "at": _iso(created + i * step_seconds)}
        for i in range(step + 1)
    ]
    return STATES[step], history


def track_order(db, user: dict, order_id: str) -> dict:
    clean_oid = (order_id or "").strip()
    if not clean_oid:
        raise CommerceError("order_id is required")
    o = db.orders.find_one({"_id": clean_oid, "user_id": user["_id"]})
    if not o:
        raise CommerceError("Order not found")

    if o.get("cancelled"):
        status = "CANCELLED"
        history = list(o.get("status_history") or [{"status": "PLACED", "at": _iso(o["created"])}])
        if not history or history[-1]["status"] != "CANCELLED":
            history.append({"status": "CANCELLED", "at": o.get("cancelled_at") or _iso(time.time())})
    else:
        status, history = _compute_status_history(o["created"], settings.step_seconds)
        if o.get("status") != status or len(o.get("status_history") or []) != len(history):
            db.orders.update_one(
                {"_id": o["_id"], "cancelled": {"$ne": True}},
                {"$set": {"status": status, "status_history": history}},
            )

    progress_idx = STATES.index(status) if status in STATES else -1
    return {
        "order_id": o["_id"],
        "status": status,
        "cancellable": status in CANCELLABLE_STATES,
        "lifecycle_stages": list(STATES),
        "progress_index": progress_idx,
        "status_history": history,
        "restaurant_id": o.get("restaurant_id"),
        "restaurant_name": o.get("restaurant_name"),
        "items": o["items"],
        "subtotal": o.get("subtotal", o["total"]),
        "delivery_fee": o.get("delivery_fee", 0.0),
        "total": o["total"],
        "eta_minutes": o.get("eta_minutes"),
        "delivery_address": o.get("delivery_address"),
        "created_at": o.get("created_at") or _iso(o["created"]),
        "cancelled_at": o.get("cancelled_at"),
    }


def cancel_order(db, user: dict, order_id: str) -> dict:
    clean_oid = (order_id or "").strip()
    if not clean_oid:
        raise CommerceError("order_id is required")
    current = track_order(db, user, clean_oid)
    if current["status"] == "CANCELLED":
        raise CommerceError("Order is already cancelled")
    if current["status"] not in CANCELLABLE_STATES:
        raise CommerceError(f"Cannot cancel an order that is {current['status']}")
    now_iso = _iso(time.time())
    history = list(current["status_history"])
    history.append({"status": "CANCELLED", "at": now_iso})
    res = db.orders.update_one(
        {
            "_id": clean_oid,
            "user_id": user["_id"],
            "cancelled": {"$ne": True},
        },
        {
            "$set": {
                "cancelled": True,
                "status": "CANCELLED",
                "cancelled_at": now_iso,
                "status_history": history,
            }
        },
    )
    if not res.modified_count:
        raise CommerceError("Order was already cancelled or modified concurrently")
    return track_order(db, user, clean_oid)
