"""Product reviews from buyers who actually ordered the product."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user, get_owned_shop
from app.models import Order, OrderItem, Product, Review, Shop, User
from app.schemas_accounts import ReviewIn, ReviewOut, ReviewableOut

router = APIRouter(tags=["reviews"])


def _shop(db: Session, slug: str) -> Shop:
    shop = db.scalar(select(Shop).where(Shop.slug == slug))
    if shop is None:
        raise HTTPException(status_code=404, detail="Shop not found")
    return shop


def _out(review: Review, product_name: str = "") -> ReviewOut:
    return ReviewOut(
        id=review.id,
        product_id=review.product_id,
        buyer_name=review.buyer_name,
        rating=review.rating,
        body=review.body,
        created_at=review.created_at,
        hidden=review.hidden,
        product_name=product_name,
    )


def ratings_for(db: Session, shop_id: int, product_ids: list[int]) -> dict[int, tuple[float, int]]:
    """Average and count per product, in one query, so a grid costs one read."""
    if not product_ids:
        return {}
    rows = db.execute(
        select(Review.product_id, func.avg(Review.rating), func.count(Review.id))
        .where(
            Review.shop_id == shop_id,
            Review.hidden.is_(False),
            Review.product_id.in_(product_ids),
        )
        .group_by(Review.product_id)
    ).all()
    return {int(pid): (round(float(avg or 0), 1), int(count)) for pid, avg, count in rows}


@router.get("/public/shops/{slug}/products/{product_id}/reviews", response_model=list[ReviewOut])
def product_reviews(slug: str, product_id: int, db: Session = Depends(get_db)) -> list[ReviewOut]:
    shop = _shop(db, slug)
    rows = db.scalars(
        select(Review)
        .where(Review.shop_id == shop.id, Review.product_id == product_id, Review.hidden.is_(False))
        .order_by(Review.created_at.desc())
        .limit(30)
    ).all()
    return [_out(row) for row in rows]


@router.get("/public/shops/{slug}/orders/{token}/reviews", response_model=list[ReviewableOut])
def reviewable(slug: str, token: str, db: Session = Depends(get_db)) -> list[ReviewableOut]:
    """The lines on this order the buyer can still rate, and what they already said."""
    shop = _shop(db, slug)
    order = db.scalar(select(Order).where(Order.shop_id == shop.id, Order.token == token))
    if order is None:
        raise HTTPException(status_code=404, detail="order_not_found")
    if order.status == "cancelled":
        return []
    existing = {
        row.product_id: row
        for row in db.scalars(select(Review).where(Review.order_id == order.id)).all()
    }
    seen: set[int] = set()
    out: list[ReviewableOut] = []
    for item in order.items:
        if item.product_id is None or item.product_id in seen:
            continue
        seen.add(item.product_id)
        review = existing.get(item.product_id)
        out.append(
            ReviewableOut(
                product_id=item.product_id,
                name=item.name,
                rating=review.rating if review else None,
                review=review.body if review else "",
            )
        )
    return out


@router.post("/public/shops/{slug}/reviews", response_model=ReviewOut, status_code=201)
def create_review(slug: str, payload: ReviewIn, db: Session = Depends(get_db)) -> ReviewOut:
    """A buyer rates a product on their own order. The order token is the proof."""
    shop = _shop(db, slug)
    order = db.scalar(select(Order).where(Order.shop_id == shop.id, Order.token == payload.token))
    if order is None:
        raise HTTPException(status_code=404, detail="order_not_found")
    if order.status == "cancelled":
        raise HTTPException(status_code=409, detail="review_order_cancelled")
    line = db.scalar(
        select(OrderItem).where(
            OrderItem.order_id == order.id, OrderItem.product_id == payload.product_id
        )
    )
    if line is None:
        raise HTTPException(status_code=400, detail="review_not_in_order")
    existing = db.scalar(
        select(Review).where(
            Review.order_id == order.id, Review.product_id == payload.product_id
        )
    )
    if existing is not None:
        raise HTTPException(status_code=409, detail="review_exists")
    product = db.get(Product, payload.product_id)
    review = Review(
        shop_id=shop.id,
        product_id=payload.product_id,
        order_id=order.id,
        buyer_name=order.buyer_name,
        rating=payload.rating,
        body=payload.body.strip(),
    )
    db.add(review)
    db.commit()
    db.refresh(review)
    return _out(review, product.name_ar if product else "")


@router.get("/shops/{slug}/reviews", response_model=list[ReviewOut])
def owner_reviews(
    slug: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[ReviewOut]:
    shop = get_owned_shop(slug, db, user)
    rows = db.scalars(
        select(Review).where(Review.shop_id == shop.id).order_by(Review.created_at.desc()).limit(200)
    ).all()
    names = {
        p.id: p.name_ar
        for p in db.scalars(select(Product).where(Product.shop_id == shop.id)).all()
    }
    return [_out(row, names.get(row.product_id, "")) for row in rows]


@router.patch("/shops/{slug}/reviews/{review_id}", response_model=ReviewOut)
def hide_review(
    slug: str,
    review_id: int,
    payload: dict,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ReviewOut:
    shop = get_owned_shop(slug, db, user)
    review = db.scalar(select(Review).where(Review.id == review_id, Review.shop_id == shop.id))
    if review is None:
        raise HTTPException(status_code=404, detail="review_not_found")
    if "hidden" in payload:
        review.hidden = bool(payload["hidden"])
    db.commit()
    db.refresh(review)
    product = db.get(Product, review.product_id)
    return _out(review, product.name_ar if product else "")
