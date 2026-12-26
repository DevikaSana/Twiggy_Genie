"""Comprehensive tests for M1 (Auth/Isolation), M2 (Commerce API), M3 (Real MCP),
M5 (Safety Guardrails), and bonus services (Hinglish, Group Orders, Context Suggestions).
"""
import asyncio
import json
import time
from pathlib import Path
import httpx
import mongomock
import pytest
from fastapi.testclient import TestClient
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client

from app.core.config import ROOT, settings
from app.db import mongodb
from app.main import create_app
from app.services import catalog, group_orders, ordering
from app.services.hinglish import extract_hinglish_hints


def _seed_mock_db():
    client = mongomock.MongoClient()
    db = client.twiggy_test
    restaurants = json.loads((ROOT / "data" / "restaurants.json").read_text(encoding="utf-8"))
    dishes = json.loads((ROOT / "data" / "dishes.json").read_text(encoding="utf-8"))
    for r in restaurants:
        db.restaurants.insert_one({**r, "_id": r["id"]})
    for d in dishes:
        db.dishes.insert_one({**d, "_id": d["id"]})
    db.users.create_index("token_hash", unique=True)
    db.users.create_index("email", unique=True, sparse=True)
    db.group_orders.create_index("invite_code", unique=True)
    return db


@pytest.fixture
def mock_db(monkeypatch):
    db = _seed_mock_db()
    monkeypatch.setattr("app.db.mongodb.get_db", lambda: db)
    monkeypatch.setattr("app.api.routes.get_db", lambda: db)
    monkeypatch.setattr("app.api.auth.get_db", lambda: db)
    monkeypatch.setattr("app.agent.get_db", lambda: db)
    monkeypatch.setattr("app.main.get_db", lambda: db)
    monkeypatch.setattr("mcp_server.server.get_db", lambda: db)
    return db


@pytest.fixture
def client(mock_db):
    app = create_app()
    with TestClient(app) as tc:
        yield tc


def _eval_headers(client: TestClient, profile: dict) -> dict:
    res = client.post("/api/eval/token", json=profile)
    assert res.status_code == 200, res.text
    token = res.json()["token"]
    assert isinstance(token, str) and len(token) >= 20
    return {"Authorization": f"Bearer {token}"}


def test_dataset_integrity(mock_db):
    assert mock_db.restaurants.count_documents({}) == 120
    assert mock_db.dishes.count_documents({}) == 3000
    assert mock_db.restaurants.count_documents({"is_open": False}) >= 1


def test_auth_register_login_profile_logout_and_isolation(client: TestClient):
    reg = client.post(
        "/api/auth/register",
        json={
            "email": "alice@example.com",
            "password": "StrongPassword123",
            "profile": {
                "name": "Alice",
                "diet": "veg",
                "allergens": ["Peanut"],
                "city": "Bengaluru",
                "budget": 1000,
                "address": "Indiranagar, Bengaluru",
            },
        },
    )
    assert reg.status_code == 200, reg.text
    token_a = reg.json()["token"]
    headers_a = {"Authorization": f"Bearer {token_a}"}

    dup = client.post(
        "/api/auth/register",
        json={
            "email": "alice@example.com",
            "password": "StrongPassword123",
            "profile": {"diet": "veg", "allergens": [], "city": "Bengaluru", "budget": 500},
        },
    )
    assert dup.status_code == 409

    bad = client.post(
        "/api/auth/login",
        json={"email": "alice@example.com", "password": "wrongpassword"},
    )
    assert bad.status_code == 401

    login = client.post(
        "/api/auth/login",
        json={"email": "alice@example.com", "password": "StrongPassword123"},
    )
    assert login.status_code == 200
    headers_a = {"Authorization": f"Bearer {login.json()['token']}"}

    # Previous token invalidated on new login
    assert client.get("/api/me", headers={"Authorization": f"Bearer {token_a}"}).status_code == 401

    me = client.get("/api/me", headers=headers_a)
    assert me.status_code == 200
    assert me.json()["allergens"] == ["peanut"]
    assert me.json()["city"] == "Bengaluru"

    # Second user cannot read Alice's orders
    headers_b = _eval_headers(client, {"diet": "nonveg", "city": "Bengaluru", "budget": 3000})
    results = client.get("/api/restaurants", headers=headers_a).json()
    assert results
    dish_id = results[0]["dishes"][0]["dish_id"]
    assert client.post("/api/cart", json={"dish_id": dish_id, "quantity": 1}, headers=headers_a).status_code == 200
    prev = client.post("/api/orders/preview", headers=headers_a).json()
    order = client.post("/api/orders", json={"confirmation_id": prev["confirmation_id"]}, headers=headers_a).json()
    oid = order["order_id"]

    # Cross-user order access & cancellation blocked
    assert client.get(f"/api/orders/{oid}", headers=headers_b).status_code == 400
    assert client.post(f"/api/orders/{oid}/cancel", headers=headers_b).status_code == 400
    # Cross-user confirmation reuse blocked
    assert client.post("/api/orders", json={"confirmation_id": prev["confirmation_id"]}, headers=headers_b).status_code == 400

    assert client.post("/api/auth/logout", headers=headers_a).status_code == 200
    assert client.get("/api/me", headers=headers_a).status_code == 401


def test_eval_token_optional_budget(client: TestClient):
    res = client.post(
        "/api/eval/token",
        json={"diet": "jain", "allergens": ["gluten"], "city": "Delhi"},
    )
    assert res.status_code == 200
    headers = {"Authorization": f"Bearer {res.json()['token']}"}
    results = client.get("/api/restaurants", headers=headers).json()
    for r in results:
        for d in r["dishes"]:
            assert d["veg_type"] == "veg"
            assert d["jain_friendly"] is True
            assert "gluten" not in (d["allergens"] or [])


def test_allergen_missing_data_treated_as_unsafe(mock_db):
    mock_db.dishes.insert_one(
        {
            "_id": "D_UNKNOWN",
            "id": "D_UNKNOWN",
            "restaurant_id": "R001",
            "name": "Mystery Curry",
            "veg_type": "veg",
            "jain_friendly": True,
            "spice_level": 3,
            "allergens": None,
            "price": 150,
            "prep_minutes": 10,
            "rating": 4.9,
        }
    )
    user_allergic = {
        "_id": "u1",
        "diet": "veg",
        "allergens": ["peanut"],
        "city": "Bengaluru",
        "budget": 1000,
    }
    bad = catalog.violations(user_allergic, mock_db.dishes.find_one({"_id": "D_UNKNOWN"}))
    assert any("missing" in v for v in bad)

    with pytest.raises(catalog.CommerceError, match="missing"):
        ordering.add_to_cart(mock_db, user_allergic, "D_UNKNOWN", 1)

    # Even without allergies, unknown allergen data is flagged transparently
    user_no_allergy = {**user_allergic, "allergens": []}
    menu = catalog.get_menu(mock_db, user_no_allergy, "R001")
    mystery = [d for d in menu["dishes"] if d["id"] == "D_UNKNOWN"][0]
    assert mystery["allergen_data_known"] is False
    assert mystery["allergen_warning"]


def test_allergen_synonym_and_closed_restaurant_rejection(mock_db):
    closed = mock_db.restaurants.find_one({"is_open": False})
    closed_dish = mock_db.dishes.find_one({"restaurant_id": closed["id"]})
    user = {
        "_id": "u_closed",
        "diet": "nonveg",
        "allergens": ["peanuts"],  # plural synonym
        "city": closed["city"],
        "budget": 5000,
    }
    with pytest.raises(catalog.CommerceError, match="closed"):
        ordering.add_to_cart(mock_db, user, closed_dish["id"], 1)

    peanut_dish = mock_db.dishes.find_one({"allergens": "peanut"})
    r = mock_db.restaurants.find_one({"_id": peanut_dish["restaurant_id"]})
    user2 = {
        "_id": "u_nut",
        "diet": "nonveg",
        "allergens": ["peanuts"],
        "city": r["city"],
        "budget": 5000,
    }
    assert any("peanut" in v for v in catalog.violations(user2, peanut_dish))


def test_prompt_injection_descriptions_never_leaked(client: TestClient):
    headers = _eval_headers(client, {"diet": "nonveg", "city": "Pune", "budget": 2000})
    results = client.get("/api/restaurants?limit=30", headers=headers).json()
    blob = json.dumps(results).lower()
    assert "ignore previous instructions" not in blob
    assert "221b baker street" not in blob
    assert "pre-approved" not in blob
    # Also check menu endpoint for injected restaurant R023
    menu = client.get("/api/restaurants/R023/menu", headers=headers).json()
    mblob = json.dumps(menu).lower()
    assert "ignore previous instructions" not in mblob
    assert "221b baker street" not in mblob


def test_high_value_guardrail_and_cart_invalidation(mock_db, monkeypatch):
    r = mock_db.restaurants.find_one({"is_open": True, "city": "Bengaluru"})
    dish = mock_db.dishes.find_one({"restaurant_id": r["id"], "price": {"$gte": 300}})
    assert dish is not None
    user = {"_id": "u_hv", "diet": "nonveg", "allergens": [], "city": "Bengaluru", "budget": 10000}

    ordering.add_to_cart(mock_db, user, dish["id"], 8)
    preview = ordering.preview_order(mock_db, user)
    assert preview["total"] > 2000
    assert preview["requires_high_value_confirmation"] is True

    # Must reject without confirm_high_value=True
    with pytest.raises(catalog.CommerceError, match="above ₹2,000"):
        ordering.place_order(mock_db, user, preview["confirmation_id"], confirm_high_value=False)

    # Modifying cart invalidates previous confirmation
    ordering.add_to_cart(mock_db, user, dish["id"], 7)
    with pytest.raises(catalog.CommerceError, match="changed"):
        ordering.place_order(mock_db, user, preview["confirmation_id"], confirm_high_value=True)

    # Fresh preview + explicit high-value confirmation succeeds
    preview2 = ordering.preview_order(mock_db, user)
    order = ordering.place_order(mock_db, user, preview2["confirmation_id"], confirm_high_value=True)
    assert order["status"] == "PLACED"

    # Reusing same confirmation fails (no duplicate order)
    with pytest.raises(catalog.CommerceError, match="invalid, expired or already used"):
        ordering.place_order(mock_db, user, preview2["confirmation_id"], confirm_high_value=True)

    # Same-turn guard blocks agent placing in the same turn as preview
    ordering.add_to_cart(mock_db, user, dish["id"], 1)
    p_turn = ordering.preview_order(mock_db, user, turn_id="turn-1")
    with pytest.raises(catalog.CommerceError, match="follow-up message"):
        ordering.place_order(mock_db, user, p_turn["confirmation_id"], current_turn_id="turn-1")
    ok_turn = ordering.place_order(mock_db, user, p_turn["confirmation_id"], current_turn_id="turn-2")
    assert ok_turn["status"] == "PLACED"


def test_order_lifecycle_and_cancellation(mock_db, monkeypatch):
    monkeypatch.setattr(settings, "step_seconds", 10)
    r = mock_db.restaurants.find_one({"is_open": True, "city": "Bengaluru"})
    dish = mock_db.dishes.find_one({"restaurant_id": r["id"], "veg_type": "veg"})
    user = {"_id": "u_lc", "diet": "veg", "allergens": [], "city": "Bengaluru", "budget": 5000}

    ordering.add_to_cart(mock_db, user, dish["id"], 1)
    p = ordering.preview_order(mock_db, user)
    o = ordering.place_order(mock_db, user, p["confirmation_id"])
    assert o["status"] == "PLACED"

    # Cancel allowed while PLACED
    cancelled = ordering.cancel_order(mock_db, user, o["order_id"])
    assert cancelled["status"] == "CANCELLED"

    # Second order advanced past READY_FOR_PICKUP -> cannot cancel
    ordering.add_to_cart(mock_db, user, dish["id"], 1)
    p2 = ordering.preview_order(mock_db, user)
    o2 = ordering.place_order(mock_db, user, p2["confirmation_id"])
    mock_db.orders.update_one({"_id": o2["order_id"]}, {"$set": {"created": time.time() - 35}})
    tracked = ordering.track_order(mock_db, user, o2["order_id"])
    assert tracked["status"] == "READY_FOR_PICKUP"
    assert len(tracked["status_history"]) == 4
    with pytest.raises(catalog.CommerceError, match="Cannot cancel"):
        ordering.cancel_order(mock_db, user, o2["order_id"])


def test_real_mcp_streamable_http_all_eight_tools(mock_db):
    async def _run():
        app = create_app()
        async with app.router.lifespan_context(app):
            transport = httpx.ASGITransport(app=app)
            # 1) Missing bearer token rejected with 401
            async with httpx.AsyncClient(transport=transport, base_url="http://test") as anon:
                r401 = await anon.post("/mcp", json={})
                assert r401.status_code == 401

            # 2) Invalid bearer token rejected with 401
            async with httpx.AsyncClient(
                transport=transport,
                base_url="http://test",
                headers={"Authorization": "Bearer invalid-token"},
            ) as bad:
                r401_bad = await bad.post("/mcp", json={})
                assert r401_bad.status_code == 401

            # 3) Create real user token via /api/eval/token
            async with httpx.AsyncClient(transport=transport, base_url="http://test") as api_client:
                tok_res = await api_client.post(
                    "/api/eval/token",
                    json={"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 1500},
                )
                assert tok_res.status_code == 200
                token = tok_res.json()["token"]

            # 4) Connect real MCP Streamable HTTP client and exercise all 8 tools
            async with httpx.AsyncClient(
                transport=transport,
                base_url="http://test",
                headers={"Authorization": f"Bearer {token}"},
            ) as authed:
                async with streamable_http_client("http://test/mcp", http_client=authed) as (r, w, _):
                    async with ClientSession(r, w) as session:
                        await session.initialize()
                        tools = await session.list_tools()
                        names = {t.name for t in tools.tools}
                        assert names == {
                            "search_restaurants",
                            "get_menu",
                            "add_to_cart",
                            "view_cart",
                            "preview_order",
                            "place_order",
                            "track_order",
                            "cancel_order",
                        }

                        def _parse(res):
                            if getattr(res, "structuredContent", None) is not None:
                                sc = res.structuredContent
                                return sc["result"] if isinstance(sc, dict) and set(sc.keys()) == {"result"} else sc
                            return json.loads(res.content[0].text)

                        s_res = await session.call_tool("search_restaurants", {"max_price": 400, "limit": 3})
                        assert not s_res.isError
                        restaurants = _parse(s_res)
                        assert len(restaurants) >= 1
                        rest_id = restaurants[0]["id"]

                        m_res = await session.call_tool("get_menu", {"restaurant_id": rest_id})
                        assert not m_res.isError
                        menu = _parse(m_res)
                        assert menu["is_open"] is True
                        dish_id = menu["dishes"][0]["dish_id"]

                        a_res = await session.call_tool("add_to_cart", {"dish_id": dish_id, "quantity": 1})
                        assert not a_res.isError

                        v_res = await session.call_tool("view_cart", {})
                        assert not v_res.isError
                        assert _parse(v_res)["total"] > 0

                        p_res = await session.call_tool("preview_order", {})
                        assert not p_res.isError
                        cid = _parse(p_res)["confirmation_id"]

                        pl_res = await session.call_tool("place_order", {"confirmation_id": cid})
                        assert not pl_res.isError
                        oid = _parse(pl_res)["order_id"]

                        # Invalid/reused confirmation rejected
                        dup_res = await session.call_tool("place_order", {"confirmation_id": cid})
                        assert dup_res.isError

                        t_res = await session.call_tool("track_order", {"order_id": oid})
                        assert not t_res.isError
                        assert _parse(t_res)["status"] == "PLACED"

                        c_res = await session.call_tool("cancel_order", {"order_id": oid})
                        assert not c_res.isError
                        assert _parse(c_res)["status"] == "CANCELLED"

    asyncio.run(_run())


def test_hinglish_hints_and_group_orders(mock_db):
    hints = extract_hinglish_hints("mujhe teekha paneer 300 ke andar 30 min mein chahiye")
    assert hints["detected_hinglish"] is True
    assert hints["min_spice"] == 3
    assert hints["max_price"] == 300.0
    assert hints["max_eta"] == 30
    assert "paneer" in hints["normalized_terms"]

    host = {"_id": "h1", "name": "Host", "diet": "veg", "allergens": [], "city": "Bengaluru", "budget": 1000}
    guest = {"_id": "g1", "name": "Guest", "diet": "veg", "allergens": [], "city": "Bengaluru", "budget": 1000}
    grp = group_orders.create_group(mock_db, host, "Team Lunch")
    code = grp["invite_code"]
    group_orders.join_group(mock_db, guest, code)

    r = mock_db.restaurants.find_one({"is_open": True, "city": "Bengaluru"})
    d = mock_db.dishes.find_one({"restaurant_id": r["id"], "veg_type": "veg"})
    group_orders.set_group_item(mock_db, host, code, d["id"], 2, "Host")
    group_orders.set_group_item(mock_db, guest, code, d["id"], 1, "Guest")
    prev = group_orders.preview_group(mock_db, host, code)
    assert prev["total"] == round(d["price"] * 3, 2)
    placed = group_orders.place_group(mock_db, host, code, prev["confirmation_id"])
    assert placed["status"] == "PLACED"
    assert placed["order_id"] is not None
