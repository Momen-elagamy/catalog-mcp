"""Public shop data, buyer orders, and the owner's view of them."""

from decimal import Decimal

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user, get_owned_shop
from app.models import Order, OrderItem, Product, ShippingZone, Shop, User
from app import payments
from app.schemas_accounts import OrderIn, OrderItemOut, OrderOut, OrderStatusOut, PublicShopOut

# The order moves through these states, in this order, and can be cancelled from any of them.
ORDER_STATUSES = ("new", "preparing", "out_for_delivery", "delivered", "cancelled")

router = APIRouter(tags=["orders"])


def _shop(db: Session, slug: str) -> Shop:
    shop = db.scalar(select(Shop).where(Shop.slug == slug))
    if shop is None:
        raise HTTPException(status_code=404, detail="Shop not found")
    return shop


def _out(order: Order) -> OrderOut:
    return OrderOut(
        id=order.id,
        buyer_name=order.buyer_name,
        buyer_phone=order.buyer_phone,
        note=order.note,
        total=float(order.total),
        status=order.status,
        payment_method=order.payment_method,
        payment_status=order.payment_status,
        payment_reference=order.payment_reference,
        has_proof=bool(order.payment_proof),
        shipping_area_ar=order.shipping_area_ar,
        shipping_area_en=order.shipping_area_en,
        shipping_fee=float(order.shipping_fee),
        shipping_days=order.shipping_days,
        tracking_number=order.tracking_number,
        carrier=order.carrier,
        token=order.token,
        created_at=order.created_at,
        items=[OrderItemOut(name=i.name, price=float(i.price), quantity=i.quantity) for i in order.items],
    )


@router.get("/public/shops/{slug}/orders/{token}", response_model=OrderStatusOut)
def public_order(slug: str, token: str, db: Session = Depends(get_db)) -> OrderStatusOut:
    """The buyer's own order page. The token is the only key, so no account is needed."""
    shop = _shop(db, slug)
    order = db.scalar(select(Order).where(Order.shop_id == shop.id, Order.token == token))
    if order is None:
        raise HTTPException(status_code=404, detail="No such order")
    return OrderStatusOut(
        id=order.id,
        status=order.status,
        total=float(order.total),
        currency=shop.currency,
        shop_name=shop.name_ar,
        shop_name_en=shop.name_en,
        payment_method=order.payment_method,
        payment_status=order.payment_status,
        payment_reference=order.payment_reference,
        has_proof=bool(order.payment_proof),
        shipping_area_ar=order.shipping_area_ar,
        shipping_area_en=order.shipping_area_en,
        shipping_fee=float(order.shipping_fee),
        shipping_days=order.shipping_days,
        tracking_number=order.tracking_number,
        carrier=order.carrier,
        created_at=order.created_at,
        items=[OrderItemOut(name=i.name, price=float(i.price), quantity=i.quantity) for i in order.items],
    )


@router.get("/public/shops/{slug}", response_model=PublicShopOut)
def public_shop(slug: str, db: Session = Depends(get_db)) -> PublicShopOut:
    """What a buyer's page reads. No auth, no dashboard data."""
    shop = _shop(db, slug)
    owner = db.get(User, shop.owner_id)
    if owner is not None and owner.is_disabled:
        raise HTTPException(status_code=404, detail="This shop is not available")
    products = list(
        db.scalars(
            select(Product).where(Product.shop_id == shop.id, Product.active.is_(True)).order_by(Product.name_ar)
        ).all()
    )
    return PublicShopOut(
        slug=shop.slug,
        name=shop.name_ar,
        name_ar=shop.name_ar,
        name_en=shop.name_en,
        city=shop.city_ar,
        city_ar=shop.city_ar,
        city_en=shop.city_en,
        currency=shop.currency,
        instapay_handle=shop.instapay_handle,
        vodafone_cash=shop.vodafone_cash,
        zones=[
            {
                "id": zone.id,
                "name_ar": zone.name_ar,
                "name_en": zone.name_en,
                "fee": float(zone.fee),
                "days_min": zone.days_min,
                "days_max": zone.days_max,
            }
            for zone in sorted(shop.zones, key=lambda z: z.id)
        ],
        contact=shop.contact,
        contact_en=shop.contact_en,
        policy=shop.policy,
        policy_en=shop.policy_en,
        products=[
            {
                "id": p.id,
                "name": p.name_ar,
                "name_ar": p.name_ar,
                "name_en": p.name_en,
                "category": p.category_ar,
                "category_ar": p.category_ar,
                "category_en": p.category_en,
                "price": float(p.price),
                "stock": p.stock,
                "in_stock": p.stock > 0,
                "description": p.description_ar,
                "description_ar": p.description_ar,
                "description_en": p.description_en,
                "image": (
                    f"/shops/{shop.slug}/products/{p.id}/image?v={int(p.updated_at.timestamp())}"
                    if p.image_data
                    else p.image_url
                ),
            }
            for p in products
        ],
    )


@router.post("/public/shops/{slug}/orders", response_model=OrderOut)
def place_order(slug: str, payload: OrderIn, db: Session = Depends(get_db)) -> OrderOut:
    shop = _shop(db, slug)
    products = {
        p.id: p
        for p in db.scalars(select(Product).where(Product.shop_id == shop.id, Product.active.is_(True))).all()
    }
    method = payload.payment_method
    if method == "card" and not payments.configured():
        method = "cod"
    if method == "instapay" and not shop.instapay_handle:
        method = "cod"
    if method == "vodafone_cash" and not shop.vodafone_cash:
        method = "cod"
    zone = None
    if payload.shipping_zone_id:
        zone = db.scalar(
            select(ShippingZone).where(ShippingZone.id == payload.shipping_zone_id, ShippingZone.shop_id == shop.id)
        )
    order = Order(
        shop_id=shop.id,
        payment_method=method,
        payment_reference=payload.payment_reference.strip()[:80],
        buyer_name=payload.name.strip(),
        buyer_phone=payload.phone.strip(),
        note=payload.note.strip(),
        shipping_area_ar=zone.name_ar if zone else "",
        shipping_area_en=zone.name_en if zone else "",
        shipping_fee=Decimal(zone.fee) if zone else Decimal("0"),
        shipping_days=f"{zone.days_min}-{zone.days_max}" if zone else "",
    )
    total = Decimal("0")
    for line in payload.items:
        product = products.get(line.product_id)
        if product is None:
            raise HTTPException(status_code=400, detail="One of those items is no longer in the catalogue")
        if product.stock <= 0:
            raise HTTPException(status_code=409, detail=f"{product.name} is out of stock")
        quantity = min(line.quantity, product.stock)
        order.items.append(
            OrderItem(product_id=product.id, name=product.name, price=product.price, quantity=quantity)
        )
        total += Decimal(product.price) * quantity
    order.total = total + Decimal(order.shipping_fee)
    db.add(order)
    db.commit()
    db.refresh(order)
    return _out(order)


@router.get("/shops/{slug}/orders", response_model=list[OrderOut])
def list_orders(
    slug: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[OrderOut]:
    shop = get_owned_shop(slug, db, user)
    orders = list(
        db.scalars(select(Order).where(Order.shop_id == shop.id).order_by(Order.created_at.desc())).all()
    )
    return [_out(order) for order in orders]


@router.patch("/shops/{slug}/orders/{order_id}", response_model=OrderOut)
def update_order(
    slug: str,
    order_id: int,
    payload: dict,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> OrderOut:
    shop = get_owned_shop(slug, db, user)
    order = db.get(Order, order_id)
    if order is None or order.shop_id != shop.id:
        raise HTTPException(status_code=404, detail="No such order")
    status = str(payload.get("status", order.status))
    if status not in ORDER_STATUSES:
        raise HTTPException(status_code=400, detail="Unknown status")
    order.status = status
    if "tracking_number" in payload:
        order.tracking_number = str(payload.get("tracking_number") or "")[:80]
        order.carrier = str(payload.get("carrier") or order.carrier or "manual")[:40]
    payment_status = payload.get("payment_status")
    if payment_status in ("paid", "rejected", "awaiting_confirmation", "unpaid"):
        order.payment_status = payment_status
    db.commit()
    db.refresh(order)
    return _out(order)


@router.post("/public/shops/{slug}/orders/{token}/proof", response_model=OrderOut)
async def upload_proof(slug: str, token: str, file: UploadFile = File(...), db: Session = Depends(get_db)) -> OrderOut:
    """The buyer sends the transfer screenshot; the order waits for the shop to look."""
    shop = _shop(db, slug)
    order = db.scalar(select(Order).where(Order.shop_id == shop.id, Order.token == token))
    if order is None:
        raise HTTPException(status_code=404, detail="No such order")
    content = await file.read()
    if len(content) > 4 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="That image is larger than 4 MB")
    content_type = (file.content_type or "").lower()
    if content_type not in {"image/jpeg", "image/png", "image/webp"}:
        raise HTTPException(status_code=415, detail="Upload a JPEG, PNG or WebP image")
    order.payment_proof = content
    order.payment_proof_type = content_type
    order.payment_status = "awaiting_confirmation"
    db.commit()
    db.refresh(order)
    return _out(order)


@router.get("/shops/{slug}/orders/{order_id}/proof")
def owner_proof(
    slug: str,
    order_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    shop = get_owned_shop(slug, db, user)
    order = db.get(Order, order_id)
    if order is None or order.shop_id != shop.id or not order.payment_proof:
        raise HTTPException(status_code=404, detail="No transfer screenshot for that order")
    return Response(content=order.payment_proof, media_type=order.payment_proof_type or "image/jpeg")


@router.get("/public/shops/{slug}/orders/{token}/proof")
def public_proof(slug: str, token: str, db: Session = Depends(get_db)) -> Response:
    shop = _shop(db, slug)
    order = db.scalar(select(Order).where(Order.shop_id == shop.id, Order.token == token))
    if order is None or not order.payment_proof:
        raise HTTPException(status_code=404, detail="No transfer screenshot for that order")
    return Response(content=order.payment_proof, media_type=order.payment_proof_type or "image/jpeg")
