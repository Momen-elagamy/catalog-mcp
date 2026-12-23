"""Coupon codes: the merchant's list, and the buyer's check at checkout."""

from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import coupons as rules
from app.ratelimit import limit as rate_limit
from app.cart import priced_lines
from app.db import get_db
from app.deps import get_current_user, get_owned_shop
from app.models import Coupon, Shop, User
from app.schemas_accounts import CouponCheckIn, CouponCheckOut, CouponIn, CouponOut, CouponPatch

router = APIRouter(tags=["coupons"])


def _shop(db: Session, slug: str) -> Shop:
    shop = db.scalar(select(Shop).where(Shop.slug == slug))
    if shop is None:
        raise HTTPException(status_code=404, detail="Shop not found")
    return shop


def _out(coupon: Coupon) -> CouponOut:
    return CouponOut(
        id=coupon.id,
        code=coupon.code,
        kind=coupon.kind,
        value=float(coupon.value),
        min_order=float(coupon.min_order),
        max_uses=coupon.max_uses,
        uses=coupon.uses,
        expires_at=rules.aware(coupon.expires_at),
        active=coupon.active,
        state=rules.state_of(coupon),
        created_at=coupon.created_at,
    )


@router.get("/shops/{slug}/coupons", response_model=list[CouponOut])
def list_coupons(
    slug: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[CouponOut]:
    shop = get_owned_shop(slug, db, user)
    rows = db.scalars(
        select(Coupon).where(Coupon.shop_id == shop.id).order_by(Coupon.created_at.desc())
    ).all()
    return [_out(row) for row in rows]


@router.post("/shops/{slug}/coupons", response_model=CouponOut, status_code=201)
def create_coupon(
    slug: str,
    payload: CouponIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CouponOut:
    shop = get_owned_shop(slug, db, user)
    if payload.kind == "percent" and payload.value > 90:
        raise HTTPException(status_code=400, detail="coupon_percent_too_high")
    code = rules.clean(payload.code) or rules.new_code(db, shop.id)
    if not code:
        raise HTTPException(status_code=400, detail="coupon_code_failed")
    if db.scalar(select(Coupon).where(Coupon.shop_id == shop.id, Coupon.code == code)) is not None:
        raise HTTPException(status_code=409, detail="coupon_code_taken")
    coupon = Coupon(
        shop_id=shop.id,
        code=code,
        kind=payload.kind,
        value=Decimal(str(payload.value)),
        min_order=Decimal(str(payload.min_order or 0)),
        max_uses=payload.max_uses or 0,
        expires_at=payload.expires_at,
        active=payload.active,
    )
    db.add(coupon)
    db.commit()
    db.refresh(coupon)
    return _out(coupon)


@router.patch("/shops/{slug}/coupons/{coupon_id}", response_model=CouponOut)
def update_coupon(
    slug: str,
    coupon_id: int,
    payload: CouponPatch,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CouponOut:
    shop = get_owned_shop(slug, db, user)
    coupon = db.scalar(select(Coupon).where(Coupon.id == coupon_id, Coupon.shop_id == shop.id))
    if coupon is None:
        raise HTTPException(status_code=404, detail="coupon_not_found")
    data = payload.model_dump(exclude_unset=True)
    if "active" in data and data["active"] is not None:
        coupon.active = bool(data["active"])
    if data.get("value") is not None:
        if coupon.kind == "percent" and float(data["value"]) > 90:
            raise HTTPException(status_code=400, detail="coupon_percent_too_high")
        coupon.value = Decimal(str(data["value"]))
    if data.get("min_order") is not None:
        coupon.min_order = Decimal(str(data["min_order"]))
    if data.get("max_uses") is not None:
        coupon.max_uses = int(data["max_uses"])
    if "expires_at" in data:
        coupon.expires_at = data["expires_at"]
    db.commit()
    db.refresh(coupon)
    return _out(coupon)


@router.delete("/shops/{slug}/coupons/{coupon_id}", status_code=204)
def delete_coupon(
    slug: str, coupon_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> None:
    shop = get_owned_shop(slug, db, user)
    coupon = db.scalar(select(Coupon).where(Coupon.id == coupon_id, Coupon.shop_id == shop.id))
    if coupon is None:
        raise HTTPException(status_code=404, detail="coupon_not_found")
    db.delete(coupon)
    db.commit()


@router.post("/public/shops/{slug}/coupon", response_model=CouponCheckOut)
def check_coupon(slug: str, payload: CouponCheckIn, request: Request, db: Session = Depends(get_db)) -> CouponCheckOut:
    """What this code would take off this cart, worked out here, not on the screen."""
    # A short code is guessable if it can be tried without cost.
    rate_limit(request, "coupon-check", 30, 600)
    shop = _shop(db, slug)
    subtotal, _lines = priced_lines(db, shop, payload.items)
    coupon, discount, reason = rules.resolve(db, shop.id, payload.code, subtotal)
    return CouponCheckOut(
        ok=not reason,
        code=coupon.code if coupon else rules.clean(payload.code),
        reason=reason,
        subtotal=float(subtotal),
        discount=float(discount),
        min_order=float(coupon.min_order) if coupon else 0,
        total=float(max(Decimal("0"), subtotal - discount)),
    )


@router.get("/public/shops/{slug}/coupons/running")
def running_coupon_hint(slug: str, db: Session = Depends(get_db)) -> dict:
    """Whether the shop has any code a buyer could use, without naming them."""
    shop = _shop(db, slug)
    now = datetime.now(timezone.utc)
    rows = db.scalars(select(Coupon).where(Coupon.shop_id == shop.id, Coupon.active.is_(True))).all()
    running = [row for row in rows if rules.state_of(row, now) == "running"]
    return {"available": bool(running)}
