"""A merchant's discount windows: list them, open one, end one."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user, get_owned_shop
from app.discounts import state_of
from app.models import Discount, User
from app.tasks import schedule_rebuild
from app.schemas_accounts import DiscountIn, DiscountOut

router = APIRouter(prefix="/shops/{slug}/discounts", tags=["discounts"])


def _out(row: Discount) -> DiscountOut:
    return DiscountOut(
        id=row.id,
        percent=row.percent,
        label_ar=row.label_ar,
        label_en=row.label_en,
        starts_at=row.starts_at,
        ends_at=row.ends_at,
        state=state_of(row),
    )


@router.get("", response_model=list[DiscountOut])
def list_discounts(
    slug: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[DiscountOut]:
    shop = get_owned_shop(slug, db, user)
    rows = db.scalars(
        select(Discount).where(Discount.shop_id == shop.id).order_by(Discount.starts_at.desc())
    ).all()
    return [_out(row) for row in rows]


@router.post("", response_model=DiscountOut, status_code=201)
def create_discount(
    slug: str,
    payload: DiscountIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DiscountOut:
    shop = get_owned_shop(slug, db, user)
    if payload.ends_at <= payload.starts_at:
        raise HTTPException(status_code=400, detail="The window has to end after it starts")
    row = Discount(
        shop_id=shop.id,
        percent=payload.percent,
        label_ar=payload.label_ar.strip(),
        label_en=payload.label_en.strip(),
        starts_at=payload.starts_at,
        ends_at=payload.ends_at,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    # The machine-readable catalogue carries the price, so it is rebuilt rather
    # than left quoting yesterday's number.
    schedule_rebuild(shop.slug)
    return _out(row)


@router.delete("/{discount_id}")
def delete_discount(
    slug: str,
    discount_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    shop = get_owned_shop(slug, db, user)
    row = db.scalar(select(Discount).where(Discount.id == discount_id, Discount.shop_id == shop.id))
    if row is None:
        raise HTTPException(status_code=404, detail="No such discount")
    db.delete(row)
    db.commit()
    schedule_rebuild(shop.slug)
    return {"deleted": True}
