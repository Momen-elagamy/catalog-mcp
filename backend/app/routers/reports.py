"""The merchant's numbers, worked out from the orders in the database.

Nothing here is illustrative: every figure is a sum over real rows, and an
empty shop reports zero rather than a sample.
"""

from __future__ import annotations

from collections import OrderedDict
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.db import get_db
from app.deps import get_current_user, get_owned_shop
from app.models import Order, User

router = APIRouter(tags=["reports"])

# An order that was cancelled took no money, so it is counted on its own line
# rather than in revenue.
LIVE = ("new", "preparing", "out_for_delivery", "delivered")


def _money(value: Decimal | float | int) -> float:
    return round(float(value or 0), 2)


def _day(value: datetime) -> date:
    """The local day an order belongs to. Stored in UTC, read in Cairo time."""
    moment = value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)
    return moment.astimezone(timezone(timedelta(hours=2))).date()


def _sum(orders: list[Order]) -> tuple[int, Decimal, int]:
    revenue = Decimal("0")
    units = 0
    for order in orders:
        revenue += Decimal(str(order.total))
        units += sum(int(item.quantity) for item in order.items)
    return len(orders), revenue, units


@router.get("/shops/{slug}/reports")
def reports(
    slug: str,
    days: int = Query(default=30, ge=7, le=180),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    shop = get_owned_shop(slug, db, user)
    today = datetime.now(timezone.utc).astimezone(timezone(timedelta(hours=2))).date()
    # Two weeks of lead-in so this week can be compared with the one before it.
    since = datetime.now(timezone.utc) - timedelta(days=days + 14)
    orders = list(
        db.scalars(
            select(Order)
            .where(Order.shop_id == shop.id, Order.created_at >= since)
            .options(selectinload(Order.items))
            .order_by(Order.created_at.desc())
        ).all()
    )
    live = [order for order in orders if order.status in LIVE]
    cancelled = [order for order in orders if order.status == "cancelled"]

    window_start = today - timedelta(days=days - 1)
    in_window = [order for order in live if _day(order.created_at) >= window_start]
    count, revenue, units = _sum(in_window)

    this_week_start = today - timedelta(days=6)
    last_week_start = today - timedelta(days=13)
    this_week = [order for order in live if _day(order.created_at) >= this_week_start]
    last_week = [
        order
        for order in live
        if last_week_start <= _day(order.created_at) < this_week_start
    ]
    week_count, week_revenue, _ = _sum(this_week)
    prev_count, prev_revenue, _ = _sum(last_week)

    series: "OrderedDict[str, dict]" = OrderedDict()
    for offset in range(days):
        day = window_start + timedelta(days=offset)
        series[day.isoformat()] = {"date": day.isoformat(), "orders": 0, "revenue": 0.0}
    for order in in_window:
        key = _day(order.created_at).isoformat()
        if key in series:
            series[key]["orders"] += 1
            series[key]["revenue"] = round(series[key]["revenue"] + float(order.total), 2)

    sellers: dict[int, dict] = {}
    for order in in_window:
        for item in order.items:
            if item.product_id is None:
                continue
            entry = sellers.setdefault(
                item.product_id,
                {"product_id": item.product_id, "name": item.name, "units": 0, "revenue": 0.0},
            )
            entry["units"] += int(item.quantity)
            entry["revenue"] = round(entry["revenue"] + float(item.price) * int(item.quantity), 2)
    best = sorted(sellers.values(), key=lambda row: (-row["revenue"], -row["units"]))[:8]
    for row in best:
        row["share"] = round(row["revenue"] / float(revenue), 3) if revenue else 0.0

    status_split = {key: 0 for key in ("new", "preparing", "out_for_delivery", "delivered", "cancelled")}
    for order in orders:
        if order.status in status_split:
            status_split[order.status] += 1

    return {
        "window_days": days,
        "currency": shop.currency,
        "totals": {
            "orders": count,
            "revenue": _money(revenue),
            "units": units,
            "aov": _money(revenue / count) if count else 0.0,
            "cancelled": len(cancelled),
        },
        "week": {"orders": week_count, "revenue": _money(week_revenue), "aov": _money(week_revenue / week_count) if week_count else 0.0},
        "last_week": {"orders": prev_count, "revenue": _money(prev_revenue), "aov": _money(prev_revenue / prev_count) if prev_count else 0.0},
        "series": list(series.values()),
        "best_sellers": best,
        "status": status_split,
    }
