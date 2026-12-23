"""Coupon codes.

A code carries a value and, optionally, a minimum order, a total number of
uses and an expiry. The server is the only thing that decides whether a code
applies and what it takes off: the buyer's screen shows the answer it is given.
"""

from __future__ import annotations

import secrets
from datetime import datetime, timezone
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Coupon

MONEY = Decimal("0.01")


def aware(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


def clean(code: str | None) -> str:
    """Codes are upper-case and carry no spaces, so DOKKAN10 is DOKKAN10."""
    return (code or "").strip().upper()[:24]


def find(db: Session, shop_id: int, code: str | None) -> Coupon | None:
    wanted = clean(code)
    if not wanted:
        return None
    return db.scalar(select(Coupon).where(Coupon.shop_id == shop_id, Coupon.code == wanted))


def state_of(coupon: Coupon, at: datetime | None = None) -> str:
    """running | ended | used_up | off — what the merchant's list shows."""
    at = at or datetime.now(timezone.utc)
    if not coupon.active:
        return "off"
    expires = aware(coupon.expires_at)
    if expires is not None and expires <= at:
        return "ended"
    if coupon.max_uses and coupon.uses >= coupon.max_uses:
        return "used_up"
    return "running"


def check(coupon: Coupon | None, subtotal: Decimal) -> str:
    """Empty when the code applies; otherwise the reason the buyer is shown."""
    if coupon is None:
        return "coupon_not_found"
    state = state_of(coupon)
    if state == "off":
        return "coupon_off"
    if state == "ended":
        return "coupon_ended"
    if state == "used_up":
        return "coupon_used_up"
    if coupon.min_order and subtotal < Decimal(coupon.min_order):
        return "coupon_min_order"
    return ""


def discount_for(coupon: Coupon, subtotal: Decimal) -> Decimal:
    """What the code takes off this subtotal, never more than the subtotal itself."""
    base = Decimal(str(subtotal))
    if base <= 0:
        return Decimal("0.00")
    value = Decimal(str(coupon.value))
    if coupon.kind == "amount":
        cut = min(value, base)
    else:
        cut = base * value / Decimal(100)
    return cut.quantize(MONEY, rounding=ROUND_HALF_UP)


def resolve(db: Session, shop_id: int, code: str | None, subtotal: Decimal) -> tuple[Coupon | None, Decimal, str]:
    """The coupon row, the money it takes off, and the reason when it does not apply."""
    wanted = clean(code)
    if not wanted:
        return None, Decimal("0.00"), ""
    coupon = find(db, shop_id, wanted)
    reason = check(coupon, subtotal)
    if reason:
        return coupon, Decimal("0.00"), reason
    assert coupon is not None
    return coupon, discount_for(coupon, subtotal), ""


def new_code(db: Session, shop_id: int) -> str:
    """A short readable code, drawn at random and checked against the shop's own.

    The candidate must not be derivable: a code that is the same in every shop
    is a code anyone can try.
    """
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    for _ in range(20):
        candidate = "".join(secrets.choice(alphabet) for _ in range(6))
        if db.scalar(select(func.count(Coupon.id)).where(Coupon.shop_id == shop_id, Coupon.code == candidate)) == 0:
            return candidate
    return ""
