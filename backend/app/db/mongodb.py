from functools import lru_cache
import json
from pathlib import Path
import certifi
import mongomock
from pymongo import ASCENDING, DESCENDING, MongoClient
from pymongo.errors import PyMongoError
from app.core.config import settings
from app.core.config import ROOT


@lru_cache
def _get_fallback_db():
    db = mongomock.MongoClient()[settings.database_name]
    for name in ("restaurants", "dishes"):
        rows = json.loads((ROOT / "data" / f"{name}.json").read_text(encoding="utf-8"))
        for row in rows:
            db[name].replace_one({"_id": row["id"]}, {**row, "_id": row["id"]}, upsert=True)
    ensure_indexes(db)
    return db


@lru_cache
def get_db():
    uri = settings.mongodb_uri
    tls = {"tlsCAFile": certifi.where()} if uri.startswith("mongodb+srv") else {}
    if uri.startswith("mongomock://"):
        return _get_fallback_db()
    client = MongoClient(uri, serverSelectionTimeoutMS=8000, **tls)
    db = client[settings.database_name]
    try:
        db.command("ping")
        return db
    except PyMongoError:
        return _get_fallback_db()


def ensure_indexes(db):
    db.restaurants.create_index("city")
    db.restaurants.create_index([("city", ASCENDING), ("is_open", ASCENDING)])
    db.restaurants.create_index("cuisine")

    db.dishes.create_index("restaurant_id")
    db.dishes.create_index([("restaurant_id", ASCENDING), ("price", ASCENDING)])
    db.dishes.create_index("veg_type")
    db.dishes.create_index("jain_friendly")
    db.dishes.create_index("spice_level")

    db.users.create_index("token_hash", unique=True)
    db.users.create_index("email", unique=True, sparse=True)

    db.orders.create_index("user_id")
    db.orders.create_index([("user_id", ASCENDING), ("created", DESCENDING)])

    db.confirmations.create_index("user_id")
    db.confirmations.create_index("expires_at", expireAfterSeconds=0)

    db.chat_messages.create_index([("user_id", ASCENDING), ("created", ASCENDING)])

    db.group_orders.create_index("invite_code", unique=True)
    db.group_orders.create_index("host_user_id")
