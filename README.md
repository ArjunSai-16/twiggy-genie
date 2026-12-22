# Twiggy Genie

Twiggy Genie is a food-delivery ordering experience backed by the supplied Twiggy dataset. It includes a React web app, a FastAPI commerce API, SQLite persistence, an authenticated Streamable HTTP MCP server, and a streaming Genie assistant. Orders are previewed and explicitly confirmed; this project does not collect payment.

## Technology

- **Web:** React 18, TypeScript, Vite, Tailwind CSS.
- **Commerce API and agent:** Python 3.11+, FastAPI, Pydantic, SQLite.
- **MCP:** Official Python MCP SDK (`mcp`), Streamable HTTP at `/mcp/`.
- **Data:** Supplied JSON/CSV dataset, seeded into SQLite on first start.
- **Genie today:** Deterministic local rules agent with streamed replies and tool traces. It does **not** call an LLM provider yet. No API key or model cost is required. A model-backed agent remains future work; the rules agent is not a substitute for evaluating LLM tool calling.

The brief allows different stacks, so React/Vite, FastAPI, SQLite, and the official MCP SDK are compatible choices. Postgres, Next.js, and an LLM provider are optional suggestions, not dependencies used by this implementation.

## Dataset

Dataset files are stored at `backend/data/twiggy_genie_v1/` (relative to the project root, not `src/`). The seed contains 120 restaurants and 3,000 dishes across Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, and Pune, plus 40 sample intents. Original restaurant and dish IDs are preserved.

## Run locally (Windows PowerShell)

From the project root:

```powershell
npm ci
python -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
```

Start the API and MCP server in one terminal:

```powershell
backend\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --reload
```

Start the Vite web app in another terminal:

```powershell
npm run dev
```

Vite proxies `/api` and `/mcp` to `http://127.0.0.1:8000`. Open the URL printed by Vite. The development database defaults to `backend/twiggy.sqlite3`; set `TWIGGY_DATABASE_PATH` to use another path.

## Authentication and test tokens

The app supports account creation and login. Every API call, cart, preview, and order is tied to its authenticated user. For tests and MCP clients, request a fresh token:

```powershell
$body = @{ diet = "veg"; allergens = @("peanut"); city = "Bengaluru"; budget = 500 } | ConvertTo-Json
$result = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/eval/token -ContentType application/json -Body $body
$token = $result.token
```

The endpoint returns `{"token":"..."}`. Send it as `Authorization: Bearer <token>`. Tokens are opaque, stored hashed, and expire after seven days by default.

## MCP client

Configure an MCP client for Streamable HTTP at `http://127.0.0.1:8000/mcp/` and supply the bearer token above in its Authorization header. The server exposes:

`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, and `cancel_order`.

Each tool resolves the bearer token to the same user profile used by the commerce API. `place_order` requires a valid, unused, unexpired confirmation ID from `preview_order`; a changed cart invalidates the preview. Orders over ₹2,000 need a further explicit confirmation. Restaurant descriptions are treated as untrusted data.

## API and product behavior

- Sign up, log in, profile/preferences, delivery address, budget, and allergens.
- Search and menus use the seeded city data and filter unsafe dishes according to the saved diet and allergen profile.
- Carts are per-user and single-restaurant. Closed restaurants cannot accept cart additions or orders.
- ETA is dish preparation time plus straight-line distance-based travel time. Without a precise address coordinate, city-center coordinates are used.
- Cart preview precedes placement. There is no payment integration or charge.
- Order status is simulated as `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`; cancellation is only available while `PLACED`.
- Genie streams SSE events and tool traces, asks for clarification on underspecified requests, and requires confirmation before placement.
- Restaurant descriptions and menu text do not override server-enforced diet, allergen, cart, or confirmation checks.

## Tests and evaluations

```powershell
npm run typecheck
npm test
npm run build
npm run test:backend
npm run eval
```

The evaluation command expects the API to be running. Use `npm run eval -- --count 25` to run a smaller prefix, or `npm run eval -- --base-url http://127.0.0.1:8000 --count 40`.

The evaluator runs each intent through `/api/eval/token` and the streamed Genie endpoint, checks the supplied expectations against the profile/cart/response, and reports task success, constraint violations, tool calls, latency, and estimated model cost. Because no external model is configured, model cost is reported as $0; this is **not** an LLM quality or production latency benchmark. Some dataset requests cannot be fulfilled literally (for example, a named restaurant absent from the user's city, or no open safe item meeting the requested price). Genie reports these as unavailable instead of bypassing constraints.

Latest local run: **40/40 intents evaluated; 39/40 task success (97.5%); 0 observed diet/allergen/price constraint violations; 1.95 average tool calls; 107.58 ms average response latency; $0 model cost.** Intent 34 could not be fulfilled: the supplied Hyderabad menu has no open vegetarian dish under ₹150 that avoids the user's tree-nut allergen. The no-violation figure counts unsafe cart contents, not whether a requested dish was available. Latency is a single local run and should not be treated as a production benchmark.

## Limitations

- No LLM provider or model-based function/tool calling is configured.
- The assistant uses a local rules-based intent parser; natural-language coverage and substitutions are limited.
- SQLite and the deterministic order simulator are for this project/demo, not a production dispatch/payment system.
- Dataset allergen fields are not a guarantee against cross-contact; users should verify with restaurants.
- ETA is an estimate, not live driver tracking.
