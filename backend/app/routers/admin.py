"""The admin area: every shop, its owner, and the switch that disables an account."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_admin
from app import payments
from app.models import Order, Product, Question, Shop, User
from app.schemas_accounts import AdminOverviewOut, AdminShopRow

router = APIRouter(prefix="/admin", tags=["admin"])


def _methods(shop: Shop) -> list[str]:
    """What a buyer can actually choose at this shop's checkout."""
    found = ["cod"]
    if shop.instapay_handle:
        found.append("instapay")
    if shop.vodafone_cash:
        found.append("vodafone_cash")
    if payments.configured():
        found.append("card")
    return found


@router.get("/overview", response_model=AdminOverviewOut)
def overview(admin: User = Depends(get_current_admin), db: Session = Depends(get_db)) -> AdminOverviewOut:
    shops = list(db.scalars(select(Shop).order_by(Shop.created_at.desc())).all())
    rows: list[AdminShopRow] = []
    for shop in shops:
        owner = db.get(User, shop.owner_id)
        products = db.scalar(select(func.count(Product.id)).where(Product.shop_id == shop.id)) or 0
        orders = db.scalar(select(func.count(Order.id)).where(Order.shop_id == shop.id)) or 0
        questions = db.scalar(select(func.count(Question.id)).where(Question.shop_id == shop.id)) or 0
        revenue = db.scalar(select(func.coalesce(func.sum(Order.total), 0)).where(Order.shop_id == shop.id)) or 0
        rows.append(
            AdminShopRow(
                slug=shop.slug,
                name=shop.name,
                name_en=shop.name_en,
                owner_id=owner.id if owner else 0,
                owner_email=owner.email if owner else "",
                products=int(products),
                orders=int(orders),
                questions=int(questions),
                whatsapp=bool(shop.whatsapp_phone_id),
                payments=payments.configured(),
                methods=_methods(shop),
                revenue=float(revenue),
                disabled=bool(owner.is_disabled) if owner else False,
                created_at=shop.created_at,
            )
        )
    return AdminOverviewOut(
        shops=rows,
        users=int(db.scalar(select(func.count(User.id))) or 0),
        orders=int(db.scalar(select(func.count(Order.id))) or 0),
        products=int(db.scalar(select(func.count(Product.id))) or 0),
    )


@router.post("/users/{user_id}/disabled")
def set_disabled(
    user_id: int,
    payload: dict,
    admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> dict:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="No such account")
    if user.id == admin.id:
        raise HTTPException(status_code=400, detail="You cannot switch off your own account")
    user.is_disabled = bool(payload.get("disabled", True))
    if user.is_disabled:
        # Every session the account still holds ends here.
        user.token_version = int(user.token_version or 0) + 1
    db.commit()
    return {"id": user.id, "email": user.email, "disabled": user.is_disabled}
