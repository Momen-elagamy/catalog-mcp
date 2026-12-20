"""Plans, limits and the one module that charges a merchant.

Two tiers, one gate. A shop on `free` gets a real shop with real limits; a shop
on `pro` gets the higher ones. Nothing here talks to a card network: the paid
tier is activated by a transfer a merchant in Egypt can actually make (InstaPay
or Vodafone Cash), which an admin approves.

Swapping in a real payment provider later means replacing the ManualProvider
below with one that implements the same three methods: instructions(),
start_request() and decide(). Nothing outside this module needs to change.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import PlanRequest, Product, Question, Shop, ShopPlan

CURRENCY = "EGP"

PLANS: dict[str, dict] = {
    "free": {
        "name_ar": "المجانية",
        "name_en": "Free",
        "price": 0,
        # What a free shop can hold.
        "products": 20,
        "answers_per_month": 100,
        "logo": True,
    },
    "pro": {
        "name_ar": "المدفوعة",
        "name_en": "Pro",
        "price": 299,
        "products": 500,
        "answers_per_month": 5000,
        "logo": True,
    },
}

PERIOD_DAYS = 30


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _aware(value: datetime | None) -> datetime | None:
    """SQLite hands back naive datetimes; Postgres hands back aware ones."""
    if value is None:
        return None
    return value if value.tzinfo is not None else value.replace(tzinfo=timezone.utc)


def plan_row(db: Session, shop: Shop) -> ShopPlan:
    row = shop.plan_row
    if row is None:
        row = ShopPlan(shop_id=shop.id, plan="free")
        shop.plan_row = row
        db.add(row)
    # An expired paid plan falls back to free instead of failing later.
    if row.plan != "free" and _aware(row.expires_at) is not None and _aware(row.expires_at) < _now():
        row.plan = "free"
        row.expires_at = None
    return row


def plan_of(db: Session, shop: Shop) -> str:
    return plan_row(db, shop).plan


def limits(plan: str) -> dict:
    return PLANS.get(plan, PLANS["free"])


def usage(db: Session, shop: Shop) -> dict:
    month_start = _now().replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    products = int(db.scalar(select(func.count(Product.id)).where(Product.shop_id == shop.id)) or 0)
    answers = int(
        db.scalar(
            select(func.count(Question.id)).where(
                Question.shop_id == shop.id, Question.created_at >= month_start
            )
        )
        or 0
    )
    return {"products": products, "answers_this_month": answers}


def summary(db: Session, shop: Shop) -> dict:
    """What the owner sees: the plan, the limits, and what is used."""
    row = plan_row(db, shop)
    used = usage(db, shop)
    limit = limits(row.plan)
    return {
        "plan": row.plan,
        "name_ar": limit["name_ar"],
        "name_en": limit["name_en"],
        "price": limit["price"],
        "currency": CURRENCY,
        "expires_at": row.expires_at.isoformat() if row.expires_at else "",
        "limits": {"products": limit["products"], "answers_per_month": limit["answers_per_month"]},
        "usage": used,
        "at_product_limit": used["products"] >= limit["products"],
        "at_answer_limit": used["answers_this_month"] >= limit["answers_per_month"],
        "products_left": max(0, limit["products"] - used["products"]),
        "answers_left": max(0, limit["answers_per_month"] - used["answers_this_month"]),
        "upgrade": {
            "plan": "pro",
            "price": PLANS["pro"]["price"],
            "currency": CURRENCY,
            "methods": ["instapay", "vodafone_cash"],
        },
    }


class ManualProvider:
    """The payment seam: a transfer, then an admin says yes.

    A card or wallet provider would implement the same three methods and be
    selected by `provider()` without touching the routers.
    """

    key = "manual"

    def instructions(self, shop: Shop) -> dict:
        return {
            "provider": self.key,
            "amount": PLANS["pro"]["price"],
            "currency": CURRENCY,
            "period_days": PERIOD_DAYS,
            "instapay_handle": shop.instapay_handle,
            "vodafone_cash": shop.vodafone_cash,
            "methods": [m for m in ("instapay", "vodafone_cash") if getattr(shop, m if m == "vodafone_cash" else "instapay_handle", "")],
        }

    def start_request(
        self, db: Session, shop: Shop, method: str, reference: str, note: str = ""
    ) -> PlanRequest:
        request = PlanRequest(
            shop_id=shop.id,
            plan="pro",
            method=method if method in ("instapay", "vodafone_cash") else "instapay",
            amount=Decimal(PLANS["pro"]["price"]),
            reference=reference.strip()[:120],
            note=note.strip()[:500],
        )
        db.add(request)
        db.commit()
        db.refresh(request)
        return request

    def decide(self, db: Session, request: PlanRequest, approve: bool, decided_by: str) -> PlanRequest:
        request.status = "approved" if approve else "rejected"
        request.decided_at = _now()
        request.decided_by = decided_by
        if approve:
            row = db.scalar(select(ShopPlan).where(ShopPlan.shop_id == request.shop_id))
            if row is None:
                row = ShopPlan(shop_id=request.shop_id)
                db.add(row)
            row.plan = request.plan
            row.started_at = _now()
            row.expires_at = _now() + timedelta(days=PERIOD_DAYS)
        db.commit()
        db.refresh(request)
        return request


def provider() -> ManualProvider:
    return ManualProvider()


def pending_request(db: Session, shop: Shop) -> PlanRequest | None:
    return db.scalar(
        select(PlanRequest)
        .where(PlanRequest.shop_id == shop.id, PlanRequest.status == "pending")
        .order_by(PlanRequest.created_at.desc())
    )
