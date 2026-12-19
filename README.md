# Catalog MCP

A shop catalogue that AI assistants can actually read.

Small shops in Egypt sell through Facebook posts and WhatsApp, where products, prices and stock exist only as screenshots and messages. When a customer asks an assistant "who has sunscreen SPF 50 in Mansoura?", that shop cannot appear in the answer, because there is nothing machine-readable to read.

Catalog MCP takes the catalogue a shop already keeps, publishes it as a live JSON page, exposes the same catalogue as an MCP server, and gives the owner a dashboard of what buyers actually asked.

```
 shop owner                catalog-mcp                          AI client
 ──────────                ───────────                          ─────────
 paste / upload  ─────►  Postgres  ──►  /shops/{slug}/catalog.json  ◄── reads
 edit price+stock        Redis snapshot  /mcp (MCP server)          ◄── tool calls
                                  │
                                  ▼
                          dashboard (WebSocket)
                     top questions · asked but not stocked · ran out
```

| | |
| --- | --- |
| ![Catalogue](docs/catalogue.png) | ![What the AI reads](docs/what-the-ai-reads.png) |
| Paste or upload a list, edit price and stock in place | The public page an AI client reads, plus the sentence a buyer gets |
| ![Dashboard](docs/dashboard.png) | |
| Questions arrive live: top questions, asked-but-not-stocked, ran out | |

Screenshots are from the running app at phone width. The shop is a seeded demo shop; its catalogue is sample data.

**Live demo:** <https://catalog-mcp-xi.vercel.app> - sign in with `demo@catalog.dev` / `demo1234`. It runs in serverless mode, so the dashboard polls instead of holding a socket (see [Two hosting modes](#two-hosting-modes)).

## Run it locally

You need Python 3.10 or newer (CI runs 3.12) and Node 18 or newer (CI runs 22). Docker is optional.

With Docker, from a clean checkout:

```bash
docker compose up --build      # Postgres, Redis and the app
```

Then open <http://localhost:8000> and sign in with `demo@catalog.dev` / `demo1234`.

Without Docker the app runs on SQLite with no Redis and no worker, which is the fastest way to click through it: see [Local development](#local-development).

## What it does

- **Catalogue ingestion.** Paste text copied from WhatsApp or upload a CSV/XLSX. The parser accepts `|`, tab, comma or semicolon separators, an optional header row, Arabic or English column names, and Arabic-Indic digits (`٤٢٠`).
- **Live catalogue endpoint.** `GET /shops/{slug}/catalog.json` is public, cached in Redis, and rebuilt by a Celery task the moment a price or stock value changes.
- **MCP server.** `POST /mcp` speaks the Model Context Protocol over streamable HTTP with three tools: `search_products`, `get_stock`, `get_policy`.
- **Owner dashboard.** Every tool call and every demo question is recorded and streamed to the dashboard over a WebSocket: what people asked, what they asked for that the shop does not stock, and what ran out.

## The MCP server

Three tools, all scoped by shop slug, so one deployment can serve many shops.

| Tool | Arguments | Returns |
| --- | --- | --- |
| `search_products` | `shop_slug`, `query`, `limit=5` | `{shop, query, count, products: [{name, price, currency, in_stock, stock, description, category}]}` |
| `get_stock` | `shop_slug`, `product_name` | `{found, shop, product: {name, price, currency, in_stock, stock, ...}}` |
| `get_policy` | `shop_slug` | `{shop, city, currency, contact, policy, product_count, in_stock_count}` |

A real call and its answer, from the seeded demo shop:

```jsonc
// tools/call  get_stock { "shop_slug": "demo-shop", "product_name": "Lip balm" }
{
  "found": true,
  "shop": "Demo shop",
  "product": { "name": "Lip balm", "price": 90.0, "currency": "EGP", "in_stock": false, "stock": 0 }
}
```

A search that finds nothing is recorded as demand, not as an error, which is what fills "asked, but not in your catalogue" on the dashboard.

Point an MCP client at the endpoint:

```json
{
  "mcpServers": {
    "demo-shop": { "type": "http", "url": "https://your-app.example.com/mcp" }
  }
}
```

## API

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/auth/token` | – | email + password → JWT |
| `GET` | `/api/shops/{slug}` | JWT | shop settings |
| `PATCH` | `/api/shops/{slug}` | JWT | name, city, currency, policy, contact |
| `GET` | `/api/shops/{slug}/products` | JWT | products |
| `POST` | `/api/shops/{slug}/products` | JWT | add one product |
| `PATCH` | `/api/shops/{slug}/products/{id}` | JWT | change price, stock, name, … |
| `DELETE` | `/api/shops/{slug}/products/{id}` | JWT | remove a product |
| `POST` | `/api/shops/{slug}/products/import` | JWT | upload CSV/XLSX |
| `POST` | `/api/shops/{slug}/products/import-text` | JWT | paste rows |
| `POST` | `/api/shops/{slug}/publish` | JWT | rebuild the public snapshot |
| `GET` | `/api/shops/{slug}/dashboard` | JWT | questions, gaps, out of stock |
| `GET` | `/shops/{slug}/catalog.json` | – | the public catalogue |
| `POST` | `/shops/{slug}/ask` | – | demo chat: one question, one sentence |
| `WS` | `/ws/dashboard/{slug}?token=…` | JWT | live question feed |
| `GET` | `/api/config` | – | which hosting mode this instance runs |
| `POST` | `/mcp` | – | MCP streamable HTTP endpoint |

## Data model

- `users` — one owner, email + password hash (PBKDF2), JWT access tokens.
- `shops` — slug, name, city, currency, delivery policy, contact, owner.
- `products` — name, description, category, price, stock, sku, active. Unique per shop by name, so re-uploading a sheet updates prices and stock instead of duplicating rows.
- `questions` — the question as the buyer wrote it, the outcome (`answered`, `no_match`, `out_of_stock`), the source (`mcp` or `demo_chat`), and the matched product.

## Demo script

What to click to see the whole loop, in about a minute:

1. Sign in with `demo@catalog.dev` / `demo1234`.
2. **Catalogue** — change a price in the table and tab out. It saves immediately.
3. Paste two products you know the shop does not stock, e.g. `Retinol night cream | 250 | 5`.
4. Press **Publish product page**. The machine page opens with the new catalogue.
5. On **Product page**, ask `Do you have sunscreen SPF 50?` — the answer comes from the catalogue, not from a model.
6. Open **Owner**. The dot is green and the question you just asked is already there. Keep that tab open, ask another question on the previous tab, and watch it arrive without a refresh.
7. Ask something the shop does not sell, e.g. `Do you have salicylic acid cleanser?` — it appears under "asked, but not in your catalogue".

## Two hosting modes

The same codebase runs two ways, chosen by configuration, never by a fork:

| | `realtime` mode (default) | `serverless` mode |
| --- | --- | --- |
| Where | Docker on any container host | Vercel free tier |
| Dashboard | WebSocket, questions appear instantly | polls `/api/shops/{slug}/dashboard` every 2 s |
| Catalogue refresh | Celery worker rebuilds the Redis snapshot | rebuilt inline in the request |
| Cache | Redis | Postgres only |
| Env | defaults | `REALTIME=false`, `INLINE_TASKS=true`, `REDIS_URL=none` |

The live demo at <https://catalog-mcp-xi.vercel.app> is the serverless mode: a free Vercel project with a Postgres database (Neon) and no worker, so the dashboard polls and the UI says "refreshing every 2 seconds" rather than pretending to stream. `docker compose up` is the real-time path and is what the tests exercise; the two modes are the same code with different configuration, never a fork.

### Deploying the hosted mode

`vercel.json` describes the deployment as two services in one project: a Vite front end and the FastAPI app, routed by rewrites. `vercel deploy --prod` from a clean clone is the whole deploy, once the project's environment has `DATABASE_URL`, `JWT_SECRET`, `REALTIME=false`, `INLINE_TASKS=true` and `REDIS_URL=none`. `.vercelignore` keeps the `Dockerfile` out of the upload: Vercel builds a container when it finds one, and a container is not what this project wants on that host.

## Local development

A laptop run needs no Postgres, no Redis and no Celery worker. Backend, from a clean checkout:

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt

cat > .env <<'EOF'
DATABASE_URL=sqlite:///./catalog.db
REDIS_URL=none
INLINE_TASKS=true
JWT_SECRET=local-dev-secret
DEMO_EMAIL=demo@catalog.dev
DEMO_PASSWORD=demo1234
EOF

alembic upgrade head
uvicorn app.main:app --reload      # API on http://localhost:8000
```

Frontend, in a second terminal. The Vite dev server proxies `/api`, `/shops`, `/mcp` and `/ws` to port 8000:

```bash
cd frontend
npm install
npm run dev                        # UI on http://localhost:5173
```

Open <http://localhost:5173> and sign in with `demo@catalog.dev` / `demo1234`. The first start creates `backend/catalog.db` and seeds the demo shop, so `python -m app.seed` is only needed if you set `AUTO_SEED=false` or want to re-seed by hand.

Two things worth knowing before you hit them:

- `REDIS_URL=none` with `INLINE_TASKS=true` rebuilds the catalogue snapshot inside the request, in milliseconds. If you point `REDIS_URL` at a Redis that is not running instead, every price edit, import and publish stalls for about 20 seconds while Celery retries the broker, then falls back to the same inline rebuild. The app stays correct; it just feels broken.
- The API serves the built UI at `/` only when `backend/static` exists, which the Docker image creates from the Vite build. Running `npm run build` locally writes to `frontend/dist`, so use the dev server on port 5173 rather than expecting the UI on 8000.

To run against Postgres and Redis instead, copy `.env.example` (in the repository root) to `backend/.env` and replace both placeholders: `DATABASE_URL` ships as `postgresql+psycopg2://user:password@host:5432/catalog`, whose host does not resolve, and `REDIS_URL` assumes a Redis on localhost. Then run `alembic upgrade head` again.

## Tests

```bash
cd backend && python -m pytest -q   # 24 passed
```

They cover the ingestion parser (Arabic headers, Arabic-Indic digits, currency suffixes), stock changes reaching the public catalogue, the duplicate-name guard, paste-import upserts, the demo question endpoint, dashboard aggregation, the WebSocket feed, and all three MCP tools including the not-found and out-of-stock paths. CI runs this suite plus a TypeScript typecheck and a production build of the UI on every push.

## Deployment

Any host that runs a container works. The image expects:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres connection string |
| `REDIS_URL` | Redis for the catalogue cache and the Celery broker (`none` disables both) |
| `JWT_SECRET` | signing key for access tokens |
| `DEMO_EMAIL`, `DEMO_PASSWORD` | the seeded owner login |
| `REALTIME`, `INLINE_TASKS` | hosting mode, see above |

`entrypoint.sh` applies migrations, seeds the demo shop if it is missing, starts a Celery worker, and serves the API. For a single-container demo it also starts a local Redis; point `REDIS_URL` at a managed instance and that step is skipped. The dashboard's WebSocket fan-out is in-process, so running more than one API instance needs a Redis pub/sub hop - see the roadmap.

## What this proves

For a reviewer reading the code rather than the page:

- **A real protocol implementation.** `app/mcp_server.py` registers tools with the official MCP SDK and mounts a streamable-HTTP transport inside FastAPI, with a session manager wired into the app lifespan.
- **Cache invalidation that is not hand-waved.** Writes enqueue a Celery task; the read path is correct even if the worker is down, because a cache miss rebuilds from Postgres.
- **Matching that fails closed.** `app/matching.py` scores token overlap with a stopword list and requires half the query terms, so "retinol night cream" returns nothing instead of matching on "cream" and inventing a product.
- **Ingestion written for the data shops actually have.** Arabic headers, Arabic-Indic digits, WhatsApp pipe-separated text, and upsert-by-name so re-uploading a sheet updates stock rather than duplicating the catalogue.
- **Tests for the failure paths**, not just the happy one: unknown shop, unknown product, out-of-stock item, wrong password, duplicate name.
- **A deliberate deployment split.** The real-time design stays the default; a documented serverless mode exists for hosts that cannot run a worker or hold a socket.

## Limitations

- Single owner per shop, no teams, no billing. Auth is one JWT flow, deliberately.
- The dashboard's WebSocket hub is per process.
- Matching is token overlap, not embeddings. It is predictable and easy to explain.
- The demo shop's catalogue is sample data.

## Roadmap

- Redis pub/sub for the dashboard hub so the API can scale horizontally.
- Catalogue ingestion from a photo of a price list.
- Embedding-based matching with the current matcher as a fallback.
- Shopify / WooCommerce import alongside CSV.

## License

MIT
