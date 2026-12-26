# High-Level Architecture (HLD) — Twiggy Genie

Twiggy Genie is an AI-powered food commerce platform exposing **Twiggy's real catalog, cart, order lifecycle, and safety guardrails** through three unified interfaces:

1. **External AI Assistants** (ChatGPT, Claude, Gemini, MCP clients) via an authenticated **Streamable HTTP MCP server** at `/mcp`.
2. **Twiggy Genie Conversational Web Agent** powered by **LangChain + Google Gemini**, speaking directly to the real `/mcp` server with NDJSON streaming.
3. **Twiggy Genie React Web App** (React 18, TypeScript, Vite, Tailwind CSS v4) sharing the exact same MongoDB-backed cart and order state.

```mermaid
flowchart LR
    subgraph Clients
        Web["React 18 + TS Web App<br/>(Voice / Hinglish / Groups)"]
        Ext["External AI Assistants<br/>(Claude / ChatGPT / Gemini)"]
    end

    subgraph Backend["FastAPI Application (Python 3.10+)"]
        REST["REST Commerce & Auth API<br/>/api/*"]
        Agent["Genie AI Agent<br/>LangChain + Gemini<br/>/api/chat (NDJSON stream)"]
        MCP["Authenticated MCP Server<br/>Streamable HTTP /mcp<br/>(8 typed tools)"]
        Guard["Deterministic Safety Layer<br/>Diet • Allergens • Missing Data<br/>Budget • ₹2,000 • Turn Gate"]
        Services["Domain Services<br/>catalog • ordering • group_orders<br/>hinglish • context_suggestions"]
    end

    DB[("MongoDB Atlas<br/>twiggy_genie")]
    LLM["Google Gemini API"]
    Weather["Open-Meteo API<br/>(optional, graceful fallback)"]

    Web -->|Bearer token| REST
    Web -->|Bearer token + NDJSON| Agent
    Ext -->|Bearer token + Streamable HTTP| MCP
    Agent -->|Real MCP ClientSession| MCP
    Agent --> LLM
    REST --> Guard --> Services --> DB
    MCP --> Guard
    Services -.-> Weather
```

## Key Architectural Principles

- **Single Source of Truth:** REST, MCP, and Genie AI all execute the exact same `catalog.py` and `ordering.py` service logic against MongoDB Atlas.
- **Zero-Trust LLM Boundary:** Safety guardrails (diet, allergens, missing allergen metadata, ₹2,000 high-value reconfirmation, closed restaurants, city isolation, confirmation validity/expiry/single-use, same-turn blocking) are enforced in Python backend code—never left solely to system prompts.
- **Prompt-Injection Defense:** Untrusted restaurant descriptions are stripped from search/menu responses, and all MCP tool results fed to Gemini are wrapped in `<untrusted_data>` tags.
- **Per-User Isolation:** Every user session uses a SHA-256-hashed opaque Bearer token. Carts, orders, confirmations, and chat history are strictly scoped by `user_id`.
