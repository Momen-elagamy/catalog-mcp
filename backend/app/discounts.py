"""Time-windowed shop discounts.

A window is a start, an end and a percentage. The effective price is computed
from the clock whenever it is asked for, so a window that has ended stops
applying with no job to run and nothing to switch off.
"""

from __future__ import annotations

from datetime import datetime, timezone
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Discount


def aware(value: datetime) -> datetime:
    return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


def state_of(discount: Discount, at: datetime | None = None) -> str:
    at = at or datetime.now(timezone.utc)
    if aware(discount.starts_at) > at:
        return "scheduled"
    if aware(discount.ends_at) <= at:
        return "ended"
    return "running"


def active_discount(db: Session, shop_id: int, at: datetime | None = None) -> Discount | None:
    """The window running right now, the deepest one if several overlap."""
    at = at or datetime.now(timezone.utc)
    rows = db.scalars(select(Discount).where(Discount.shop_id == shop_id)).all()
    running = [row for row in rows if state_of(row, at) == "running"]
    if not running:
        return None
    return max(running, key=lambda row: row.percent)


def sale_price(price: Decimal | float | int, percent: int) -> Decimal:
    base = Decimal(str(price))
    if percent <= 0:
        return base
    cut = base * (Decimal(100 - percent) / Decimal(100))
    return cut.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
