"""Shared group ordering service (bonus feature)."""
import secrets
import time
import uuid
from datetime import datetime, timezone
from typing import Optional
from app.core.config import settings
from app.services.catalog import CommerceError, eta, location, violations
from app.services.ordering import ALLERGEN_DISCLAIMER, _iso


def _format_group(db, g: dict) -> dict:
    total = 0.0
    lines = []
    rest_name = None
    rest_id = g.get("restaurant_id")
    if rest_id:
        r = db.restaurants.find_one({"_id": rest_id})
        rest_name = r["name"] if r else None
    for item in g.get("items", []):
        line_total = round(item["price"] * item["quantity"], 2)
        total += line_total
        lines.append({**item, "line_total": line_total})
    total = round(total, 2)
    return {
        "group_id": g["_id"],
        "invite_code": g["invite_code"],
        "title": g["title"],
        "city": g["city"],
        "host_user_id": g["host_user_id"],
        "restaurant_id": rest_id,
        "restaurant_name": rest_name,
        "participants": g.get("participants", []),
        "items": lines,
        "total": total,
        "status": g["status"],
        "requires_high_value_confirmation": total > settings.high_value_threshold,
        "order_id": g.get("order_id"),
        "created_at": _iso(g["created"]),
    }


def create_group(db, user: dict, title: str, restaurant_id: Optional[str] = None) -> dict:
    if restaurant_id:
        r = db.restaurants.find_one({"_id": restaurant_id})
        if not r or not r.get("is_open"):
            raise CommerceError("Selected restaurant is closed or not found")
        if r["city"] != user["city"]:
            raise CommerceError("Selected restaurant is not in your city")
    code = secrets.token_hex(3).upper()
    while db.group_orders.find_one({"invite_code": code}):
        code = secrets.token_hex(3).upper()
    doc = {
        "_id": uuid.uuid4().hex,
        "invite_code": code,
        "title": title.strip() or "Group Feast",
        "city": user["city"],
        "host_user_id": user["_id"],
        "restaurant_id": restaurant_id,
        "participants": [user.get("name") or user.get("email") or "Host"],
        "member_ids": [user["_id"]],
        "items": [],
        "version": 0,
        "status": "OPEN",
        "created": time.time(),
        "order_id": None,
    }
    db.group_orders.insert_one(doc)
    return _format_group(db, doc)


def get_group(db, user: dict, invite_code: str) -> dict:
    g = db.group_orders.find_one({"invite_code": invite_code.upper()})
    if not g:
        raise CommerceError("Group order not found")
    if g["city"] != user["city"] and user["_id"] not in g.get("member_ids", []):
        raise CommerceError("You do not have access to this group order")
    return _format_group(db, g)


def list_my_groups(db, user: dict) -> list[dict]:
    rows = db.group_orders.find(
        {"$or": [{"host_user_id": user["_id"]}, {"member_ids": user["_id"]}]}
    ).sort("created", -1).limit(20)
    return [_format_group(db, g) for g in rows]


def join_group(db, user: dict, invite_code: str) -> dict:
    g = db.group_orders.find_one({"invite_code": invite_code.upper()})
    if not g:
        raise CommerceError("Group order not found")
    if g["status"] != "OPEN":
        raise CommerceError("This group order is no longer accepting changes")
    if g["city"] != user["city"]:
        raise CommerceError(f"This group order is for {g['city']}, not {user['city']}")
    label = user.get("name") or user.get("email") or f"Guest-{user['_id'][:4]}"
    db.group_orders.update_one(
        {"_id": g["_id"]},
        {"$addToSet": {"member_ids": user["_id"], "participants": label}},
    )
    return _format_group(db, db.group_orders.find_one({"_id": g["_id"]}))


def set_group_item(
    db,
    user: dict,
    invite_code: str,
    dish_id: str,
    quantity: int,
    participant_name: Optional[str] = None,
) -> dict:
    g = db.group_orders.find_one({"invite_code": invite_code.upper()})
    if not g:
        raise CommerceError("Group order not found")
    if g["status"] != "OPEN":
        raise CommerceError("This group order is already placed or closed")
    if g["city"] != user["city"]:
        raise CommerceError(f"This group order is for {g['city']}, not {user['city']}")

    if quantity == 0:
        new_items = [
            it for it in g.get("items", [])
            if not (it["dish_id"] == dish_id and it["user_id"] == user["_id"])
        ]
        db.group_orders.update_one(
            {"_id": g["_id"]},
            {"$set": {"items": new_items}, "$inc": {"version": 1}},
        )
        return _format_group(db, db.group_orders.find_one({"_id": g["_id"]}))

    d = db.dishes.find_one({"_id": dish_id})
    if not d:
        raise CommerceError(f"Dish {dish_id} is not available")
    r = db.restaurants.find_one({"_id": d["restaurant_id"]})
    if not r or not r.get("is_open"):
        raise CommerceError("This restaurant is currently closed")
    if r["city"] != g["city"]:
        raise CommerceError("Dish restaurant does not match group city")
    if g.get("restaurant_id") and g["restaurant_id"] != r["id"]:
        raise CommerceError("All items in a group order must come from the same restaurant")
    bad = violations(user, d)
    if bad:
        raise CommerceError(f"{d['name']} rejected for your profile: {'; '.join(bad)}")

    label = (participant_name or user.get("name") or user.get("email") or f"Guest-{user['_id'][:4]}").strip()
    new_items = [
        it for it in g.get("items", [])
        if not (it["dish_id"] == dish_id and it["user_id"] == user["_id"])
    ]
    new_items.append(
        {
            "dish_id": d["id"],
            "name": d["name"],
            "price": d["price"],
            "quantity": quantity,
            "user_id": user["_id"],
            "participant": label,
        }
    )
    db.group_orders.update_one(
        {"_id": g["_id"]},
        {
            "$set": {"items": new_items, "restaurant_id": r["id"]},
            "$addToSet": {"member_ids": user["_id"], "participants": label},
            "$inc": {"version": 1},
        },
    )
    return _format_group(db, db.group_orders.find_one({"_id": g["_id"]}))


def preview_group(db, user: dict, invite_code: str) -> dict:
    g = db.group_orders.find_one({"invite_code": invite_code.upper()})
    if not g:
        raise CommerceError("Group order not found")
    if g["host_user_id"] != user["_id"]:
        raise CommerceError("Only the group host can preview and place the group order")
    if g["status"] != "OPEN":
        raise CommerceError("Group order is already placed")
    if not g.get("items"):
        raise CommerceError("Group cart is empty")

    # Re-price every line live from MongoDB
    total = 0.0
    max_eta = 0
    here = location(db, user)
    r = db.restaurants.find_one({"_id": g["restaurant_id"]})
    if not r or not r.get("is_open"):
        raise CommerceError("Group restaurant is currently closed")
    re_items = []
    for it in g["items"]:
        d = db.dishes.find_one({"_id": it["dish_id"]})
        if not d:
            raise CommerceError(f"Dish {it['dish_id']} is no longer available")
        max_eta = max(max_eta, eta(r, d, here))
        line_total = round(d["price"] * it["quantity"], 2)
        total += line_total
        re_items.append({**it, "price": d["price"], "line_total": line_total})
    total = round(total, 2)

    now = time.time()
    expires = now + settings.confirm_ttl
    cid = uuid.uuid4().hex
    db.confirmations.insert_one(
        {
            "_id": cid,
            "user_id": user["_id"],
            "group_id": g["_id"],
            "version": g["version"],
            "total": total,
            "used": False,
            "created": now,
            "expires": expires,
            "expires_at": datetime.fromtimestamp(expires, tz=timezone.utc),
        }
    )
    return {
        "group_id": g["_id"],
        "invite_code": g["invite_code"],
        "restaurant_name": r["name"],
        "items": re_items,
        "total": total,
        "eta_minutes": max_eta,
        "confirmation_id": cid,
        "expires_in_seconds": settings.confirm_ttl,
        "requires_high_value_confirmation": total > settings.high_value_threshold,
        "allergen_disclaimer": ALLERGEN_DISCLAIMER,
    }


def place_group(
    db,
    user: dict,
    invite_code: str,
    confirmation_id: str,
    confirm_high_value: bool = False,
) -> dict:
    g = db.group_orders.find_one({"invite_code": invite_code.upper()})
    if not g:
        raise CommerceError("Group order not found")
    if g["host_user_id"] != user["_id"]:
        raise CommerceError("Only the group host can place the group order")
    if g["status"] != "OPEN":
        raise CommerceError("Group order is already placed")

    now = time.time()
    query = {
        "_id": confirmation_id,
        "user_id": user["_id"],
        "group_id": g["_id"],
        "used": False,
        "expires": {"$gt": now},
    }
    conf = db.confirmations.find_one(query)
    if not conf:
        raise CommerceError("Group confirmation is invalid, expired, or already used")
    if conf["version"] != g["version"]:
        raise CommerceError("Group cart changed after preview; please preview again")
    if conf["total"] > settings.high_value_threshold and not confirm_high_value:
        raise CommerceError(
            "Group order exceeds ₹2,000: explicit high-value reconfirmation is required."
        )
    if not db.confirmations.update_one(query, {"$set": {"used": True}}).modified_count:
        raise CommerceError("Confirmation already used")

    order_id = uuid.uuid4().hex
    r = db.restaurants.find_one({"_id": g["restaurant_id"]})
    if not r or not r.get("is_open"):
        raise CommerceError("Group restaurant is currently closed")
    order = {
        "_id": order_id,
        "user_id": user["_id"],
        "restaurant_id": r["id"],
        "restaurant_name": r["name"],
        "items": g["items"],
        "subtotal": conf["total"],
        "delivery_fee": 0.0,
        "total": conf["total"],
        "delivery_address": user.get("address") or f"Group Delivery, {g['city']}",
        "created": now,
        "created_at": _iso(now),
        "status": "PLACED",
        "status_history": [{"status": "PLACED", "at": _iso(now)}],
        "cancelled": False,
        "cancelled_at": None,
        "group_invite_code": g["invite_code"],
    }
    db.orders.insert_one(order)
    db.group_orders.update_one(
        {"_id": g["_id"]},
        {"$set": {"status": "PLACED", "order_id": order_id}},
    )
    return _format_group(db, db.group_orders.find_one({"_id": g["_id"]}))
