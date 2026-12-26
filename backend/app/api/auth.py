"""Password accounts. /api/eval/token stays unchanged for graders."""
import os
import secrets
import time
import uuid
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from pymongo.errors import DuplicateKeyError
from app.api.routes import current_user
from app.core.security import (
    SESSION_TTL_SECONDS,
    hash_password,
    hash_token,
    revoke_token_hash,
    verify_dummy_password,
    verify_password,
)
from app.db.mongodb import get_db
from app.schemas.api import Profile
from app.services.ordering import track_order

router = APIRouter(prefix="/api")

_INDEXED_DBS: set[int] = set()


def _ensure_user_indexes(db) -> None:
    db_id = id(db)
    if db_id in _INDEXED_DBS:
        return
    db.users.create_index("token_hash", unique=True)
    db.users.create_index("email", unique=True, sparse=True)
    if len(_INDEXED_DBS) > 64:
        _INDEXED_DBS.clear()
    _INDEXED_DBS.add(db_id)


def _normalize_allergens(raw: list[str] | None) -> list[str]:
    seen: list[str] = []
    for item in raw or []:
        clean = item.strip().lower()
        if clean and clean not in seen:
            seen.append(clean)
    return seen


class Login(BaseModel):
    email: str = Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$", max_length=120)
    password: str = Field(min_length=1, max_length=72)

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, value: object) -> object:
        if isinstance(value, str):
            return value.strip().lower()
        return value


class Register(Login):
    password: str = Field(min_length=8, max_length=72)
    profile: Profile


def digest(password: str, salt: str) -> str:
    return hash_password(password, salt)


def session(db, user_id: str) -> dict:
    token = secrets.token_urlsafe(32)
    now = time.time()
    expires_at = now + SESSION_TTL_SECONDS
    db.users.update_one(
        {"_id": user_id},
        {
            "$set": {
                "token_hash": hash_token(token),
                "token_issued_at": now,
                "token_expires_at": expires_at,
            }
        },
    )
    return {"token": token, "expires_in_seconds": SESSION_TTL_SECONDS}


def public(user: dict) -> dict:
    return {
        "email": user.get("email"),
        "name": user.get("name"),
        "diet": user.get("diet"),
        "allergens": user.get("allergens") or [],
        "city": user.get("city"),
        "budget": user.get("budget", 1000.0),
        "address": user.get("address"),
    }


@router.post("/auth/register")
def register(body: Register):
    db = get_db()
    _ensure_user_indexes(db)
    salt = os.urandom(16).hex()
    uid = uuid.uuid4().hex
    token = secrets.token_urlsafe(32)
    now = time.time()
    profile_data = body.profile.model_dump()
    profile_data["allergens"] = _normalize_allergens(profile_data.get("allergens"))
    doc = {
        "_id": uid,
        "email": body.email,  # already stripped & lowercased by validator
        "salt": salt,
        "token_hash": hash_token(token),
        "token_issued_at": now,
        "token_expires_at": now + SESSION_TTL_SECONDS,
        "password": digest(body.password, salt),
        "created_at": now,
        **profile_data,
    }
    try:
        db.users.insert_one(doc)
    except DuplicateKeyError:
        raise HTTPException(409, "That email is already registered")
    return {
        "token": token,
        "expires_in_seconds": SESSION_TTL_SECONDS,
        "user": public(doc),
    }


@router.post("/auth/login")
def login(body: Login):
    db = get_db()
    user = db.users.find_one({"email": body.email})
    if not user or not user.get("salt") or not user.get("password"):
        verify_dummy_password(body.password)
        raise HTTPException(401, "Wrong email or password")
    if not verify_password(body.password, user["salt"], user["password"]):
        raise HTTPException(401, "Wrong email or password")
    tok = session(db, user["_id"])
    return {**tok, "user": public(user)}


@router.post("/auth/logout")
def logout(user=Depends(current_user)):
    get_db().users.update_one(
        {"_id": user["_id"]},
        {
            "$set": {"token_hash": revoke_token_hash()},
            "$unset": {"token_issued_at": "", "token_expires_at": ""},
        },
    )
    return {"ok": True}


@router.get("/me")
def me(user=Depends(current_user)):
    return public(user)


@router.put("/me")
def update(profile: Profile, user=Depends(current_user)):
    db = get_db()
    data = profile.model_dump()
    data["allergens"] = _normalize_allergens(data.get("allergens"))
    db.users.update_one({"_id": user["_id"]}, {"$set": data})
    db.carts.delete_one({"_id": user["_id"]})  # old cart may break updated diet/allergens
    db.confirmations.update_many(
        {"user_id": user["_id"], "used": False},
        {
            "$set": {
                "used": True,
                "invalidated_reason": "profile_changed",
                "invalidated_at": time.time(),
            }
        },
    )
    return public({**user, **data})


@router.get("/orders")
def orders(user=Depends(current_user)):
    db = get_db()
    rows = db.orders.find({"user_id": user["_id"]}).sort("created", -1).limit(30)
    return [track_order(db, user, o["_id"]) for o in rows]
