from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles

from app.config import get_settings
from app.db import Base, engine
from mcp.server.transport_security import TransportSecuritySettings

from app.mcp_server import mcp_server
from app.routers import (
    account,
    admin,
    alerts,
    auth,
    catalog,
    coupons,
    dashboard,
    discounts,
    export,
    live,
    orders,
    payments,
    plans,
    products,
    reports,
    reviews,
    shops,
    whatsapp,
)

settings = get_settings()

# Where the app answers. A wildcard in CORS_ORIGINS is expanded to these rather
# than honoured: "any origin" with credentials is what a stolen token needs.
APP_ORIGINS = (
    "https://catalog-mcp-xi.vercel.app",
    "https://dokkan-landing-preview.pages.dev",
)
LOCAL_ORIGINS = (
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:8000",
    "http://127.0.0.1:8000",
)


def allowed_origins() -> list[str]:
    configured = [o.strip() for o in (settings.cors_origins or "").split(",") if o.strip()]
    if not configured or "*" in configured:
        configured = list(APP_ORIGINS)
    return sorted(set(configured + list(LOCAL_ORIGINS)))


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Alembic owns the schema in deployments; create_all keeps a fresh clone and a
    # serverless deploy (where there is no entrypoint to run migrations) runnable.
    Base.metadata.create_all(bind=engine)
    # Columns added after a database was created: idempotent, and the only
    # migration a serverless deploy can run for itself.
    from app import schema as schema_module

    schema_module.ensure_columns()
    schema_module.backfill()
    if settings.auto_seed:
        from app.seed import seed

        seed()
    if settings.admin_email:
        from sqlalchemy import select as _select

        from app.db import SessionLocal as _SessionLocal
        from app.models import User as _User

        with _SessionLocal() as session:
            promoted = session.scalar(_select(_User).where(_User.email == settings.admin_email.strip().lower()))
            if promoted is not None and promoted.is_verified and promoted.role != "admin":
                promoted.role = "admin"
                session.commit()
    async with mcp_server.session_manager.run():
        yield


app = FastAPI(
    title="Catalog MCP",
    version="1.0.0",
    description="Turns a shop's catalogue into a live endpoint and an MCP server.",
    lifespan=lifespan,
    # The API map is a gift to anyone probing the site; a deployment can ask for
    # it back with API_DOCS=true while it is being built.
    docs_url="/docs" if settings.api_docs else None,
    redoc_url="/redoc" if settings.api_docs else None,
    openapi_url="/openapi.json" if settings.api_docs else None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Every page is ours alone: no framing, no sniffing a type out of the bytes, and
# nothing but our own script and stylesheet runs. The inline theme script in
# index.html is why script-src allows 'unsafe-inline'.
CSP = (
    "default-src 'self'; "
    "img-src 'self' data: blob: https:; "
    "font-src 'self' data:; "
    "style-src 'self' 'unsafe-inline'; "
    "script-src 'self' 'unsafe-inline'; "
    "connect-src 'self'; "
    "media-src 'self'; "
    "object-src 'none'; "
    "base-uri 'self'; "
    "form-action 'self'; "
    "frame-ancestors 'none'"
)

SECURITY_HEADERS = {
    "Content-Security-Policy": CSP,
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
}


@app.middleware("http")
async def security_headers(request, call_next):
    response = await call_next(request)
    for name, value in SECURITY_HEADERS.items():
        response.headers.setdefault(name, value)
    return response

app.include_router(auth.router, prefix="/api")
app.include_router(account.router, prefix="/api")
app.include_router(discounts.router, prefix="/api")
app.include_router(shops.router, prefix="/api")
app.include_router(products.router, prefix="/api")
app.include_router(dashboard.router, prefix="/api")
app.include_router(catalog.router)
app.include_router(orders.router, prefix="/api")
app.include_router(admin.router, prefix="/api")
app.include_router(plans.router, prefix="/api")
app.include_router(whatsapp.router)
app.include_router(whatsapp.demo_router)
app.include_router(payments.router)
app.include_router(live.router)
app.include_router(coupons.router, prefix="/api")
app.include_router(reviews.router, prefix="/api")
app.include_router(reports.router, prefix="/api")
app.include_router(alerts.router, prefix="/api")
app.include_router(export.router, prefix="/api")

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
# The MCP transport refuses unknown Host headers by default, which rejects every
# deployment hostname. This endpoint is public and read-only, so the rebinding
# guard is off here instead of listing every domain the app runs on.
app.mount(
    "/mcp",
    mcp_server.streamable_http_app(
        streamable_http_path="/",
        transport_security=TransportSecuritySettings(enable_dns_rebinding_protection=False),
    ),
)

# The built app is copied in at deploy time (backend/static), so it is not in a
# fresh checkout and never in CI. The page routes below are registered either
# way: an old shop address still redirects without a build, and a page request
# without one answers 404 instead of vanishing into a connection error.
STATIC_DIR = Path(__file__).resolve().parent.parent / "static"
if (STATIC_DIR / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=str(STATIC_DIR / "assets")), name="assets")


@app.get("/{path:path}", include_in_schema=False)
def spa(path: str) -> Response:
    """Everything that is not the API is the app: deep links like /shops/nadara work."""
    if path.startswith(("api/", "mcp")):
        raise HTTPException(status_code=404, detail="Not found")
    # A shop that changed its address keeps answering on the old one.
    if path == "shops" or path.startswith("shops/"):
        from sqlalchemy import select as _select

        from app.db import SessionLocal as _SessionLocal
        from app.models import Shop as _Shop, ShopSlug as _ShopSlug

        head, _, rest = path[len("shops/") :].partition("/") if path.startswith("shops/") else ("", "", "")
        if head:
            try:
                with _SessionLocal() as db:
                    old = db.scalar(_select(_ShopSlug).where(_ShopSlug.slug == head))
                    current = db.get(_Shop, old.shop_id) if old is not None else None
                    target = current.slug if current is not None else None
            except Exception:  # a redirect must never break the page
                target = None
            if target:
                return RedirectResponse(
                    f"/shops/{target}" + (f"/{rest}" if rest else ""), status_code=307
                )
    if not STATIC_DIR.is_dir():
        raise HTTPException(status_code=404, detail="Not found")
    candidate = STATIC_DIR / path
    if path and candidate.is_file():
        return FileResponse(candidate)
    index = STATIC_DIR / "index.html"
    if not index.is_file():
        raise HTTPException(status_code=404, detail="Not found")
    return FileResponse(index)

