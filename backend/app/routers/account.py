"""A buyer's own account: the orders placed with their address.

An account is not a key to a shop's books. The only orders returned are the
ones whose buyer left this account's email at checkout, which the buyer typed
themselves.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user
from app.models import Order, Shop, User
from app.schemas_accounts import BuyerOrderOut

router = APIRouter(prefix="/account", tags=["account"])


@router.get("/orders", response_model=list[BuyerOrderOut])
def my_orders(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[BuyerOrderOut]:
    rows = db.execute(
        select(Order, Shop)
        .join(Shop, Shop.id == Order.shop_id)
        .where(func.lower(Order.buyer_email) == user.email.lower())
        .order_by(Order.created_at.desc())
        .limit(50)
    ).all()
    return [
        BuyerOrderOut(
            id=order.id,
            shop_slug=shop.slug,
            shop_name=shop.name_ar or shop.name_en or shop.slug,
            total=float(order.total),
            currency=shop.currency,
            status=order.status,
            created_at=order.created_at,
            token=order.token,
        )
        for order, shop in rows
    ]
