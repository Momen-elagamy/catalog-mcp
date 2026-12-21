import re

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.cache import build_catalog
from app.db import get_db
from app.deps import get_current_user, get_owned_shop
from app.models import Product, ShippingZone, Shop, ShopBranding, ShopSlug, User
from app.schemas import ShopOut, ShopPatch, ZoneIn, ZoneOut
from app.tasks import schedule_rebuild

router = APIRouter(prefix="/shops", tags=["shops"])

# The store's own face is stored beside the shop, not in it.
BRANDING_FIELDS = ("badge", "tagline", "tagline_en")

SLUG_RE = re.compile(r"^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$")
# Addresses the app itself answers on, so a shop may not take them.
RESERVED_SLUGS = {
    "api", "mcp", "app", "admin", "dashboard", "login", "signup", "auth", "shops",
    "shop", "static", "assets", "style", "health", "docs", "sitemap", "robots",
}

MAX_LOGO_BYTES = 2 * 1024 * 1024
LOGO_TYPES = {"image/jpeg", "image/png", "image/webp"}


def _branding(db: Session, shop: Shop) -> ShopBranding:
    if shop.branding is None:
        shop.branding = ShopBranding(shop_id=shop.id)
        db.add(shop.branding)
    return shop.branding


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
    data = payload.model_dump(exclude_unset=True)

    if "hero_product_id" in data:
        hero_id = data.pop("hero_product_id")
        branding = _branding(db, shop)
        if hero_id in (None, 0, ""):
            branding.hero_product_id = None
        else:
            product = db.get(Product, int(hero_id))
            if product is None or product.shop_id != shop.id:
                raise HTTPException(status_code=422, detail="hero_product_missing")
            branding.hero_product_id = product.id

    # The store's own face.
    if any(field in data for field in BRANDING_FIELDS):
        branding = _branding(db, shop)
        if "badge" in data and data["badge"] is not None:
            branding.badge = (data.pop("badge") or "").strip()[:8]
        if "tagline" in data and data["tagline"] is not None:
            branding.tagline_ar = (data.pop("tagline") or "").strip()[:200]
        if "tagline_en" in data and data["tagline_en"] is not None:
            branding.tagline_en = (data.pop("tagline_en") or "").strip()[:200]
        for field in BRANDING_FIELDS:
            data.pop(field, None)

    # A new address, with the old one kept as a redirect.
    new_slug = (data.pop("new_slug", None) or "").strip().lower()
    if new_slug and new_slug != shop.slug:
        if not SLUG_RE.match(new_slug):
            raise HTTPException(status_code=422, detail="slug_invalid")
        if new_slug in RESERVED_SLUGS:
            raise HTTPException(status_code=422, detail="slug_reserved")
        taken = db.scalar(select(Shop.id).where(Shop.slug == new_slug))
        if taken is not None:
            raise HTTPException(status_code=409, detail="slug_taken")
        history = db.scalar(select(ShopSlug).where(ShopSlug.slug == new_slug))
        if history is not None and history.shop_id != shop.id:
            raise HTTPException(status_code=409, detail="slug_taken")
        if history is not None:
            db.delete(history)
        db.add(ShopSlug(slug=shop.slug, shop_id=shop.id))
        shop.slug = new_slug

    for field, value in data.items():
        if value is not None:
            setattr(shop, {"name": "name_ar", "city": "city_ar"}.get(field, field), value)
    db.commit()
    db.refresh(shop)
    schedule_rebuild(shop.slug)
    return shop


@router.post("/{slug}/logo", response_model=ShopOut)
async def upload_logo(
    slug: str,
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Shop:
    """The store logo. Stored in the row, so it survives a serverless deploy."""
    shop = get_owned_shop(slug, db, user)
    content = await file.read()
    content_type = (file.content_type or "").lower()
    if content_type not in LOGO_TYPES:
        raise HTTPException(status_code=415, detail="logo_bad_type")
    if not content:
        raise HTTPException(status_code=415, detail="logo_bad_type")
    if len(content) > MAX_LOGO_BYTES:
        raise HTTPException(status_code=413, detail="logo_too_large")
    branding = _branding(db, shop)
    branding.logo_data = content
    branding.logo_type = content_type
    db.commit()
    db.refresh(shop)
    return shop


@router.delete("/{slug}/logo", response_model=ShopOut)
def delete_logo(slug: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Shop:
    shop = get_owned_shop(slug, db, user)
    branding = _branding(db, shop)
    branding.logo_data = None
    branding.logo_type = ""
    db.commit()
    db.refresh(shop)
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
        # An area with no English name reads in its own language everywhere,
        # rather than showing an empty line on the English page.
        name_en=payload.name_en.strip() or payload.name_ar.strip(),
        fee=payload.fee,
        days_min=max(0, payload.days_min),
        days_max=max(payload.days_min, payload.days_max),
    )
    db.add(zone)
    db.commit()
    db.refresh(zone)
    schedule_rebuild(shop.slug)
    return zone


@router.put("/{slug}/zones/{zone_id}", response_model=ZoneOut)
def edit_zone(
    slug: str, zone_id: int, payload: ZoneIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> ShippingZone:
    """Change an area in place: the fee, the days or the name."""
    shop = get_owned_shop(slug, db, user)
    zone = db.get(ShippingZone, zone_id)
    if zone is None or zone.shop_id != shop.id:
        raise HTTPException(status_code=404, detail="No such area")
    zone.name_ar = payload.name_ar.strip()
    zone.name_en = payload.name_en.strip() or zone.name_ar
    zone.fee = payload.fee
    zone.days_min = max(0, payload.days_min)
    zone.days_max = max(zone.days_min, payload.days_max)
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
