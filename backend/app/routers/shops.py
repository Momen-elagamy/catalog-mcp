from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.cache import build_catalog
from app.db import get_db
from app.deps import get_current_user, get_owned_shop
from app.models import Product, ShippingZone, Shop, User
from app.schemas import ShopOut, ShopPatch, ZoneIn, ZoneOut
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


@router.get("/{slug}/zones", response_model=list[ZoneOut])
def list_zones(slug: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[ShippingZone]:
    shop = get_owned_shop(slug, db, user)
    return list(db.scalars(select(ShippingZone).where(ShippingZone.shop_id == shop.id).order_by(ShippingZone.id)).all())


@router.post("/{slug}/zones", response_model=ZoneOut, status_code=201)
def add_zone(
    slug: str, payload: ZoneIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> ShippingZone:
    shop = get_owned_shop(slug, db, user)
    zone = ShippingZone(
        shop_id=shop.id,
        name_ar=payload.name_ar.strip(),
        name_en=payload.name_en.strip(),
        fee=payload.fee,
        days_min=max(0, payload.days_min),
        days_max=max(payload.days_min, payload.days_max),
    )
    db.add(zone)
    db.commit()
    db.refresh(zone)
    schedule_rebuild(shop.slug)
    return zone


@router.delete("/{slug}/zones/{zone_id}", status_code=204)
def delete_zone(
    slug: str, zone_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> None:
    shop = get_owned_shop(slug, db, user)
    zone = db.get(ShippingZone, zone_id)
    if zone is None or zone.shop_id != shop.id:
        raise HTTPException(status_code=404, detail="No such area")
    db.delete(zone)
    db.commit()
    schedule_rebuild(shop.slug)
