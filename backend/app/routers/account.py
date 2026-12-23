"""A buyer's own account: the orders placed with their address, and the few
things they can change about themselves.

An account is not a key to a shop's books. Two things put an order in this list:
the order was placed while signed in, so it carries the account id, or the buyer
typed this account's address at checkout and the address is proven. An address
nobody has verified proves nothing, so it does not open anyone's order history.

The profile is the same shape for a buyer and for a merchant: a name, a photo,
and a password. Changing the password ends every other session, because the
token carries the version it was issued with (see app.deps).
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from fastapi.responses import Response
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app import images
from app.db import get_db
from app.deps import get_current_user
from app.models import (
    Coupon,
    Discount,
    Order,
    Product,
    ProductImage,
    Question,
    Review,
    Shop,
    ShopAlert,
    ShopBranding,
    ShopPlan,
    ShopSlug,
    ShippingZone,
    User,
    utcnow,
)
from app.ratelimit import limit
from app.schemas_accounts import (
    BuyerOrderOut,
    CloseIn,
    MeOut,
    PasswordIn,
    ProfileIn,
    TokenAccountOut,
)
from app.security import create_access_token, hash_password, verify_password

router = APIRouter(prefix="/account", tags=["account"])

# The same ceiling the product photos use: a profile photo is not a file store.
MAX_AVATAR = 3 * 1024 * 1024


def _shop_slug(db: Session, user: User) -> str:
    shop = db.scalar(select(Shop).where(Shop.owner_id == user.id))
    return shop.slug if shop else ""


def _me(db: Session, user: User) -> MeOut:
    return MeOut(
        id=user.id,
        email=user.email,
        name=user.name,
        role=user.role,
        is_verified=user.is_verified,
        shop_slug=_shop_slug(db, user) or None,
        has_avatar=bool(user.avatar_data),
        avatar_updated_at=user.avatar_updated_at,
    )


@router.get("/orders", response_model=list[BuyerOrderOut])
def my_orders(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[BuyerOrderOut]:
    conditions = [Order.buyer_user_id == user.id]
    if user.is_verified:
        conditions.append(func.lower(Order.buyer_email) == user.email.lower())
    rows = db.execute(
        select(Order, Shop)
        .join(Shop, Shop.id == Order.shop_id)
        .where(or_(*conditions))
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


@router.get("", response_model=MeOut)
def read_me(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> MeOut:
    return _me(db, user)


@router.patch("", response_model=MeOut)
def update_profile(
    payload: ProfileIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MeOut:
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="A name is required")
    user.name = name
    db.commit()
    db.refresh(user)
    return _me(db, user)


@router.post("/password", response_model=TokenAccountOut)
def change_password(
    payload: PasswordIn,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> TokenAccountOut:
    # Somebody holding a stolen token should not be able to walk the current
    # password through a wordlist, so this door has the same budget as sign-in.
    limit(request, "password-change", 10, 600, key=user.email)
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="The current password is not right")
    if payload.current_password == payload.new_password:
        raise HTTPException(status_code=400, detail="The new password is the same as the current one")
    user.password_hash = hash_password(payload.new_password)
    # Every token issued before this moment dies at its next request; the
    # session that just changed the password gets a fresh one below.
    user.token_version = int(user.token_version or 0) + 1
    db.commit()
    db.refresh(user)
    return TokenAccountOut(
        access_token=create_access_token(user.email, user.token_version),
        shop_slug=_shop_slug(db, user),
        email=user.email,
        name=user.name,
        role=user.role,
    )


@router.delete("", status_code=204)
def delete_account(
    payload: CloseIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    """Close this account.

    The password proves it is the owner asking. An account that still runs a
    shop keeps it: a shop with orders is a record of other people's purchases,
    so it is never removed from here. A shop with nothing on it goes with the
    account, which is how a mistaken signup is undone.
    """
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="The current password is not right")
    shop = db.scalar(select(Shop).where(Shop.owner_id == user.id))
    if shop is not None:
        orders = db.scalar(select(func.count()).select_from(Order).where(Order.shop_id == shop.id))
        if orders:
            raise HTTPException(status_code=409, detail="shop_has_orders")
        for model in (ProductImage, Product, Question, ShippingZone, Coupon, Discount, ShopAlert, ShopBranding, ShopPlan, ShopSlug):
            db.query(model).filter(model.shop_id == shop.id).delete(synchronize_session=False)
        db.query(Review).filter(Review.shop_id == shop.id).delete(synchronize_session=False)
        db.delete(shop)
        db.flush()
    db.delete(user)
    db.commit()
    return Response(status_code=204)


@router.post("/avatar", response_model=MeOut)
async def upload_avatar(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MeOut:
    data = await file.read(MAX_AVATAR + 1)
    if len(data) > MAX_AVATAR:
        raise HTTPException(status_code=413, detail="That image is larger than 3 MB")
    content_type = images.sniff(data)
    if content_type is None:
        raise HTTPException(status_code=415, detail="Upload a JPEG, PNG, WebP or GIF image")
    user.avatar_data = data
    user.avatar_type = content_type
    user.avatar_updated_at = utcnow()
    db.commit()
    db.refresh(user)
    return _me(db, user)


@router.delete("/avatar", response_model=MeOut)
def delete_avatar(
    user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> MeOut:
    user.avatar_data = None
    user.avatar_type = ""
    user.avatar_updated_at = utcnow()
    db.commit()
    db.refresh(user)
    return _me(db, user)


@router.get("/avatar")
def read_avatar(user: User = Depends(get_current_user)) -> Response:
    """The signed-in account's own photo. Nobody else's, by any id."""
    if not user.avatar_data:
        raise HTTPException(status_code=404, detail="No photo on this account")
    return Response(
        content=user.avatar_data,
        media_type=user.avatar_type or "application/octet-stream",
        headers={"Cache-Control": "private, max-age=60"},
    )
