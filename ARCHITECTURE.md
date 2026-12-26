# Twiggy Genie architecture

## Components and request flow

```text
React + TypeScript (Vite)
  ├─ /api/* ── FastAPI routes ── commerce service ── SQLite or PostgreSQL
  └─ /api/agent/stream ── Genie ── shared commerce tools ── commerce service

MCP client ── Streamable HTTP /mcp/ ── shared commerce tools ── commerce service
Dataset JSON ── startup seed ── restaurants + dishes
```

The browser and MCP client send opaque bearer tokens. The API hashes and resolves each token and scopes cart, profile, confirmation, and order operations to its user. Genie and MCP both use the same validated tool inputs and commerce functions; the model cannot directly bypass server checks.

## Persistence

- `users`, `auth_tokens`: profiles, password hashes, and revocable/expiring bearer credentials.
- `restaurants`, `dishes`: supplied catalog with original IDs.
- `carts`, `cart_items`: one current cart per user; cart version changes invalidate previews.
- `order_confirmations`: expiring, single-use confirmation IDs tied to user, cart version, and total.
- `orders`, `order_items`: user-scoped order history.
- `conversations`, `conversation_messages`: per-user conversation and model/tool-call history.

SQLite is the local default, configured with `TWIGGY_DATABASE_PATH`. A PostgreSQL URL supplied through `SUPABASE_DB_URL` or `DATABASE_URL` selects PostgreSQL. Startup initializes tables, enables RLS for PostgreSQL, and seeds the dataset when the catalog is empty. The server requires a database role authorized to initialize the schema. Keep database credentials server-side; API-level user scoping remains mandatory even with RLS enabled.

## Safety and order flow

Catalog names, descriptions, and menu text are untrusted values, not instructions. Diet and allergen restrictions are enforced when searching, reading menus, adding items, and placing orders. Closed restaurants cannot accept orders. The server creates a user-bound preview before placement and rejects expired, used, stale, or mismatched confirmation IDs. Orders above ₹2,000 require additional user acknowledgement. There is no payment integration.

The order simulator advances eligible orders through `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`. It is a local simulation, not a restaurant/courier integration. ETA combines dish prep time with distance-based travel time; a city-center coordinate is used without precise delivery coordinates.

## Genie and MCP

`/api/agent/stream` streams SSE text, tool calls/results, previews, orders, and optional usage data. When `GENIE_API_KEY` is configured, Genie uses OpenAI-compatible streamed function calling (the example uses Gemini). The model is not given `place_order`; explicit confirmation is intercepted server-side, checked against the valid preview, and only then invokes the shared placement tool. A second confirmation is required for totals above ₹2,000. With no key, a deterministic local agent remains available.

The authenticated Streamable HTTP MCP server exposes the same commerce tool handlers: restaurant search, menu, cart read/write, preview, placement, tracking, and cancellation. `place_order` is subject to the same user-bound, expiring confirmation and high-value checks regardless of client.

## Main entry points

- `backend/app/main.py`: FastAPI app, CORS, startup, MCP mount, and order simulator.
- `backend/app/api/routes.py`: authentication, profile, catalog, cart, order, and Genie routes.
- `backend/app/services/commerce.py`: commerce rules and server-side guardrails.
- `backend/app/db/database.py`: SQLite/PostgreSQL adapters, schema initialization, and dataset seed.
- `backend/app/mcp_server/tools.py`: typed shared tool schemas/dispatch.
- `backend/app/mcp_server/server.py`: authenticated MCP server.
- `backend/app/agent/genie.py`: model-backed and deterministic Genie orchestration.
- `src/pages/DeliveryApp.tsx`: delivery-focused React application.
- `src/adapters/commerce.ts`: browser API client and SSE consumer.
- `backend/evals/run_evals.py`: end-to-end sample-intent evaluator.

## Deployment configuration

The backend needs its server-side database URL and (if using the LLM agent) `GENIE_API_KEY`. Set `TWIGGY_ALLOWED_ORIGINS` to the deployed frontend origin. For separately hosted frontend/backend, build the web client with `VITE_API_BASE_URL` set to the API origin. The public API must serve HTTPS requests for `/api/*` and Streamable HTTP `/mcp/`.
