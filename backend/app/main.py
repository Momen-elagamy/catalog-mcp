from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from mcp.server.transport_security import TransportSecuritySettings

from app.config import get_settings
from app.db import Base, engine
from app.mcp_server import mcp_server
from app.routers import auth, catalog, dashboard, live, products, shops

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Alembic owns the schema in deployments; create_all keeps a fresh clone and a
    # serverless deploy (where there is no entrypoint to run migrations) runnable.
    Base.metadata.create_all(bind=engine)
    if settings.auto_seed:
        from app.seed import seed

        seed()
    async with mcp_server.session_manager.run():
        yield


app = FastAPI(
    title="Catalog MCP",
    version="1.0.0",
    description="Turns a shop's catalogue into a live endpoint and an MCP server.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api")
app.include_router(shops.router, prefix="/api")
app.include_router(products.router, prefix="/api")
app.include_router(dashboard.router, prefix="/api")
app.include_router(catalog.router)
app.include_router(live.router)

@app.get("/api/health")
def health() -> dict:
    return {"status": "ok", "service": "catalog-mcp"}


@app.get("/api/config")
def public_config() -> dict:
    """Tells the UI how this deployment behaves. Same code, two hosting modes."""
    return {
        "realtime": settings.realtime,
        "mode": "realtime" if settings.realtime else "serverless",
        "transport": "websocket" if settings.realtime else "polling",
    }


# The MCP endpoint: any AI client that speaks streamable HTTP points here.
# The transport's DNS-rebinding check compares the Host header against a list of
# local names, which a hosting proxy rewrites before the request reaches the app,
# so the check is turned off here and the endpoint is left open like the catalogue.
app.mount(
    "/mcp",
    mcp_server.streamable_http_app(
        streamable_http_path="/",
        transport_security=TransportSecuritySettings(enable_dns_rebinding_protection=False),
    ),
)

STATIC_DIR = Path(__file__).resolve().parent.parent / "static"
if STATIC_DIR.is_dir():
    app.mount("/", StaticFiles(directory=str(STATIC_DIR), html=True), name="ui")

