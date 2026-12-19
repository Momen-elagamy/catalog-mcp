# Catalog MCP

A shop catalogue that AI assistants can actually read.

Most small shops in Egypt sell through Facebook posts and WhatsApp, where the products, prices and stock only exist as screenshots and messages. When a customer asks an AI assistant "who has sunscreen SPF 50 in Mansoura?", that shop cannot appear in the answer, because there is nothing machine-readable to read.

Catalog MCP takes the catalogue a shop already keeps, publishes it as a live JSON page, exposes the same catalogue as an MCP server, and gives the owner a dashboard of what buyers actually asked.

```
 shop owner                catalog-mcp                     AI client
 ──────────                ───────────                     ─────────
 paste / upload  ─────►  Postgres  ──►  /shops/{slug}/catalog.json  ◄── reads
 edit price+stock        Redis snapshot  /mcp (MCP server)          ◄── tool calls
                                  │
                                  ▼
                          dashboard (WebSocket)
                     top questions · asked but not stocked · ran out
```

## What it does

- **Catalogue ingestion.** Paste text copied from WhatsApp or upload a CSV/XLSX. The parser accepts `|`, tab, comma or semicolon separators, an optional header row, Arabic or English column names, and Arabic-Indic digits (`٤٢٠`).
- **Live catalogue endpoint.** `GET /shops/{slug}/catalog.json` is public, cached in Redis, and rebuilt by a Celery task the moment a price or stock value changes.
- **MCP server.** `POST /mcp` speaks the Model Context Protocol over streamable HTTP, with three tools: `search_products`, `get_stock`, `get_policy`.
- **Owner dashboard.** Every tool call and every demo question is recorded and streamed to the dashboard over a WebSocket: what people asked, what they asked for that the shop does not stock, and what is out of stock.

## Demo

The running demo is seeded with a sample skincare catalogue for a fictional shop in Mansoura ("Demo shop"). The catalogue is sample data, not a real shop's.

- UI: sign in with `demo@catalog.dev` / `demo1234`
- Catalogue: `/shops/demo-shop/catalog.json`
- MCP endpoint: `/mcp`

## Quickstart

Docker Compose brings up Postgres, Redis and the app (the image builds the React UI and serves it from FastAPI):

```bash
docker compose up --build
```

Then open http://localhost:8000 and sign in with `demo@catalog.dev` / `demo1234`.

## Local development

Backend:

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp ../.env.example .env            # set DATABASE_URL and REDIS_URL
alembic upgrade head
python -m app.seed
uvicorn app.main:app --reload      # http://localhost:8000
```

Frontend (dev server with a proxy to the API):

```bash
cd frontend
npm install
npm run dev                        # http://localhost:5173
```

## The MCP server

Three tools, all scoped by shop slug, so one deployment can serve many shops:

| Tool | Arguments | Returns |
| --- | --- | --- |
| `search_products` | `shop_slug`, `query`, `limit=5` | `{shop, query, count, products: [{name, price, currency, in_stock, stock, description, category}]}` |
| `get_stock` | `shop_slug`, `product_name` | `{found, shop, product: {name, price, currency, in_stock, stock, ...}}` |
| `get_policy` | `shop_slug` | `{shop, city, currency, contact, policy, product_count, in_stock_count}` |

Each call writes a `Question` row, which is what the dashboard reads. A search that finds nothing is recorded as demand, not as an error.

Point an MCP client at the endpoint:

```json
{
  "mcpServers": {
    "demo-shop": {
      "type": "http",
      "url": "https://your-app.example.com/mcp"
    }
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
| `POST` | `/mcp` | – | MCP streamable HTTP endpoint |

## Data model

- `users` — one owner, email + password hash (PBKDF2), JWT access tokens.
- `shops` — slug, name, city, currency, delivery policy, contact, owner.
- `products` — name, description, category, price, stock, sku, active. Unique per shop by name, so re-uploading a sheet updates prices and stock instead of duplicating rows.
- `questions` — the question as the buyer wrote it, the outcome (`answered`, `no_match`, `out_of_stock`), the source (`mcp` or `demo_chat`), and the matched product.

## Tests

```bash
cd backend && python -m pytest -q
```

Covers the ingestion parser (including Arabic headers and digits), stock updates reaching the public catalogue, the demo question endpoint, the dashboard aggregation, the WebSocket feed, and all three MCP tools. CI runs the backend suite plus a TypeScript typecheck and production build of the UI on every push.

## Deployment

Any host that runs a container works. The image expects:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres connection string |
| `REDIS_URL` | Redis for the catalogue cache and the Celery broker |
| `JWT_SECRET` | signing key for access tokens |
| `DEMO_EMAIL`, `DEMO_PASSWORD` | the seeded owner login |

`entrypoint.sh` applies migrations, seeds the demo shop if it is missing, starts a Celery worker, and serves the API. For a single-container free-tier demo it also starts a local Redis; set `REDIS_URL` to a managed instance and that step is skipped. The dashboard's WebSocket fan-out is in-process, so running more than one API instance needs a Redis pub/sub hop — see the roadmap.

## Two hosting modes

The same codebase runs two ways, chosen by configuration, never by a fork:

| | `realtime` mode | `serverless` mode |
| --- | --- | --- |
| Where | Docker (any container host) | Vercel free tier |
| Dashboard | WebSocket, questions appear instantly | polls `/api/shops/{slug}/dashboard` every 2 s |
| Catalogue refresh | Celery worker rebuilds the Redis snapshot | rebuilt inline in the request |
| Cache | Redis | Postgres only |
| Env | defaults | `REALTIME=false`, `INLINE_TASKS=true`, `REDIS_URL=none` |

The hosted demo link runs the serverless mode, because the free tier cannot hold
a socket or a worker. The real-time path is the one the tests exercise and the
one the Docker image serves: `docker compose up` gives you the WebSocket and the
Celery worker.

## Limitations

- Single owner per shop, no teams, no billing. Auth is one JWT flow, deliberately.
- The dashboard WebSocket hub is per process.
- Matching is token overlap with a stopword list, not embeddings. It is predictable and easy to explain, and it fails closed (an unknown product returns nothing rather than a guess).
- The demo shop's catalogue is sample data.

## Roadmap

- Redis pub/sub for the dashboard hub so the API can scale horizontally.
- Catalogue image ingestion (a photo of a price list).
- Embedding-based matching with the current matcher as a fallback.
- Shopify / WooCommerce import alongside CSV.

## License

MIT
