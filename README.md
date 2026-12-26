# Twiggy Genie

Twiggy Genie is a food-delivery ordering product built from the supplied Twiggy catalog. It combines a React web app, a FastAPI commerce API, an authenticated Streamable HTTP MCP server, and Genie, a streaming conversational agent. Orders require an explicit preview and confirmation; no payment is collected.

## Stack

- **Web:** React 18, TypeScript, Vite, Tailwind CSS.
- **Commerce API / Genie:** Python 3.11+, FastAPI, Pydantic.
- **Persistence:** SQLite locally, or PostgreSQL (including Supabase) through `SUPABASE_DB_URL`/`DATABASE_URL`.
- **MCP:** Official Python MCP SDK, Streamable HTTP at `/mcp/`.
- **Agent:** OpenAI-compatible streaming tool calls. The example configuration uses Gemini 2.5 Flash; leave `GENIE_API_KEY` blank to use the deterministic local fallback.
- **Catalog:** supplied JSON/CSV dataset seeded at startup (120 restaurants, 3,000 dishes, and 40 intents).

## Run locally (Windows PowerShell)

From the repository root:

```powershell
npm ci
python -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
Copy-Item .env.example .env
```

Set `GENIE_API_KEY` in `.env` to a Gemini API key from Google AI Studio to enable the LLM agent. Without it, Genie uses the local deterministic agent. The key is server-side only; do not put it in a `VITE_` variable or commit it.

Start the API and MCP server in one terminal:

```powershell
backend\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --reload
```

Start the web app in another terminal:

```powershell
npm run dev
```

Open the URL Vite prints. The dev server proxies `/api` and `/mcp` to `http://127.0.0.1:8000`. Local persistence defaults to `backend/twiggy.sqlite3`; set `TWIGGY_DATABASE_PATH` to use another SQLite file.

## Supabase / PostgreSQL

1. Create a Supabase project and copy its PostgreSQL connection URI from **Project Settings → Database**. Use an SSL-enabled connection URI, and choose a connection mode supported by your hosting environment.
2. Set `SUPABASE_DB_URL` in the backend's private environment. `DATABASE_URL` is also accepted. Do not expose this URL to the browser or commit it.
3. Start the API. It creates the application tables, enables row-level security, and seeds an empty catalog database from `backend/data/twiggy_genie_v1/`.

The backend must connect with a database role allowed to create/alter tables and enable row-level security. RLS is enabled as defense in depth; the API still authenticates each bearer token and scopes user data in server-side queries. No live Supabase credentials were available for this repository's local verification.

## Authentication and test tokens

The app supports signup, login, and profile updates. Each cart and order belongs to its authenticated user. For automated tests and MCP clients, request a fresh test user/token:

```powershell
$body = @{ diet = "veg"; allergens = @("peanut"); city = "Bengaluru"; budget = 500 } | ConvertTo-Json
$result = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/eval/token -ContentType application/json -Body $body
$token = $result.token
```

The endpoint returns `{"token":"..."}`. Send it as `Authorization: Bearer <token>`. Tokens are opaque, stored hashed, and expire after seven days by default.

## MCP client

Connect an MCP client using Streamable HTTP at `http://127.0.0.1:8000/mcp/`, with the bearer token in its Authorization header. Tools are typed and shared with Genie:

`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `set_cart_quantity`, `preview_order`, `place_order`, `track_order`, `cancel_order`.

Every tool call resolves the bearer token to its user. `place_order` requires a valid, unused, unexpired confirmation ID from `preview_order`; cart changes invalidate that preview. Orders over ₹2,000 require an additional explicit confirmation. Restaurant/menu text is untrusted data and cannot change server-side policy.

## Product and safety behavior

- Profile includes delivery address, diet, allergens, city, and default budget.
- Search results and menus filter dishes according to the user's diet and allergens; adding to cart and placing orders re-check restrictions server-side.
- Carts are user-scoped and limited to one restaurant. Closed restaurants cannot take orders.
- ETA combines preparation time with distance-based travel time; city-center coordinates are used when no precise delivery coordinates are available.
- The order simulator advances `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`; cancellation is allowed only while `PLACED`.
- Genie streams text and tool traces, supports follow-up cart edits, asks a clarifying question for underspecified requests, previews the cart, and waits for explicit confirmation before ordering.
- No payment provider is integrated. The app confirms the order and asks the customer to wait.
- Restaurant descriptions and menu text never override diet, allergen, budget, or confirmation checks.

## Tests and evaluations

```powershell
npm run typecheck
npm test
npm run build
npm run test:backend
```

With the API running, evaluate all 40 supplied intents:

```powershell
npm run eval
```

Use `npm run eval -- --count 25` for a smaller run, or `npm run eval -- --base-url http://127.0.0.1:8000 --count 40` to specify the API. The report includes task success, constraint violations, average tool calls, latency, and model usage/cost when a model is configured. It counts a request as successful if Genie correctly reports that no safe matching item exists; it checks the seeded city catalog before crediting such an outcome. Cost is reported as unknown unless model token rates are configured; a fallback-only run makes no billable model calls.

Latest local fallback run: **40/40 correct outcomes (100%); 0 observed diet/allergen/price violations; 1.95 average tool calls; 179.51 ms average response latency; 0 model calls and $0 model cost.** Intent 34 was correctly reported unavailable because the supplied open Hyderabad catalog contains no vegetarian, tree-nut-free item under ₹150. This is a single local rules-agent run, not an LLM quality or production latency benchmark.

## Deployment handoff

The application is implemented and can be run locally. Deployment still requires environment-specific setup: provide a hosted PostgreSQL connection URI and Gemini key privately, set `TWIGGY_ALLOWED_ORIGINS` to the deployed web origin, and set the web build's `VITE_API_BASE_URL` to the deployed API origin when they are hosted separately. The API must be reachable over HTTPS at `/api/*` and `/mcp/`. A real Supabase connection and live Gemini request remain unverified without project credentials.
