"""Comprehensive tests for all 8 MCP tools, reliability, isolation, concurrency,
and AI agent optimizations (caching, compaction, streaming guardrails).
"""
import asyncio
import json
import time
import httpx
import mongomock
import pytest
from pymongo.errors import PyMongoError
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client

from app import agent
from app.core.config import ROOT, settings
from app.main import create_app
from app.services import catalog, ordering


def _seed_mock_db():
    client = mongomock.MongoClient()
    db = client.twiggy_mcp_suite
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


def _parse(res):
    if getattr(res, "isError", False):
        texts = [getattr(b, "text", "") for b in (res.content or []) if getattr(b, "type", "") == "text"]
        return False, "\n".join(texts).strip()
    sc = getattr(res, "structuredContent", None)
    if sc is not None:
        return True, (sc["result"] if isinstance(sc, dict) and set(sc.keys()) == {"result"} else sc)
    texts = [getattr(b, "text", "") for b in (res.content or []) if getattr(b, "type", "") == "text"]
    raw = "\n".join(texts).strip()
    try:
        return True, json.loads(raw)
    except json.JSONDecodeError:
        return True, raw


def test_mcp_all_eight_tools_filters_errors_isolation_and_concurrency(mock_db, monkeypatch):
    monkeypatch.setattr(settings, "step_seconds", 15)

    async def _run():
        app = create_app()
        async with app.router.lifespan_context(app):
            transport = httpx.ASGITransport(app=app)
            async with httpx.AsyncClient(transport=transport, base_url="http://test") as api:
                tok_a = (
                    await api.post(
                        "/api/eval/token",
                        json={
                            "diet": "veg",
                            "allergens": ["peanut", "soy"],
                            "city": "Bengaluru",
                            "budget": 5000,
                            "address": "MG Road, Bengaluru",
                        },
                    )
                ).json()["token"]
                tok_b = (
                    await api.post(
                        "/api/eval/token",
                        json={
                            "diet": "nonveg",
                            "allergens": [],
                            "city": "Bengaluru",
                            "budget": 5000,
                            "address": "Koramangala, Bengaluru",
                        },
                    )
                ).json()["token"]

            # --- User A session ---
            async with httpx.AsyncClient(
                transport=transport,
                base_url="http://test",
                headers={"Authorization": f"Bearer {tok_a}"},
            ) as cli_a:
                async with streamable_http_client("http://test/mcp", http_client=cli_a) as (r, w, _):
                    async with ClientSession(r, w) as s_a:
                        await s_a.initialize()
                        tools = await s_a.list_tools()
                        tool_map = {t.name: t for t in tools.tools}
                        assert len(tool_map) == 8
                        # Verify rich descriptions exist on every tool
                        for name, t in tool_map.items():
                            assert "WHEN TO CALL:" in (t.description or ""), f"Missing guidance on {name}"
                            assert "NEVER ASSUME:" in (t.description or ""), f"Missing safety note on {name}"

                        # 1) search_restaurants — filtering, sorting, invalid filters
                        ok, data = _parse(
                            await s_a.call_tool(
                                "search_restaurants",
                                {
                                    "cuisine": "South Indian",
                                    "max_price": 400,
                                    "min_rating": 3.5,
                                    "veg_only": True,
                                    "sort_by": "price",
                                    "limit": 5,
                                },
                            )
                        )
                        assert ok and isinstance(data, list)
                        for rest in data:
                            assert rest["city"] == "Bengaluru"
                            assert rest["cuisine"] == "South Indian"
                            assert rest["is_open"] is True
                            assert "description" not in rest
                            assert "safe_dish_count" in rest
                            assert "min_dish_price" in rest
                            for d in rest["dishes"]:
                                assert d["veg_type"] == "veg"
                                assert d["price"] <= 400
                                assert "peanut" not in (d["allergens"] or [])
                                assert "soy" not in (d["allergens"] or [])

                        # Invalid search bounds return structured errors
                        ok_bad, err_bad = _parse(
                            await s_a.call_tool("search_restaurants", {"max_price": -10})
                        )
                        assert not ok_bad and "max_price" in err_bad

                        ok_spice, err_spice = _parse(
                            await s_a.call_tool("search_restaurants", {"min_spice": 9})
                        )
                        assert not ok_spice and "min_spice" in err_spice

                        # Empty search returns []
                        ok_empty, data_empty = _parse(
                            await s_a.call_tool("search_restaurants", {"query": "zzznonexistentdish99"})
                        )
                        assert ok_empty and data_empty == []

                        # 2) get_menu — filtering & invalid ID
                        ok_all, all_r = _parse(
                            await s_a.call_tool("search_restaurants", {"limit": 5})
                        )
                        assert ok_all and all_r
                        rest_id = all_r[0]["id"]

                        # Parallel read-only tool calls test (concurrent MCP calls on single session)
                        res_menu, res_cart, res_search2 = await asyncio.gather(
                            s_a.call_tool("get_menu", {"restaurant_id": rest_id, "veg_only": True, "max_price": 450}),
                            s_a.call_tool("view_cart", {}),
                            s_a.call_tool("search_restaurants", {"cuisine": "Biryani", "limit": 2}),
                        )
                        ok_m, menu = _parse(res_menu)
                        assert ok_m and menu["restaurant_id"] == rest_id
                        assert "safe_dish_count" in menu
                        assert "matching_dish_count" in menu
                        assert "price_range" in menu
                        for d in menu["dishes"]:
                            assert d["veg_type"] == "veg"
                            assert d["price"] <= 450
                        ok_c0, cart0 = _parse(res_cart)
                        assert ok_c0 and cart0["item_count"] == 0 and cart0["total"] == 0
                        ok_s2, _ = _parse(res_search2)
                        assert ok_s2

                        ok_m_bad, err_m_bad = _parse(
                            await s_a.call_tool("get_menu", {"restaurant_id": "R_DOES_NOT_EXIST"})
                        )
                        assert not ok_m_bad and "not found" in err_m_bad.lower()

                        # 3) add_to_cart — validation & cart summary
                        dish = menu["dishes"][0]
                        dish_id = dish["dish_id"]

                        ok_q_bad, _ = _parse(
                            await s_a.call_tool("add_to_cart", {"dish_id": dish_id, "quantity": 11})
                        )
                        assert not ok_q_bad

                        ok_d_bad, _ = _parse(
                            await s_a.call_tool("add_to_cart", {"dish_id": "D_MISSING", "quantity": 1})
                        )
                        assert not ok_d_bad

                        ok_add, cart1 = _parse(
                            await s_a.call_tool("add_to_cart", {"dish_id": dish_id, "quantity": 2})
                        )
                        assert ok_add
                        assert cart1["item_count"] == 2
                        assert cart1["total"] == round(dish["price"] * 2, 2)
                        assert "budget_remaining" in cart1

                        # 4) view_cart
                        ok_v, cart_v = _parse(await s_a.call_tool("view_cart", {}))
                        assert ok_v and cart_v["item_count"] == 2 and cart_v["total"] == cart1["total"]

                        # 5) preview_order + cart modification invalidation
                        ok_p1, prev1 = _parse(await s_a.call_tool("preview_order", {}))
                        assert ok_p1 and prev1["confirmation_id"]
                        assert prev1["delivery_address"] == "MG Road, Bengaluru"

                        # Modify cart -> invalidates prev1 explicitly
                        ok_mod, cart_mod = _parse(
                            await s_a.call_tool("add_to_cart", {"dish_id": dish_id, "quantity": 1})
                        )
                        assert ok_mod and cart_mod["previous_preview_invalidated"] is True

                        ok_stale, err_stale = _parse(
                            await s_a.call_tool("place_order", {"confirmation_id": prev1["confirmation_id"]})
                        )
                        assert not ok_stale and "changed" in err_stale.lower()

                        # Fresh preview -> place with idempotency_key
                        ok_p2, prev2 = _parse(await s_a.call_tool("preview_order", {}))
                        assert ok_p2
                        cid = prev2["confirmation_id"]

                        # 6) place_order with idempotency key
                        ok_pl, order_a = _parse(
                            await s_a.call_tool(
                                "place_order",
                                {"confirmation_id": cid, "idempotency_key": "idem-key-001"},
                            )
                        )
                        assert ok_pl and order_a["status"] == "PLACED"
                        assert order_a["cancellable"] is True
                        assert len(order_a["lifecycle_stages"]) == 6
                        oid_a = order_a["order_id"]

                        # Repeating with same idempotency_key returns the exact same order safely
                        ok_idem, order_idem = _parse(
                            await s_a.call_tool(
                                "place_order",
                                {"confirmation_id": cid, "idempotency_key": "idem-key-001"},
                            )
                        )
                        assert ok_idem and order_idem["order_id"] == oid_a

                        # Repeating without idempotency_key rejects reused confirmation
                        ok_dup, _ = _parse(
                            await s_a.call_tool("place_order", {"confirmation_id": cid})
                        )
                        assert not ok_dup

                        # 7) track_order — invalid & valid
                        ok_t_bad, _ = _parse(
                            await s_a.call_tool("track_order", {"order_id": "ORDER_NOPE"})
                        )
                        assert not ok_t_bad

                        ok_t, tracked = _parse(
                            await s_a.call_tool("track_order", {"order_id": oid_a})
                        )
                        assert ok_t and tracked["status"] == "PLACED" and tracked["progress_index"] == 0

                        # 8) cancel_order — succeeds once, rejects second attempt
                        ok_can, cancelled = _parse(
                            await s_a.call_tool("cancel_order", {"order_id": oid_a})
                        )
                        assert ok_can and cancelled["status"] == "CANCELLED"
                        assert cancelled["cancellable"] is False

                        ok_can2, err_can2 = _parse(
                            await s_a.call_tool("cancel_order", {"order_id": oid_a})
                        )
                        assert not ok_can2 and "already cancelled" in err_can2.lower()

                        # User B isolation verification
                        async with httpx.AsyncClient(
                            transport=transport,
                            base_url="http://test",
                            headers={"Authorization": f"Bearer {tok_b}"},
                        ) as cli_b:
                            async with streamable_http_client("http://test/mcp", http_client=cli_b) as (rb, wb, _):
                                async with ClientSession(rb, wb) as s_b:
                                    await s_b.initialize()
                                    ok_iso_cart, cart_b = _parse(await s_b.call_tool("view_cart", {}))
                                    assert ok_iso_cart and cart_b["item_count"] == 0
                                    ok_iso_t, _ = _parse(await s_b.call_tool("track_order", {"order_id": oid_a}))
                                    assert not ok_iso_t
                                    ok_iso_c, _ = _parse(await s_b.call_tool("cancel_order", {"order_id": oid_a}))
                                    assert not ok_iso_c

    asyncio.run(_run())


def test_mcp_database_failure_returns_503_and_no_leak(monkeypatch):
    def _boom():
        raise PyMongoError("Connection lost")

    monkeypatch.setattr("app.main.get_db", _boom)
    monkeypatch.setattr("app.api.routes.get_db", _boom)
    app = create_app()
    from fastapi.testclient import TestClient

    with TestClient(app, raise_server_exceptions=False) as client:
        r = client.get("/health")
        assert r.status_code == 200
        assert r.json()["database"] == "unavailable"
        r2 = client.get("/api/restaurants", headers={"Authorization": "Bearer any"})
        assert r2.status_code == 503
        assert "Connection lost" not in r2.text


def test_agent_llm_compaction_and_confirmation_guards():
    raw_restaurants = [
        {
            "id": "R001",
            "name": "Spice Kitchen",
            "city": "Bengaluru",
            "cuisine": "South Indian",
            "rating": 4.6,
            "is_open": True,
            "open_hours": "10:00-23:00",
            "price_band": 2,
            "orderable": True,
            "min_dish_price": 180,
            "min_eta_minutes": 20,
            "dishes": [
                {
                    "dish_id": "D0001",
                    "id": "D0001",
                    "name": "Masala Dosa",
                    "price": 180,
                    "veg_type": "veg",
                    "jain_friendly": False,
                    "spice_level": 3,
                    "allergens": [],
                    "allergen_data_known": True,
                    "prep_minutes": 10,
                    "eta_minutes": 20,
                    "rating": 4.5,
                    "is_available": True,
                }
            ],
        }
    ]
    compact = agent._compact_for_llm("search_restaurants", raw_restaurants)
    raw_len = len(json.dumps(raw_restaurants))
    compact_len = len(json.dumps(compact))
    assert compact_len < raw_len
    assert compact[0]["dishes"][0]["allergens"] == []
    assert compact[0]["dishes"][0]["dish_id"] == "D0001"

    # Confirmation guard checks
    assert agent._is_explicit_confirmation("Yes, please place the order") is True
    assert agent._is_explicit_confirmation("haan kardo") is True
    assert agent._is_explicit_confirmation("No, wait, change it") is False
    assert agent._is_explicit_confirmation("Add another dosa") is False
    assert agent._is_explicit_confirmation("Cancel that") is False

    # Missing-allergen warning preserved through compaction
    raw_menu = {
        "restaurant_id": "R001",
        "name": "Spice Kitchen",
        "dishes": [
            {
                "dish_id": "D999",
                "name": "Mystery Bowl",
                "price": 200,
                "veg_type": "veg",
                "spice_level": 1,
                "allergens": None,
                "allergen_data_known": False,
                "allergen_warning": "Allergen information is missing for this dish",
            }
        ],
    }
    compact_m = agent._compact_for_llm("get_menu", raw_menu)
    assert compact_m["dishes"][0]["allergen_data_known"] is False
    assert compact_m["dishes"][0]["allergen_warning"]


def test_catalog_city_centroid_cache_and_ordering_bool_quantity(mock_db):
    user = {"_id": "u_cache", "diet": "veg", "allergens": [], "city": "Bengaluru", "budget": 1000}
    c1 = catalog.location(mock_db, user)
    c2 = catalog.location(mock_db, user)
    assert c1 == c2

    # Boolean must be rejected as quantity
    with pytest.raises(catalog.CommerceError, match="Quantity"):
        ordering.add_to_cart(mock_db, user, "D0001", True)  # type: ignore[arg-type]
