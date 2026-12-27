# Twiggy Genie Architecture

This document describes the implementation in `backend/app/`, `backend/mcp_server/`,
`frontend/src/`, and `evaluation/`. The detailed design references are
[HLD](docs/HLD.md), [LLD](docs/LLD.md), [MCP](docs/MCP.md), and [API](docs/API.md).

## System Architecture Diagram

```mermaid
flowchart LR
    Web["React + TypeScript frontend<br/>frontend/src/"]
    External["External MCP clients<br/>Claude Desktop · Cursor · MCP Inspector"]
    subgraph App["FastAPI application · backend/app/main.py"]
        REST["REST routes<br/>/api/*"]
        Chat["Genie chat route<br/>POST /api/chat · NDJSON"]
        MCP["MCP server<br/>backend/mcp_server/server.py<br/>Streamable HTTP · /mcp"]
        Agent["LangChain + Gemini streaming agent<br/>backend/app/agent.py"]
        Shared["Shared commerce services &<br/>deterministic guardrails<br/>backend/app/services/"]
    end
    DB[("MongoDB<br/>backend/app/db/mongodb.py<br/>Atlas when configured")]
    Weather["Open-Meteo forecast API<br/>optional"]
    Gemini["Google Gemini API"]

    Web -->|"Bearer · REST requests"| REST
    REST -->|"JSON responses"| Web
    Web -->|"Bearer · chat request"| Chat
    Chat --> Agent
    Agent -->|"tool calls · Streamable HTTP MCP client"| MCP
    MCP -->|"tool results"| Agent
    Agent -->|"NDJSON token/tool events"| Web
    External -->|"Bearer · MCP requests"| MCP
    MCP -->|"MCP tool results"| External
    REST --> Shared
    MCP --> Shared
    Shared -->|"catalog, carts, confirmations, orders"| DB
    Agent -->|"streaming model requests"| Gemini
    Gemini -->|"streamed model output"| Agent
    Shared -.->|"suggestions only; when enabled/available"| Weather
```

`main.py` mounts the Streamable HTTP MCP application under `/mcp`, includes the
REST, auth, and chat routers, and applies bearer authentication to MCP requests.
If `MONGODB_URI` points to Atlas, that database is used; when the configured
MongoDB connection cannot be reached, `mongodb.py` falls back to an in-process
`mongomock` database seeded with restaurant and dish JSON.

## Core Components & Request Flows

- **Frontend:** `frontend/src/api.ts` uses Axios against `/api` with the stored
  bearer token. `frontend/src/pages/Genie.tsx` posts to `/api/chat` and reads
  newline-delimited JSON events from the response stream. The UI also calls
  REST endpoints directly for authentication and commerce.
- **REST API:** `backend/app/api/routes.py` and `auth.py` resolve the bearer
  token to a user, then call the same catalog, ordering, group-order, and
  suggestion services used by MCP. Commerce errors become HTTP 400 responses.
- **MCP server:** `backend/mcp_server/server.py` exposes eight tools over
  Streamable HTTP: `search_restaurants`, `get_menu`, `add_to_cart`,
  `view_cart`, `preview_order`, `place_order`, `track_order`, and
  `cancel_order`. Each tool authenticates the bearer token and invokes the
  shared services.
- **Genie agent:** `backend/app/agent.py` streams Gemini output, connects to
  `/mcp` using an MCP `ClientSession` (or configured `MCP_URL`), and sends
  tool calls through the MCP server—not directly to a separate commerce
  implementation. Agent history is persisted per user in `chat_messages`.
- **Shared services:** `catalog.py` enforces discovery filters and dietary /
  allergen checks; `ordering.py` owns server-side cart pricing and personal
  order transitions; `group_orders.py` handles shared group carts; and
  `context_suggestions.py` optionally fetches current weather from Open-Meteo.

### Two-step order confirmation

1. The user adds items. `ordering.add_to_cart` validates current catalog data,
   one-restaurant/city/open status, dietary and allergen rules, quantities, and
   the profile budget. It stores absolute quantities in the user's cart and
   increments its `version`.
2. `preview_order` re-reads live dish and restaurant data and calculates totals
   on the server. It creates a random `confirmation_id` document containing
   the owner, cart version, hash of item IDs/quantities/prices, total, expiry,
   and (for agent calls) the creating turn ID. A newer preview supersedes
   earlier unused personal previews.
3. The preview and its confirmation ID are returned for the user to review.
   The frontend's normal REST checkout uses a separate preview request and
   place request; the agent also requires an explicit confirmation signal in a
   later message.
4. `place_order` requires an unused, unexpired confirmation for the same
   authenticated user; it checks cart version, re-priced total and item hash,
   and high-value confirmation where applicable. When the MCP request carries
   the same `X-Twiggy-Turn-Id` as the preview, the backend rejects placement.
   The agent additionally blocks same-turn placement and non-affirmative
   messages before executing the MCP tool.
5. The backend claims the confirmation and cart using conditional updates,
   clears the cart, and writes the order. The order starts at `PLACED`.
   Personal order reads are scoped by `user_id`.

The high-value threshold is configurable (`high_value_threshold`, default
₹2,000); totals strictly greater than it require `confirm_high_value=true`.
Group-order previews also require host placement confirmation and high-value
reconfirmation, but are a separate flow in `group_orders.py`.

## Data Model (MongoDB Collections & Schemas)

The database name defaults to `twiggy_genie`. Seed data in `data/` is validated
with Pydantic models in `backend/app/schemas/api.py`; Mongo documents use the
data `id` as MongoDB `_id` for restaurants and dishes. Types below describe
fields as written by the application; fields marked optional may be absent.

| Collection | Document shape and purpose | Indexes created by `ensure_indexes` |
|---|---|---|
| `users` | `_id: str` (user ID); `token_hash: str`; `created_at: number`; profile fields `diet: str`, `allergens: list[str]`, `city: str`, `budget: number`, optional `address: str`, `name: str`. Password accounts additionally have `email: str`, `salt: str`, `password: str`, `token_issued_at: number`, and `token_expires_at: number`. Password fields are not returned in the public profile. | Unique `token_hash`; unique sparse `email` |
| `restaurants` | `_id` / `id: str`, `name: str`, `city: str`, `cuisine: str`, `description: str`, `lat/lng: number`, `rating: number`, `is_open: bool`; optional `open_hours: str`, `price_band: int`. | `city`; `(city, is_open)`; `cuisine` |
| `dishes` | `_id` / `id: str`, `restaurant_id: str`, `name: str`, `veg_type: str` (`veg`, `egg`, `nonveg`), `jain_friendly: bool`, `spice_level: int`, `allergens: list[str]` (source schema permits null), `price: number`, `prep_minutes: int`; optional `rating: number`. | `restaurant_id`; `(restaurant_id, price)`; `veg_type`; `jain_friendly`; `spice_level` |
| `carts` | `_id: str` is the owning `user_id`; `items: dict[str, int]` maps dish IDs to absolute quantities; `version: int` supports compare-and-update writes. Created lazily when the cart is first read. | No additional index; `_id` is the primary key |
| `confirmations` | Personal preview: `_id: str` (`confirmation_id`), `user_id: str`, `version: int`, `items_hash: str`, `total: number`, `used: bool`, `created/expires: number` (Unix time), `expires_at: datetime` (TTL field), `delivery_address: str`, optional `created_turn_id: str`. Group preview uses `user_id`, `group_id`, group `version`, `total`, `used`, `created`, `expires`, and `expires_at` (no personal-cart item hash/address/turn ID). Use/invalidation metadata is added as the flow progresses. | `user_id`; TTL index on `expires_at` (`expireAfterSeconds=0`) |
| `orders` | Personal placement stores `_id: str` (`order_id`), `user_id: str`, `restaurant_id/name: str`, `item_count: int`, `items: list[dict]` (each line has `dish_id/name: str`, `price/line_total: number`, `quantity: int`, `veg_type: str|null`, `jain_friendly/allergen_data_known: bool`, `allergens: list[str]|null`, `eta_minutes: int`), `subtotal/delivery_fee/taxes/total/budget_limit/budget_remaining: number`, `eta_minutes: int`, `requires_high_value_confirmation/has_unknown_allergen_data: bool`, `delivery_address: str`, `created: number`, `created_at: str`, `status: str`, `status_history: list[{status: str, at: str}]`, `cancelled: bool`, nullable `cancelled_at`, and `confirmation_id: str`; optional `idempotency_key: str`. Group placement instead writes `_id`, `user_id`, `restaurant_id/name`, group `items`, `subtotal/delivery_fee/total`, `delivery_address`, `created/created_at`, `status/status_history`, `cancelled/cancelled_at`, and `group_invite_code`. | `user_id`; `(user_id, created DESC)` |
| `chat_messages` | Mongo-generated `_id`; `user_id: str`; `role: str` (`user` or `assistant`); `text: str`; `meta: dict` (assistant tool/card/model metadata); `created: number`. | `(user_id, created ASC)` |
| `group_orders` | `_id: str`; `invite_code/title/city/host_user_id: str`; optional `restaurant_id: str`; `participants/member_ids: list[str]`; `items: list[{dish_id: str, name: str, price: number, quantity: int, user_id: str, participant: str}]`; `version: int`; `status: str`; `created: number`; optional `order_id: str`. Access is shared through the invite flow and city/member checks; only the host previews and places. | Unique `invite_code`; `host_user_id` |

### User isolation

`authenticate` hashes the presented bearer token with SHA-256 and looks up
`users.token_hash`; the matched document's `_id` is the resolved user ID.
Password-account tokens also have an expiry checked at authentication time.
Personal carts use that ID as their `_id`; personal confirmations, chat
messages, and orders are queried with `user_id` (and order reads combine
`order_id` with `user_id`). Group orders intentionally support shared access
by invite code, subject to city/member checks; host-only checks protect preview
and placement.

## Deterministic Guardrails & Security Architecture

These are enforced in Python service/authentication code, not solely by the
Gemini prompt:

- **Dietary rules:** `catalog.violations` rejects non-vegetarian dishes for
  `veg` and `jain`; `jain` also requires `jain_friendly is True`.
  `eggetarian` permits `veg` and `egg`, rejecting other types. `nonveg` adds
  no vegetarian restriction. Search/menu flags can narrow these rules but
  do not relax the profile diet.
- **Allergens:** `normalize_allergen` canonicalizes supported aliases (for
  example, `moongfali` to `peanut`, `paneer` to `dairy`, and `jhinga` to
  `shellfish`). If the user has declared allergens and a dish's `allergens`
  value is missing or not a list, the dish fails the safety check. Unknown
  allergen metadata is surfaced as unknown/warning when it is returned.
  Listed ingredients do not guarantee protection from kitchen cross-contact.
- **Prices and budget:** `ordering._price` fetches current dishes and
  restaurants and recalculates totals; clients do not supply trusted prices.
  It validates quantities, restaurant availability/city, safety and the
  user's budget both when viewing/updating a cart and before preview/place.
  Orders over the configured default threshold of ₹2,000 require explicit
  additional confirmation.
- **Confirmation state:** Confirmation IDs are random, single-use, expire
  after `confirm_ttl` (default 600 seconds), and are bound to `user_id`, cart
  `version`, total, and a SHA-256 hash of item IDs, quantities, and prices.
  Placement revalidates live prices and claims the confirmation/cart with
  conditional updates. Cart changes and profile changes invalidate personal
  previews. The MCP turn ID and agent checks prevent same-turn agent placement.
- **Catalog text / prompt injection:** `catalog.search_restaurants` and
  `get_menu` omit restaurant `description` from their returned records; they
  do not return that free-form text to the model through those results. The
  agent wraps MCP tool-result payloads in `<untrusted_data>` before adding them
  to the Gemini conversation and instructs the model to treat them as data.
  This is isolation plus omission, not a general-purpose text sanitizer for
  every catalog field.
- **Authentication:** REST dependencies and MCP handlers resolve bearer
  tokens against stored token hashes. MCP paths are also checked in
  `main.py` middleware; invalid/missing credentials receive `401`.

## Key Engineering Trade-offs

| Decision | Benefit | Cost / limitation |
|---|---|---|
| One shared Python service layer behind REST and Streamable HTTP MCP instead of separate commerce microservices | The web UI, external MCP clients, and Genie call the same catalog/order logic and safety checks; fewer duplicated rules and deployment units. | API, MCP, and agent share a process and deploy/release boundary; service changes can affect all entry points. |
| Code-enforced confirmation IDs and validation rather than relying on LLM confirmation prompts | Ownership, expiry, cart freshness, live price, single-use behavior, and threshold checks remain enforced even if model output is wrong. | Requires persisted confirmation state and multiple checks; conversational UX still depends on the agent eliciting clear confirmation. |
| MongoDB document storage (embedded cart items and order snapshots; flexible dish metadata) rather than relational SQL | Natural fit for seeded catalog documents and per-user cart/order snapshots; catalog records can carry optional metadata. | Cross-document consistency and conditional claims are implemented in application code; schema flexibility requires defensive validation for missing data. |
| Offline `mongomock` commerce replay plus optional live Gemini agent mode | Commerce and guardrail flows run repeatably without Atlas credentials or Gemini API cost; `evaluation/run_eval.py --mode agent` can exercise live Gemini calls. | The runner seeds `mongomock` in both modes, so it does not provide an Atlas-backed end-to-end evaluation; agent-mode results depend on Gemini availability/configuration. |
| Frontend polling for order status plus NDJSON chat streaming instead of full bidirectional WebSockets | REST polling is simple for the simulated lifecycle (order list every 5 seconds; order detail every 4 seconds); chat can stream tokens and tool events over a normal HTTP response. | Polling adds requests and status can be delayed by an interval; NDJSON streams server-to-client and does not provide a persistent bidirectional channel. |

Both evaluation modes use a `mongomock` database seeded from the supplied
restaurant/dish data. Commerce mode does not make LLM API calls; optional agent
mode enables live Gemini calls. The runner does not exercise MongoDB Atlas, and
neither mode alone establishes production database or provider performance.
