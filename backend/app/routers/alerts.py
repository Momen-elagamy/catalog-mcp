"""What the owner is told, and when a product is running low."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import mail, notify, whatsapp
from app.db import get_db
from app.deps import get_current_user, get_owned_shop
from app.models import Product, ProductAlert, ShopAlert, User

router = APIRouter(tags=["alerts"])


@router.get("/shops/{slug}/alerts")
def read_alerts(
    slug: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict:
    """The shop's notification settings and everything under its low-stock line."""
    shop = get_owned_shop(slug, db, user)
    row = notify.shop_alert(db, shop.id)
    owner = db.get(User, shop.owner_id)
    overrides = {
        alert.product_id: alert.threshold
        for alert in db.scalars(select(ProductAlert).where(ProductAlert.shop_id == shop.id)).all()
    }
    return {
        "owner_phone": row.owner_phone,
        "low_stock_threshold": row.low_stock_threshold,
        "email_to": owner.email if owner is not None else "",
        # Honest capability, not a promise: WhatsApp only when this deployment can send.
        "whatsapp_ready": whatsapp.configured(),
        "email_ready": mail.status().configured,
        "low_stock": notify.low_stock(db, shop),
        "product_thresholds": overrides,
    }


@router.patch("/shops/{slug}/alerts")
def write_alerts(
    slug: str,
    payload: dict,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    shop = get_owned_shop(slug, db, user)
    row = notify.shop_alert(db, shop.id)
    if "owner_phone" in payload:
        phone = str(payload.get("owner_phone") or "").strip()[:40]
        if phone and not phone.replace("+", "").replace(" ", "").isdigit():
            raise HTTPException(status_code=400, detail="alert_phone_invalid")
        row.owner_phone = phone
    if "low_stock_threshold" in payload:
        try:
            value = int(payload["low_stock_threshold"])
        except (TypeError, ValueError):
            raise HTTPException(status_code=400, detail="threshold_invalid") from None
        row.low_stock_threshold = max(0, min(value, 999))
    db.commit()
    db.refresh(row)
    return read_alerts(slug, user, db)


@router.patch("/shops/{slug}/products/{product_id}/threshold")
def set_threshold(
    slug: str,
    product_id: int,
    payload: dict,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """A product's own low-stock line. Sending null puts it back on the shop default."""
    shop = get_owned_shop(slug, db, user)
    product = db.scalar(select(Product).where(Product.id == product_id, Product.shop_id == shop.id))
    if product is None:
        raise HTTPException(status_code=404, detail="No such product")
    row = db.get(ProductAlert, product.id)
    raw = payload.get("threshold")
    if raw is None:
        if row is not None:
            db.delete(row)
            db.commit()
        return {"product_id": product.id, "threshold": None}
    try:
        value = int(raw)
    except (TypeError, ValueError):
        raise HTTPException(status_code=400, detail="threshold_invalid") from None
    value = max(0, min(value, 999))
    if row is None:
        row = ProductAlert(product_id=product.id, shop_id=shop.id, threshold=value)
        db.add(row)
    else:
        row.threshold = value
    db.commit()
    return {"product_id": product.id, "threshold": value}
