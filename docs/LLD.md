# Low-Level Architecture (LLD) — Twiggy Genie

## MongoDB Collections & Indexes (`twiggy_genie`)

| Collection | Primary Key / Unique Index | Other Indexes | Purpose |
|---|---|---|---|
| `users` | `_id`, `token_hash` (unique), `email` (unique, sparse) | — | Password accounts (`scrypt`) & eval users, profile preferences |
| `restaurants` | `_id` (`R001`–`R120`) | `city`, `(city, is_open)`, `cuisine` | 120 seeded restaurants across 6 Indian cities |
| `dishes` | `_id` (`D0001`–`D3000`) | `restaurant_id`, `(restaurant_id, price)`, `veg_type`, `jain_friendly`, `spice_level` | 3,000 seeded dishes with diet/allergen/spice/prep metadata |
| `carts` | `_id` (= `user_id`) | — | Live single-restaurant cart with optimistic `version` counter |
| `confirmations` | `_id` (`confirmation_id`) | `user_id`, `expires_at` (TTL=0) | Single-use order previews bound to `cart.version`, `items_hash`, `total`, and `created_turn_id` |
| `orders` | `_id` (`order_id`) | `user_id`, `(user_id, created desc)` | Persisted orders with deterministic lifecycle & `status_history` |
| `chat_messages` | `_id` | `(user_id, created asc)` | Persisted multi-turn Genie conversation history |
| `group_orders` | `_id`, `invite_code` (unique) | `host_user_id` | Shared group carts with participant labels & host confirmation |

## Order Confirmation & Atomic Placement Flow

```mermaid
sequenceDiagram
    participant U as User / AI Client
    participant A as Genie Agent (/api/chat)
    participant M as MCP Server (/mcp)
    participant O as ordering.py
    participant DB as MongoDB

    U->>A: "Order 2 paneer biryanis" (Turn T1)
    A->>M: add_to_cart + preview_order (x-twiggy-turn-id: T1)
    M->>O: preview_order(user, turn_id=T1)
    O->>DB: Insert confirmation (used=false, version=V, created_turn_id=T1)
    O-->>U: Preview (items, total, ETA, confirmation_id, high_value_flag)
    Note over A,M: Any place_order attempt inside Turn T1 is blocked deterministically!
    U->>A: "Yes, confirm" (Turn T2)
    A->>M: place_order(confirmation_id, confirm_high_value) (x-twiggy-turn-id: T2)
    M->>O: Validate user_id, expiry, unused, T2 != T1, cart.version == V, live price
    O->>DB: Atomic claim confirmation (used=true) & clear cart (version=V+1)
    O->>DB: Insert order (status=PLACED)
    O-->>U: Order ID + PLACED status + timestamped history
```

## Deterministic Order Lifecycle

States progress monotonically from `order.created` using `STEP_SECONDS` (default 30s):

`PLACED → ACCEPTED → PREPARING → READY_FOR_PICKUP → OUT_FOR_DELIVERY → DELIVERED`

Cancellation is permitted only in `PLACED` or `ACCEPTED`. Each read persists status advances and timestamped `status_history` entries to MongoDB.

## Safety Enforcement (`catalog.py` & `ordering.py`)

1. **Allergen normalization:** Maps synonyms (`peanuts`/`moongfali` → `peanut`, `milk`/`lactose`/`paneer` → `dairy`, `prawns`/`shrimp`/`jhinga` → `shellfish`, etc.).
2. **Missing allergen metadata:** If `dish.allergens` is `None` or not a list, users with any declared allergens are **blocked** (`allergen data missing (treated as unsafe)`), and all users see an explicit `allergen_warning`.
3. **Dietary enforcement:** Strict checks for `veg`, `jain` (`veg_type == "veg"` AND `jain_friendly is True`), `eggetarian`, and `nonveg`.
4. **ETA calculation:** Haversine distance between restaurant `(lat, lng)` and delivery coordinates at `25 km/h` + `dish.prep_minutes`.
5. **Budget & high-value guardrail:** Live server-side totals enforce `user.budget`. Orders above `₹2,000` require `confirm_high_value=true` after explicit reconfirmation.
6. **Prompt-injection isolation:** Restaurant descriptions (including adversarial strings in `R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`) are never returned to clients or LLMs.
