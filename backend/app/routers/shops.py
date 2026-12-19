from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.cache import build_catalog
from app.db import get_db
from app.deps import get_current_user, get_owned_shop
from app.models import Product, Shop, User
from app.schemas import ShopOut, ShopPatch
from app.tasks import schedule_rebuild

router = APIRouter(prefix="/shops", tags=["shops"])


@router.get("", response_model=list[ShopOut])
def my_shops(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[Shop]:
    return list(db.scalars(select(Shop).where(Shop.owner_id == user.id)).all())


@router.get("/{slug}", response_model=ShopOut)
def get_shop(slug: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Shop:
    return get_owned_shop(slug, db, user)


@router.patch("/{slug}", response_model=ShopOut)
def update_shop(
    slug: str,
    payload: ShopPatch,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Shop:
    shop = get_owned_shop(slug, db, user)
    for field, value in payload.model_dump(exclude_unset=True).items():
        if value is not None:
            setattr(shop, {"name": "name_ar", "city": "city_ar"}.get(field, field), value)
    db.commit()
    db.refresh(shop)
    schedule_rebuild(shop.slug)
    return shop


@router.post("/{slug}/publish")
def publish(slug: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict:
    """Rebuild the public catalogue snapshot and return its counts."""
    shop = get_owned_shop(slug, db, user)
    schedule_rebuild(shop.slug)
    payload = build_catalog(db, shop)
    return {
        "status": "published",
        "catalog_url": f"/shops/{shop.slug}/catalog.json",
        "product_count": payload["product_count"],
        "in_stock_count": payload["in_stock_count"],
    }
