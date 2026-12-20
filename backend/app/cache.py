"""Redis-backed catalogue snapshots.

The public JSON endpoint always answers: it reads the snapshot Redis holds, and
rebuilds it from Postgres on a miss. Celery keeps the snapshot warm so a normal
request never touches the database.
"""

import json
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Product, Shop

settings = get_settings()
_client = None


def redis_enabled() -> bool:
    url = (settings.redis_url or "").strip().lower()
    return bool(url) and url not in {"none", "off", "disabled"}


def get_redis():
    global _client
    if not redis_enabled():
        raise RuntimeError("redis disabled")
    if _client is None:
        if settings.redis_url.startswith("fake://"):
            import fakeredis

            _client = fakeredis.FakeRedis(decode_responses=True)
        else:
            import redis as redis_lib

            _client = redis_lib.from_url(settings.redis_url, decode_responses=True)
    return _client


def catalog_key(slug: str) -> str:
    return f"catalog:{slug}"


def build_catalog(db: Session, shop: Shop) -> dict:
    products = db.scalars(
        select(Product).where(Product.shop_id == shop.id, Product.active.is_(True)).order_by(Product.name_ar)
    ).all()
    from app.discounts import active_discount, sale_price

    window = active_discount(db, shop.id)
    items = [
        {
            "id": p.id,
            "name": p.name_ar,
            "name_ar": p.name_ar,
            "name_en": p.name_en,
            "description": p.description_ar,
            "description_ar": p.description_ar,
            "description_en": p.description_en,
            "category": p.category_ar,
            "category_ar": p.category_ar,
            "category_en": p.category_en,
            "price": float(sale_price(p.price, window.percent)) if window else float(p.price),
            "price_was": float(p.price) if window else None,
            "currency": shop.currency,
            "in_stock": p.stock > 0,
            "stock": p.stock,
            "sku": p.sku,
        }
        for p in products
    ]
    return {
        "shop": {
            "slug": shop.slug,
            "name": shop.name_ar,
            "name_ar": shop.name_ar,
            "name_en": shop.name_en,
            "city": shop.city_ar,
            "city_ar": shop.city_ar,
            "city_en": shop.city_en,
            "currency": shop.currency,
            "contact": shop.contact,
            "contact_en": shop.contact_en,
            "policy": shop.policy,
            "policy_en": shop.policy_en,
        },
        "discount": (
            {
                "percent": window.percent,
                "label_ar": window.label_ar,
                "label_en": window.label_en,
                "ends_at": window.ends_at.isoformat(),
            }
            if window
            else None
        ),
        "product_count": len(items),
        "in_stock_count": sum(1 for i in items if i["in_stock"]),
        "products": items,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "format": "catalog-mcp/v1",
    }


def write_catalog(db: Session, shop: Shop) -> dict:
    payload = build_catalog(db, shop)
    try:
        get_redis().set(catalog_key(shop.slug), json.dumps(payload))
    except Exception:  # Redis is a cache: a write failure must not fail the request
        pass
    return payload


def read_catalog(slug: str) -> dict | None:
    try:
        raw = get_redis().get(catalog_key(slug))
    except Exception:
        return None
    if not raw:
        return None
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        return None


def invalidate(slug: str) -> None:
    try:
        get_redis().delete(catalog_key(slug))
    except Exception:
        pass
