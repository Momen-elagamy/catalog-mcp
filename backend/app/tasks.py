import logging

from sqlalchemy import select

from app.cache import write_catalog
from app.db import SessionLocal
from app.models import Shop
from app.worker import celery_app

logger = logging.getLogger(__name__)


@celery_app.task(name="catalog.rebuild")
def rebuild_catalog(shop_slug: str) -> dict:
    """Rebuild the Redis snapshot for one shop from Postgres."""
    db = SessionLocal()
    try:
        shop = db.scalar(select(Shop).where(Shop.slug == shop_slug))
        if shop is None:
            return {"status": "missing", "slug": shop_slug}
        payload = write_catalog(db, shop)
        return {"status": "ok", "slug": shop_slug, "products": payload["product_count"]}
    finally:
        db.close()


def schedule_rebuild(shop_slug: str) -> None:
    """Queue a rebuild, or run it inline when there is no worker (serverless)."""
    from app.config import get_settings

    if get_settings().inline_tasks:
        rebuild_catalog(shop_slug)
        return
    try:
        rebuild_catalog.delay(shop_slug)
    except Exception as exc:  # broker down: keep the catalogue correct anyway
        logger.warning("celery unavailable (%s), rebuilding catalogue inline", exc)
        try:
            rebuild_catalog(shop_slug)
        except Exception:
            logger.exception("inline catalogue rebuild failed for %s", shop_slug)
