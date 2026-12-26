"""Authentication hardening tests covering email normalization, session expiry,
single-write registration, logout revocation, CORS preflight on /mcp, and DB errors.
"""
import time
import mongomock
import pytest
from fastapi.testclient import TestClient
from pymongo.errors import PyMongoError

from app.core.security import authenticate, hash_token
from app.main import create_app


@pytest.fixture
def mock_db(monkeypatch):
    db = mongomock.MongoClient().twiggy_auth_test
    db.users.create_index("token_hash", unique=True)
    db.users.create_index("email", unique=True, sparse=True)
    monkeypatch.setattr("app.db.mongodb.get_db", lambda: db)
    monkeypatch.setattr("app.api.routes.get_db", lambda: db)
    monkeypatch.setattr("app.api.auth.get_db", lambda: db)
    monkeypatch.setattr("app.agent.get_db", lambda: db)
    monkeypatch.setattr("app.main.get_db", lambda: db)
    monkeypatch.setattr("mcp_server.server.get_db", lambda: db)
    return db


@pytest.fixture
def client(mock_db):
    with TestClient(create_app()) as tc:
        yield tc


def test_register_login_email_normalization_and_no_secret_leaks(client: TestClient, mock_db):
    reg = client.post(
        "/api/auth/register",
        json={
            "email": "  Priya.Sharma@Example.COM  ",
            "password": "StrongPassword123",
            "profile": {
                "name": "Priya",
                "diet": "veg",
                "allergens": ["Peanut", " peanut ", "DAIRY"],
                "city": "Mumbai",
                "budget": 1200,
                "address": "Bandra West",
            },
        },
    )
    assert reg.status_code == 200, reg.text
    body = reg.json()
    assert body["token"]
    assert body["expires_in_seconds"] == 7 * 24 * 3600
    assert body["user"]["email"] == "priya.sharma@example.com"
    assert body["user"]["allergens"] == ["peanut", "dairy"]
    for secret in ("password", "salt", "token_hash"):
        assert secret not in body["user"]

    # Stored document never uses a "pending:" intermediate token
    stored = mock_db.users.find_one({"email": "priya.sharma@example.com"})
    assert stored["token_hash"] == hash_token(body["token"])
    assert not stored["token_hash"].startswith("pending:")

    # Duplicate email (different casing/whitespace) returns 409
    dup = client.post(
        "/api/auth/register",
        json={
            "email": "PRIYA.SHARMA@example.com",
            "password": "AnotherPassword1",
            "profile": {"diet": "veg", "allergens": [], "city": "Mumbai", "budget": 500},
        },
    )
    assert dup.status_code == 409

    # Login with uppercase + spaces succeeds and rotates token
    login = client.post(
        "/api/auth/login",
        json={"email": "  PRIYA.SHARMA@EXAMPLE.COM ", "password": "StrongPassword123"},
    )
    assert login.status_code == 200
    new_token = login.json()["token"]
    assert new_token != body["token"]

    # Old token invalidated
    assert client.get("/api/me", headers={"Authorization": f"Bearer {body['token']}"}).status_code == 401
    assert client.get("/api/me", headers={"Authorization": f"Bearer {new_token}"}).status_code == 200

    # Logout revokes token cleanly on both REST and /mcp
    assert client.post("/api/auth/logout", headers={"Authorization": f"Bearer {new_token}"}).status_code == 200
    assert client.get("/api/me", headers={"Authorization": f"Bearer {new_token}"}).status_code == 401
    assert client.post("/mcp", headers={"Authorization": f"Bearer {new_token}"}, json={}).status_code == 401
    revoked_doc = mock_db.users.find_one({"email": "priya.sharma@example.com"})
    assert revoked_doc["token_hash"].startswith("revoked:")


def test_login_missing_password_fields_and_unknown_email_return_401(client: TestClient, mock_db):
    # Unknown email -> 401
    r1 = client.post("/api/auth/login", json={"email": "nobody@example.com", "password": "wrongpassword"})
    assert r1.status_code == 401

    # Partial user doc without salt/password -> 401 (never 500)
    mock_db.users.insert_one(
        {
            "_id": "partial_u",
            "email": "evalonly@example.com",
            "token_hash": hash_token("eval-tok-xyz"),
            "diet": "veg",
            "city": "Bengaluru",
            "budget": 1000,
        }
    )
    r2 = client.post("/api/auth/login", json={"email": "evalonly@example.com", "password": "anypassword"})
    assert r2.status_code == 401


def test_short_password_rejected_on_register_and_accepted_for_401_on_login(client: TestClient):
    r_reg = client.post(
        "/api/auth/register",
        json={
            "email": "short@example.com",
            "password": "123",
            "profile": {"diet": "veg", "allergens": [], "city": "Delhi", "budget": 500},
        },
    )
    assert r_reg.status_code == 422

    # Login should return clean 401 rather than 422 on a short password attempt
    r_login = client.post("/api/auth/login", json={"email": "short@example.com", "password": "123"})
    assert r_login.status_code == 401


def test_expired_session_rejected_and_eval_token_stays_valid(client: TestClient, mock_db):
    reg = client.post(
        "/api/auth/register",
        json={
            "email": "expiring@example.com",
            "password": "StrongPassword123",
            "profile": {"diet": "veg", "allergens": [], "city": "Pune", "budget": 800},
        },
    )
    tok = reg.json()["token"]
    mock_db.users.update_one(
        {"email": "expiring@example.com"},
        {"$set": {"token_expires_at": time.time() - 5}},
    )
    assert authenticate(mock_db, f"Bearer {tok}") is None
    assert client.get("/api/me", headers={"Authorization": f"Bearer {tok}"}).status_code == 401
    assert client.post("/mcp", headers={"Authorization": f"Bearer {tok}"}, json={}).status_code == 401

    # Eval token has no expiry and continues working
    eval_tok = client.post("/api/eval/token", json={"diet": "veg", "city": "Pune"}).json()["token"]
    assert client.get("/api/me", headers={"Authorization": f"Bearer {eval_tok}"}).status_code == 200


def test_profile_update_invalidates_pending_confirmations(client: TestClient, mock_db):
    reg = client.post(
        "/api/auth/register",
        json={
            "email": "profile@example.com",
            "password": "StrongPassword123",
            "profile": {"diet": "nonveg", "allergens": [], "city": "Chennai", "budget": 1000},
        },
    )
    tok = reg.json()["token"]
    uid = mock_db.users.find_one({"email": "profile@example.com"})["_id"]
    mock_db.carts.insert_one({"_id": uid, "items": {"D0001": 1}, "version": 1})
    mock_db.confirmations.insert_one({"_id": "conf_old", "user_id": uid, "used": False})

    res = client.put(
        "/api/me",
        headers={"Authorization": f"Bearer {tok}"},
        json={"diet": "veg", "allergens": ["Peanut", "peanut"], "city": "Chennai", "budget": 800},
    )
    assert res.status_code == 200
    assert res.json()["allergens"] == ["peanut"]
    assert mock_db.carts.find_one({"_id": uid}) is None
    conf = mock_db.confirmations.find_one({"_id": "conf_old"})
    assert conf["used"] is True
    assert conf["invalidated_reason"] == "profile_changed"


def test_mcp_cors_preflight_and_401_headers(client: TestClient):
    origin = "http://localhost:5173"
    # OPTIONS preflight must NOT be blocked by Bearer auth
    opt = client.options(
        "/mcp",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "authorization,content-type",
        },
    )
    assert opt.status_code == 200
    assert opt.headers.get("access-control-allow-origin") == origin

    # Unauthenticated POST /mcp returns 401 WITH CORS header attached
    unauth = client.post("/mcp", headers={"Origin": origin}, json={})
    assert unauth.status_code == 401
    assert unauth.headers.get("access-control-allow-origin") == origin


def test_mcp_auth_db_failure_returns_503_with_cors(monkeypatch):
    def _boom():
        raise PyMongoError("db down")

    monkeypatch.setattr("app.main.get_db", _boom)
    with TestClient(create_app(), raise_server_exceptions=False) as tc:
        res = tc.post(
            "/mcp",
            headers={"Origin": "http://localhost:5173", "Authorization": "Bearer any"},
            json={},
        )
        assert res.status_code == 503
        assert res.headers.get("access-control-allow-origin") == "http://localhost:5173"
        assert "db down" not in res.text
