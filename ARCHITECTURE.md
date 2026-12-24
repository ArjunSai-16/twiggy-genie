# Twiggy Genie architecture

## Components

```text
React + TypeScript (Vite)
  ├─ /api/* ── Vite dev proxy ── FastAPI routes ── commerce service ── SQLite
  ├─ /api/agent/stream ───────── FastAPI ── local Genie rules agent ── commerce service
  └─ /mcp/ ───────────────────── FastMCP Streamable HTTP ── commerce service

Dataset JSON ── database startup seed ── restaurants + dishes tables
```

The browser stores an opaque bearer token. FastAPI resolves it on protected requests; MCP tools resolve the incoming HTTP bearer token for each tool call. Both surfaces call the same commerce service, which owns diet/allergen checks, cart rules, preview expiry, and order transitions.

## Main data

- `users` and `auth_tokens`: profile, password hash, and hashed/revocable bearer credentials.
- `restaurants` and `dishes`: imported catalog, preserving the supplied IDs.
- `carts` and `cart_items`: one current cart per user; cart version changes invalidate an order preview.
- `order_confirmations`: user-bound, expiring, single-use IDs tied to a cart version and total.
- `orders` and `order_items`: user-scoped order records.
- `conversations`: Genie confirmation and last-selected-dish state.

SQLite is the current local database choice. Use `TWIGGY_DATABASE_PATH` to select the file location. The dataset is seeded the first time an empty database is initialized.

## Trust and order lifecycle

Restaurant names/descriptions and dish text are untrusted catalog values. They are searchable data, never agent instructions. Diet and allergen rules are enforced again when adding items and placing orders, not solely by Genie. Order placement requires an unexpired preview belonging to the same user and unchanged cart. A second explicit acknowledgement is required above ₹2,000. No payment API is called.

The order simulator derives status from elapsed time since placement; the tracking endpoint updates and returns the current simulated state. It is not a live restaurant or courier integration.

## Genie implementation status

The `/api/agent/stream` endpoint emits SSE events for streamed text, tool calls, cart changes, previews, and placed orders. The current assistant is deterministic and rules-based and invokes the shared commerce service directly. No LLM SDK/provider, model credentials, model tool-calling loop, or model cost is configured. Treat evaluation results as a local rules-agent smoke/eval report, not evidence of LLM performance.

## Local entry points

- `backend/app/main.py`: FastAPI application, startup seed, and MCP mount.
- `backend/app/api/routes.py`: auth, profile, catalog, cart, order, and agent routes.
- `backend/app/services/commerce.py`: commerce logic and server-side safety rules.
- `backend/app/mcp_server/server.py`: authenticated MCP tools.
- `backend/app/agent/genie.py`: current deterministic Genie orchestration.
- `src/pages/DeliveryApp.tsx`: delivery-focused React application screens.
- `src/adapters/commerce.ts`: browser API client and SSE reader.
- `backend/evals/run_evals.py`: sample-intent HTTP evaluation runner.
