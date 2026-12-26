import hashlib
import hmac
import re
import secrets
import time
import uuid

SESSION_TTL_SECONDS = 7 * 24 * 3600  # 7 days for password accounts

_DUMMY_SALT_HEX = "00" * 16
_DUMMY_PASSWORD_HASH = hashlib.scrypt(
    b"twiggy-dummy-password",
    salt=bytes.fromhex(_DUMMY_SALT_HEX),
    n=2**14,
    r=8,
    p=1,
).hex()


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def revoke_token_hash() -> str:
    return f"revoked:{uuid.uuid4().hex}"


def hash_password(password: str, salt_hex: str) -> str:
    return hashlib.scrypt(
        password.encode("utf-8"),
        salt=bytes.fromhex(salt_hex),
        n=2**14,
        r=8,
        p=1,
    ).hex()


def verify_password(password: str, salt_hex: str, stored_hash: str) -> bool:
    if not salt_hex or not stored_hash:
        hash_password(password, _DUMMY_SALT_HEX)
        return False
    try:
        candidate = hash_password(password, salt_hex)
    except ValueError:
        return False
    return hmac.compare_digest(stored_hash, candidate)


def verify_dummy_password(password: str) -> None:
    """Spend comparable scrypt work when an email is not found."""
    hmac.compare_digest(
        _DUMMY_PASSWORD_HASH,
        hash_password(password, _DUMMY_SALT_HEX),
    )


def create_user(db, profile: dict) -> str:
    token = secrets.token_urlsafe(32)
    doc = {
        "_id": uuid.uuid4().hex,
        "token_hash": hash_token(token),
        "created_at": time.time(),
        **profile,
    }
    db.users.insert_one(doc)
    return token


def authenticate(db, header: str | None):
    scheme, _, token = (header or "").partition(" ")
    clean_token = token.strip()
    if scheme.lower() != "bearer" or not clean_token:
        return None
    user = db.users.find_one({"token_hash": hash_token(clean_token)})
    if not user:
        return None
    expires_at = user.get("token_expires_at")
    if isinstance(expires_at, (int, float)) and expires_at <= time.time():
        return None
    return user


_BEARER_RE = re.compile(r"(Bearer\s+)[A-Za-z0-9\-._~+/]+=*", re.IGNORECASE)
_AI_KEY_RE = re.compile(r"AIza[0-9A-Za-z\-_]{20,}")


def redact_secrets(text: str) -> str:
    if not text:
        return text
    text = _BEARER_RE.sub(r"\1[REDACTED]", text)
    text = _AI_KEY_RE.sub("[REDACTED_API_KEY]", text)
    return text
