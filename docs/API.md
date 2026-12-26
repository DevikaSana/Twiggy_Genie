# REST API Reference — Twiggy Genie

Base URL: `http://localhost:8000` (Swagger UI: `/docs`). All endpoints except `/health`, `/api/health`, `/api/eval/token`, `/api/auth/register`, and `/api/auth/login` require:

```http
Authorization: Bearer <token>
```

## Health

- `GET /health` or `GET /api/health` — Returns service status, database connectivity (`connected`/`unavailable`), `gemini_configured`, and `mcp_endpoint`.

## Authentication & Profile (M1)

| Method | Path | Body | Description |
|---|---|---|---|
| `POST` | `/api/eval/token` | `{ diet, allergens?, city, budget?, address?, name? }` | Creates an evaluation user and returns `{ "token": "..." }` |
| `POST` | `/api/auth/register` | `{ email, password, profile }` | Registers a password account (`scrypt` hashed) and returns `{ token, user }` |
| `POST` | `/api/auth/login` | `{ email, password }` | Authenticates and rotates Bearer session token |
| `POST` | `/api/auth/logout` | — | Invalidates current session token |
| `GET` | `/api/me` | — | Returns authenticated user's public profile |
| `PUT` | `/api/me` | `Profile` | Updates profile, clears cart, and invalidates pending previews |

## Commerce (M2)

| Method | Path | Params / Body | Description |
|---|---|---|---|
| `GET` | `/api/restaurants` | `query`, `max_price`, `min_spice`, `max_eta`, `max_prep_minutes`, `cuisine`, `min_rating`, `include_closed`, `limit`, `lat`, `lng` | Search restaurants with safe dishes only |
| `GET` | `/api/restaurants/{id}/menu` | — | Full safe menu with `is_open`, `orderable`, `excluded_for_safety_count`, allergen disclaimer |
| `GET` | `/api/cart` | — | Live server-priced cart |
| `POST` | `/api/cart` | `{ dish_id, quantity }` | Sets dish quantity (0 removes); validates open/city/diet/allergens/single-restaurant/budget |
| `PATCH` | `/api/cart/{dish_id}` | `{ quantity }` | Updates a dish quantity |
| `DELETE` | `/api/cart/{dish_id}` | — | Removes a dish |
| `DELETE` | `/api/cart` | — | Clears cart |
| `POST` | `/api/orders/preview` | `{ delivery_address? }` | Validates cart and mints single-use `confirmation_id` |
| `POST` | `/api/orders` | `{ confirmation_id, confirm_high_value?, delivery_address? }` | Places order atomically |
| `GET` | `/api/orders` | — | Lists authenticated user's orders |
| `GET` | `/api/orders/{id}` | — | Live status & timestamped history (user-isolated) |
| `POST` | `/api/orders/{id}/cancel` | — | Cancels order if `PLACED` or `ACCEPTED` |

## Genie Agent (M4)

| Method | Path | Body | Description |
|---|---|---|---|
| `POST` | `/api/chat` | `{ message }` | Streams NDJSON events (`token`, `tool_start`, `tool_result`, `error`, `done`) |
| `GET` | `/api/chat` | — | Loads persisted conversation history |
| `DELETE` | `/api/chat` | — | Clears user conversation history |

## Bonus Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/suggestions` | Real IST time + optional live Open-Meteo weather suggestions |
| `GET` | `/api/groups` | List user's group orders |
| `POST` | `/api/groups` | Create a new group order with invite code |
| `GET` | `/api/groups/{code}` | Retrieve shared group order |
| `POST` | `/api/groups/{code}/join` | Join an open group order |
| `POST` | `/api/groups/{code}/items` | Add/update participant dish selection |
| `POST` | `/api/groups/{code}/preview` | Host generates consolidated preview |
| `POST` | `/api/groups/{code}/place` | Host places order with explicit confirmation |
