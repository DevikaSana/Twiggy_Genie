# MCP Server Documentation — Twiggy Genie

- **Endpoint:** `/mcp`
- **Transport:** Streamable HTTP (`stateless_http=True`, `json_response=True`)
- **SDK:** Official Python MCP SDK (`mcp.server.fastmcp.FastMCP`)
- **Authentication:** Mandatory `Authorization: Bearer <token>` header on every request (`401` with `WWW-Authenticate: Bearer` when missing/invalid)

## Eight Core Tools

| Tool | Inputs | Returns | Safety Guarantees |
|---|---|---|---|
| `search_restaurants` | `query?`, `max_price?`, `min_spice?`, `max_eta?`, `cuisine?`, `min_rating?`, `limit?` | `list[dict]` | Open restaurants in user's city only; diet/allergen filtered; real Haversine ETA; descriptions stripped |
| `get_menu` | `restaurant_id` | `dict` | Safe dishes only, `is_open`, `orderable`, `excluded_for_safety_count`, allergen disclaimer |
| `add_to_cart` | `dish_id`, `quantity=1` | `dict` | Sets quantity (0 removes); blocks closed restaurants, wrong city, diet/allergen violations, budget overruns, multi-restaurant carts |
| `view_cart` | — | `dict` | Live server-calculated subtotal, delivery fee, total, ETA, high-value flag |
| `preview_order` | `delivery_address?` | `dict` | Single-use `confirmation_id` with expiry, `requires_high_value_confirmation`, disclaimer |
| `place_order` | `confirmation_id`, `confirm_high_value=False`, `delivery_address?` | `dict` | Checks owner, expiry, unused, cart version, live price match, ₹2,000 reconfirmation, atomic double-order prevention |
| `track_order` | `order_id` | `dict` | User-isolated live lifecycle status (`PLACED` → `ACCEPTED` → `PREPARING` → `READY_FOR_PICKUP` → `OUT_FOR_DELIVERY` → `DELIVERED`) |
| `cancel_order` | `order_id` | `dict` | User-isolated; permitted only for `PLACED` or `ACCEPTED` |

## Connecting with a Python MCP Client

```python
import asyncio, httpx
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client

async def main():
    base_url = "http://localhost:8000"
    async with httpx.AsyncClient() as client:
        tok = (await client.post(
            f"{base_url}/api/eval/token",
            json={"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 1000},
        )).json()["token"]

    async with httpx.AsyncClient(headers={"Authorization": f"Bearer {tok}"}) as authed:
        async with streamable_http_client(f"{base_url}/mcp", http_client=authed) as (r, w, _):
            async with ClientSession(r, w) as session:
                await session.initialize()
                tools = await session.list_tools()
                print([t.name for t in tools.tools])
                res = await session.call_tool("search_restaurants", {"max_price": 300, "min_spice": 3})
                print(res)

asyncio.run(main())
```
