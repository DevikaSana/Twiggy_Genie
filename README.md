# Twiggy Genie
### AI-Powered Food Ordering Through the Model Context Protocol (MCP)

**AccioJob India AI Open Competition | Round 2 — AI Engineer Build Challenge**

Twiggy Genie is an AI-powered food-ordering platform that enables users to discover restaurants, explore menus, and place food orders through natural-language conversations with AI assistants.

The platform combines a shared commerce backend, an authenticated remote Model Context Protocol (MCP) server, and an intelligent conversational AI agent. It supports both its own web-based ordering experience and integration with compatible external AI assistants.

Twiggy Genie operates across six Indian cities — Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, and Pune — using a dataset containing **120 restaurants, 3,000 dishes, and 40 sample user intents**.

---

## 1. Project Overview

Twiggy Genie demonstrates how conversational AI and standardized tool integration can transform traditional food ordering into an intelligent, secure, and accessible experience.

Users can express food preferences in natural language, such as:

> Find spicy vegetarian food under ₹300, deliverable within 30 minutes, without peanuts.

The AI agent interprets the request, extracts relevant constraints, invokes the appropriate commerce tools, evaluates available options, and assists the user throughout the ordering process.

### Key Capabilities

- Natural-language food discovery and conversational ordering.
- Restaurant and menu search using dietary, price, cuisine, availability, and delivery constraints.
- Authenticated MCP integration for external AI assistants.
- Real-time cart management with server-side price calculation.
- Secure order preview, confirmation, placement, tracking, and cancellation.
- Deterministic dietary, allergen, and budget guardrails.
- Streaming AI responses and visible tool execution.
- Voice ordering, Hinglish understanding, and group ordering.
- Contextual suggestions based on time and optional weather information.

---

## 2. Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 18, TypeScript, Vite |
| Styling | Tailwind CSS v4 |
| UI and Animation | Motion, Lucide React |
| Routing | React Router |
| API Communication | Axios |
| State Management | Zustand, TanStack Query |
| Backend | Python, FastAPI |
| Database | MongoDB Atlas, PyMongo |
| AI Framework | LangChain |
| Language Model | Google Gemini |
| Tool Integration | MCP Python SDK, Streamable HTTP |
| Authentication | Bearer-token authentication |
| Testing | Pytest, custom evaluation framework |
| Deployment | Docker, Render Blueprint |

---

## 3. System Architecture

Twiggy Genie follows a modular architecture in which the REST API and MCP server share the same underlying commerce services and business rules.

This ensures consistent validation, pricing, authentication, and safety enforcement regardless of whether an operation originates from the web application or an external AI assistant.

```mermaid
flowchart LR
    Web["React Web Application"]
    External["External AI Assistants"]
    REST["FastAPI Commerce API"]
    Agent["LangChain + Gemini Agent"]
    MCP["Authenticated MCP Server"]
    Services["Commerce Services and Guardrails"]
    DB[("MongoDB Atlas")]

    Web --> REST
    Web --> Agent
    External --> MCP
    Agent --> MCP
    REST --> Services
    MCP --> Services
    Services --> DB
```

### Architecture Components

**Frontend Application**

A React-based web application providing restaurant discovery, authentication, conversational ordering, cart management, and group-order functionality.

**Commerce API**

A FastAPI backend responsible for authentication, restaurant discovery, menu operations, cart management, and order lifecycle management.

**MCP Server**

An authenticated remote MCP server implemented using the official Python MCP SDK. It exposes eight typed commerce tools over Streamable HTTP.

**Conversational AI Agent**

A LangChain-based agent integrated with Google Gemini. It interprets user requests, coordinates MCP tool execution, manages conversational context, and streams responses to the frontend.

**Database Layer**

MongoDB Atlas provides persistent storage for application data, user-specific operations, orders, and conversational context.

### Detailed Design Documentation

- [High-Level Design](docs/HLD.md)
- [Low-Level Design](docs/LLD.md)
- [REST API Documentation](docs/API.md)
- [MCP Integration Documentation](docs/MCP.md)

---

## 4. Implementation Milestones

| Milestone | Description | Implementation |
|---|---|---|
| M1 — Authentication | User registration, login, token rotation, logout, profile management, and user isolation | Complete |
| M2 — Commerce API | Restaurant discovery, menu operations, server-priced carts, and order lifecycle | Complete |
| M3 — MCP Server | Authenticated Streamable HTTP server with eight typed tools | Complete |
| M4 — AI Agent | LangChain, Gemini streaming, persisted conversations, and MCP client execution | Complete |
| M5 — Safety Guardrails | Allergen protection, dietary validation, budget enforcement, confirmation security, and prompt-injection defenses | Complete |
| M6 — Evaluation | Automated evaluation of 40 supplied intents and 15 end-to-end safety scenarios | Complete |
| Bonus Features | Voice ordering, Hinglish, group orders, and contextual suggestions | Implemented |

---

## 5. Project Structure

```text
Twiggy-genie/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── auth.py
│   │   │   └── routes.py
│   │   ├── core/
│   │   │   ├── config.py
│   │   │   └── security.py
│   │   ├── db/
│   │   │   ├── mongodb.py
│   │   │   └── seed.py
│   │   ├── schemas/
│   │   ├── services/
│   │   ├── tests/
│   │   ├── agent.py
│   │   └── main.py
│   ├── mcp_server/
│   │   └── server.py
│   └── tests/
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── lib/
│   │   ├── api.ts
│   │   ├── index.css
│   │   └── main.tsx
│   ├── package.json
│   └── vite.config.ts
├── data/
│   ├── restaurants.json
│   ├── dishes.json
│   └── intents.json
├── docs/
│   ├── HLD.md
│   ├── LLD.md
│   ├── API.md
│   └── MCP.md
├── evaluation/
│   ├── run_eval.py
│   ├── results.json
│   └── EVAL_REPORT.md
├── Dockerfile
├── render.yaml
├── requirements.txt
└── README.md
```

---

## 6. Getting Started

### Prerequisites

Ensure the following are installed and configured:

- Python 3.10 or later
- Node.js 20 or later
- npm
- MongoDB Atlas account
- Google Gemini API key

### Step 1: Clone the Repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd Twiggy-genie
```

### Step 2: Configure Environment Variables

Create a `.env` file in the project root using `.env.example` as a reference.

```env
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
DATABASE_NAME=twiggy_genie
GOOGLE_API_KEY=<your-gemini-api-key>
GEMINI_MODEL=gemini-2.5-flash
MCP_URL=
```

Replace the placeholders with your actual credentials.

Never commit `.env` files, API keys, or database credentials to version control.

### Step 3: Install Backend Dependencies

```bash
python -m pip install -r requirements.txt
```

### Step 4: Initialize the Database

```bash
cd backend
python -m app.db.seed
```

This initializes the application dataset in MongoDB.

### Step 5: Start the Backend Server

From the `backend` directory:

```bash
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

The backend exposes the following endpoints:

| Endpoint | Description |
|---|---|
| `/health` | Application health check |
| `/docs` | Interactive Swagger API documentation |
| `/api/*` | Commerce and authentication APIs |
| `/mcp` | Streamable HTTP MCP server |

Local backend address: `http://localhost:8000`

### Step 6: Start the Frontend

Open a separate terminal:

```bash
cd frontend
npm install
npm run dev
```

The Vite development server will display the frontend URL in the terminal.

### Step 7: Build for Production

```bash
cd frontend
npm run build
```

The generated production assets are configured to be served by the FastAPI application.

---

## 7. Commerce API and Order Management

The commerce backend provides a consistent interface for restaurant discovery, menu retrieval, cart operations, and order processing.

### Order Lifecycle

```text
PLACED
   |
   v
ACCEPTED
   |
   v
PREPARING
   |
   v
READY_FOR_PICKUP
   |
   v
OUT_FOR_DELIVERY
   |
   v
DELIVERED
```

The order lifecycle also supports cancellation of eligible orders.

All cart totals and order prices are recalculated and validated on the server to prevent client-side price manipulation.

---

## 8. Model Context Protocol Integration

Twiggy Genie exposes its commerce capabilities through an authenticated remote MCP server using Streamable HTTP.

**MCP Endpoint:** `/mcp`

**Authentication:** Bearer-token authentication.

### Available MCP Tools

| Tool | Responsibility |
|---|---|
| `search_restaurants` | Discover restaurants matching user requirements |
| `get_menu` | Retrieve menus with dietary and allergen filtering |
| `add_to_cart` | Add, update, or remove dishes from a cart |
| `view_cart` | Retrieve the current cart and server-calculated totals |
| `preview_order` | Validate the cart and generate a confirmation ID |
| `place_order` | Place an order after explicit confirmation |
| `track_order` | Retrieve order status and lifecycle history |
| `cancel_order` | Cancel eligible orders |

### MCP Authentication

Requests to the MCP server require a valid Bearer token.

```http
Authorization: Bearer <token>
```

The same commerce services and safety checks are used by both the REST API and MCP tools.

Refer to [docs/MCP.md](docs/MCP.md) for integration details and an example MCP client.

---

## 9. Authentication and Evaluation Token

Twiggy Genie provides an evaluation-token endpoint:

```http
POST /api/eval/token
```

Example request:

```bash
curl -X POST http://localhost:8000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":1000}'
```

Example response:

```json
{
  "token": "<opaque-bearer-token>"
}
```

Use the returned token to authenticate requests:

```http
Authorization: Bearer <token>
```

The authentication layer supports user-specific access control across commerce and MCP operations.

---

## 10. Safety and Guardrail Implementation

Twiggy Genie implements deterministic backend-level validation to ensure that important ordering constraints are enforced independently of AI-generated responses.

### Allergen Protection

- Normalizes common allergen names and synonyms.
- Treats missing or unknown allergen metadata as unsafe for users with relevant allergies.
- Identifies missing allergen information explicitly.

### Dietary Validation

- Enforces vegetarian and Jain dietary requirements.
- Validates dish metadata before allowing cart operations.

### Budget Enforcement

- Performs server-side price calculation.
- Validates cart totals against user-defined budgets.
- Requires additional explicit confirmation for orders exceeding ₹2,000.

### Order Confirmation Security

- Generates single-use, expiring confirmation IDs.
- Binds confirmations to the authenticated user, cart version, and item hash.
- Invalidates previews when cart contents change.
- Prevents order placement in the same agent turn as order preview.

### Prompt-Injection Protection

- Treats restaurant and dish descriptions as untrusted input.
- Removes adversarial content before passing descriptions to clients and models.
- Isolates MCP tool outputs using `<untrusted_data>` tags.

### User Isolation

- Authenticates incoming requests.
- Scopes cart and order operations to the authenticated user.
- Prevents unauthorized access to other users' ordering data.

---

## 11. Additional Features

### Voice Ordering

Browser-based speech recognition and text-to-speech support for conversational food ordering.

### Hinglish Understanding

Supports Hinglish expressions to make conversational ordering more accessible.

### Group Ordering

Provides shared invite codes and consolidated order previews for group-based food ordering.

### Contextual Suggestions

Provides time-based food recommendations and optional weather-aware suggestions using Open-Meteo, with fallback behavior when weather information is unavailable.

---

## 12. Testing and Evaluation

Twiggy Genie includes automated tests and a dedicated evaluation framework for validating commerce operations and safety behavior.

### Run Automated Tests

```bash
python -m pytest backend/app/tests backend/tests -v
```

### Run the Evaluation Framework

```bash
python evaluation/run_eval.py --mode commerce
```

The evaluation framework executes the 40 supplied sample intents and 15 end-to-end ordering and security scenarios.

### Recorded Evaluation Results

The following results are documented in `evaluation/EVAL_REPORT.md`.

| Evaluation Metric | Result |
|---|---:|
| Evaluation Mode | Commerce |
| Database Backend | mongomock |
| Supplied Sample Intents | 40 |
| End-to-End Safety Scenarios | 15 |
| Total Scenarios | 55 |
| Passed | 55 |
| Failed | 0 |
| Pass Rate | 100.0% |
| Safety Violations | 0 |
| Average Latency | 59.02 ms |
| Model Cost | N/A |

**Evaluation Environment:** The recorded results were generated using `mongomock` as an offline replay of the supplied restaurant and dish dataset. Commerce-mode evaluation does not make live Gemini API calls. These results should not be interpreted as live MongoDB Atlas or production performance measurements.

Detailed results are available in:

- [Evaluation Report](evaluation/EVAL_REPORT.md)
- [Machine-Readable Results](evaluation/results.json)
- [Evaluation Runner](evaluation/run_eval.py)

---

## 13. Deployment

The repository includes deployment configurations for containerized execution and cloud hosting.

### Deployment Assets

- `Dockerfile` — Multi-stage build using Node.js 20 for frontend assets and Python 3.10 for the backend runtime.
- `render.yaml` — Render Blueprint configuration.

### Required Environment Variables

Configure the following variables in the hosting platform:

```env
MONGODB_URI=<your-mongodb-atlas-uri>
DATABASE_NAME=twiggy_genie
GOOGLE_API_KEY=<your-gemini-api-key>
GEMINI_MODEL=gemini-2.5-flash
```

### Post-Deployment Verification

1. Verify the backend `/health` endpoint.
2. Confirm MongoDB Atlas connectivity.
3. Test authentication and REST API operations.
4. Verify the publicly accessible `/mcp` endpoint using an MCP client.
5. Test the frontend and conversational ordering workflow.

The repository contains deployment configurations; successful deployment must be verified in the target hosting environment.

---

## 14. Known Limitations

- Live MongoDB Atlas seeding and live Google Gemini API requests require an internet-connected environment.
- The recorded commerce evaluation uses an offline `mongomock` backend.
- Allergen metadata cannot guarantee the absence of kitchen cross-contact. Users with severe allergies should confirm preparation practices directly with the restaurant.
- Delivery ETA calculations assume an average city travel speed of 25 km/h and use restaurant coordinates or city-centroid fallbacks where applicable.
- Weather-based suggestions use Open-Meteo and fall back to time-of-day suggestions when weather data is unavailable.

---

## 15. Project Objective

Twiggy Genie demonstrates the practical integration of conversational AI, backend commerce systems, and the Model Context Protocol to create a secure and interoperable food-ordering experience.

By exposing a shared commerce backend through REST APIs and authenticated MCP tools, the platform enables its native AI assistant and compatible external AI clients to interact with the same ordering infrastructure and deterministic safety mechanisms.

The project focuses on building an extensible AI-powered commerce system in which natural-language interaction, structured tool execution, secure transactions, and user-specific business rules work together.

---

**Project:** Twiggy Genie  
**Competition:** AccioJob India AI Open Competition — Round 2  
**Challenge:** AI Engineer Build Challenge