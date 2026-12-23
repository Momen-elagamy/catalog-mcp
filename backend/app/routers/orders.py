"""Public shop data, buyer orders, and the owner's view of them."""

from decimal import Decimal

import logging

from fastapi import APIRouter, Depends, File, HTTPException, Request, Response, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import coupons as coupon_rules
from app.db import get_db
from app.discounts import active_discount, sale_price
from app.deps import get_current_user, get_optional_user, get_owned_shop
from app.models import (
    Order,
    OrderCoupon,
    OrderEvent,
    OrderItem,
    OrderNotice,
    Product,
    Review,
    ShippingZone,
    Shop,
    User,
)
from app import notify
from app import images
from app.ratelimit import limit as rate_limit
from app.routers.reviews import ratings_for
from app import mail, payments
from app.schemas_accounts import (
    CancelIn,
    OrderEditIn,
    OrderIn,
    OrderItemIn,
    OrderItemOut,
    OrderOut,
    OrderStatusOut,
    PublicShopOut,
)

# The order moves through these states, in this order, and can be cancelled from any of them.
ORDER_STATUSES = ("new", "preparing", "out_for_delivery", "delivered", "cancelled")

log = logging.getLogger("catalog.orders")

router = APIRouter(tags=["orders"])


def _shop(db: Session, slug: str) -> Shop:
    shop = db.scalar(select(Shop).where(Shop.slug == slug))
    if shop is None:
        raise HTTPException(status_code=404, detail="Shop not found")
    return shop


def _out(order: Order, notice: OrderNotice | None = None) -> OrderOut:
    return OrderOut(
        id=order.id,
        buyer_name=order.buyer_name,
        buyer_phone=order.buyer_phone,
        buyer_email=order.buyer_email,
        note=order.note,
        total=float(order.total),
        status=order.status,
        payment_method=order.payment_method,
        payment_status=order.payment_status,
        payment_reference=order.payment_reference,
        demo=bool(order.demo),
        has_proof=bool(order.payment_proof),
        shipping_area_ar=order.shipping_area_ar,
        shipping_area_en=order.shipping_area_en,
        addr_governorate=order.addr_governorate,
        addr_city=order.addr_city,
        addr_area=order.addr_area,
        addr_street=order.addr_street,
        addr_building=order.addr_building,
        addr_floor=order.addr_floor,
        addr_apartment=order.addr_apartment,
        addr_landmark=order.addr_landmark,
        shipping_fee=float(order.shipping_fee),
        shipping_days=order.shipping_days,
        tracking_number=order.tracking_number,
        carrier=order.carrier,
        token=order.token,
        coupon_code=order.coupon_row.code if order.coupon_row else "",
        coupon_discount=float(order.coupon_row.discount) if order.coupon_row else 0,
        notice_channel=(notice.channel if notice else ""),
        notice_sent=(notice.sent if notice else False),
        notice_detail=(notice.detail if notice else ""),
        created_at=order.created_at,
        items=[
            OrderItemOut(
                name=i.name, price=float(i.price), quantity=i.quantity, product_id=i.product_id
            )
            for i in order.items
        ],
    )


@router.get("/public/shops/{slug}/orders/{token}", response_model=OrderStatusOut)
def public_order(slug: str, token: str, db: Session = Depends(get_db)) -> OrderStatusOut:
    """The buyer's own order page. The token is the only key, so no account is needed."""
    shop = _shop(db, slug)
    order = db.scalar(select(Order).where(Order.shop_id == shop.id, Order.token == token))
    if order is None:
        raise HTTPException(status_code=404, detail="No such order")
    last = db.scalar(
        select(OrderEvent)
        .where(OrderEvent.order_id == order.id, OrderEvent.kind == "cancelled")
        .order_by(OrderEvent.created_at.desc())
    )
    return OrderStatusOut(
        id=order.id,
        status=order.status,
        buyer_name=order.buyer_name,
        buyer_phone=order.buyer_phone,
        cancel_reason=last.reason if last else "",
        cancelled_by=last.by if last else "",
        total=float(order.total),
        currency=shop.currency,
        shop_name=shop.name_ar,
        shop_name_en=shop.name_en,
        payment_method=order.payment_method,
        payment_status=order.payment_status,
        payment_reference=order.payment_reference,
        demo=bool(order.demo),
        has_proof=bool(order.payment_proof),
        shipping_area_ar=order.shipping_area_ar,
        shipping_area_en=order.shipping_area_en,
        addr_governorate=order.addr_governorate,
        addr_city=order.addr_city,
        addr_area=order.addr_area,
        addr_street=order.addr_street,
        addr_building=order.addr_building,
        addr_floor=order.addr_floor,
        addr_apartment=order.addr_apartment,
        addr_landmark=order.addr_landmark,
        shipping_fee=float(order.shipping_fee),
        shipping_days=order.shipping_days,
        tracking_number=order.tracking_number,
        carrier=order.carrier,
        coupon_code=order.coupon_row.code if order.coupon_row else "",
        coupon_discount=float(order.coupon_row.discount) if order.coupon_row else 0,
        created_at=order.created_at,
        items=[
            OrderItemOut(
                name=i.name, price=float(i.price), quantity=i.quantity, product_id=i.product_id
            )
            for i in order.items
        ],
    )




# An order is the buyer's until the shop starts working on it, and the shop's
# until it is delivered. Both sides see the same state, and cancelling gives the
# stock back rather than quietly keeping it.
# Everything is open until the parcel ships. Once it is out for delivery, the
# buyer and the shop both lose the actions rather than pressing a button that
# refuses.
EDITABLE = ("new", "preparing")
BUYER_CANCELLABLE = ("new", "preparing")
SHOP_CANCELLABLE = ("new", "preparing")


def _restock(db: Session, order: Order) -> None:
    for item in order.items:
        if item.product_id is None:
            continue
        product = db.get(Product, item.product_id)
        if product is not None:
            product.stock += item.quantity


def _reprice(db: Session, shop: Shop, order: Order, items: list[OrderItemIn]) -> None:
    """Replace the lines and recompute from the prices the shop is asking now."""
    window = active_discount(db, shop.id)
    products = {
        p.id: p
        for p in db.scalars(select(Product).where(Product.shop_id == shop.id, Product.active.is_(True))).all()
    }
    wanted: dict[int, int] = {}
    for line in items:
        if line.product_id not in products:
            raise HTTPException(status_code=400, detail="item_gone")
        wanted[line.product_id] = wanted.get(line.product_id, 0) + max(1, line.quantity)

    # What is already on the order can be used again; only the difference has to
    # be in stock.
    held: dict[int, int] = {}
    for item in order.items:
        if item.product_id is not None:
            held[item.product_id] = held.get(item.product_id, 0) + item.quantity
    for product_id, quantity in wanted.items():
        product = products[product_id]
        available = product.stock + held.get(product_id, 0)
        if quantity > available:
            raise HTTPException(status_code=409, detail="product_out_of_stock")

    for item in list(order.items):
        if item.product_id is not None:
            product = db.get(Product, item.product_id)
            if product is not None:
                product.stock += item.quantity
        db.delete(item)
    order.items = []

    total = Decimal("0")
    for product_id, quantity in wanted.items():
        product = products[product_id]
        unit = sale_price(product.price, window.percent) if window else Decimal(product.price)
        product.stock -= quantity
        order.items.append(
            OrderItem(product_id=product.id, name=product.name, price=unit, quantity=quantity)
        )
        total += unit * quantity
    # A code that was on the order stays on it, re-checked against the new
    # subtotal. If it no longer qualifies it comes off, rather than applying to
    # an order it was not meant for.
    discount = Decimal("0")
    row = order.coupon_row
    if row is not None:
        coupon, discount, reason = coupon_rules.resolve(db, shop.id, row.code, total)
        if reason or coupon is None:
            order.coupon_row = None
            discount = Decimal("0")
        else:
            row.discount = discount
            row.value = coupon.value
            row.kind = coupon.kind
    order.total = total - discount + Decimal(order.shipping_fee)


def _cancel(db: Session, order: Order) -> None:
    if order.status == "cancelled":
        return
    _restock(db, order)
    order.status = "cancelled"


@router.patch("/public/shops/{slug}/orders/{token}", response_model=OrderStatusOut)
def edit_order(
    slug: str, token: str, payload: OrderEditIn, db: Session = Depends(get_db)
) -> OrderStatusOut:
    """The buyer changes their own order while the shop has not started on it."""
    shop = _shop(db, slug)
    order = db.scalar(select(Order).where(Order.shop_id == shop.id, Order.token == token))
    if order is None:
        raise HTTPException(status_code=404, detail="order_not_found")
    if order.status not in EDITABLE:
        raise HTTPException(status_code=409, detail="order_locked")
    if payload.name is not None:
        order.buyer_name = payload.name.strip() or order.buyer_name
    if payload.phone is not None:
        order.buyer_phone = payload.phone.strip() or order.buyer_phone
    if payload.email is not None:
        order.buyer_email = payload.email.strip()
    if payload.note is not None:
        order.note = payload.note
    if payload.items is not None:
        _reprice(db, shop, order, payload.items)
    db.commit()
    db.refresh(order)
    return public_order(slug, token, db)


@router.post("/public/shops/{slug}/orders/{token}/cancel", response_model=OrderStatusOut)
def cancel_order(
    slug: str, token: str, payload: CancelIn, db: Session = Depends(get_db)
) -> OrderStatusOut:
    """The buyer cancels their own order before it leaves the shop."""
    shop = _shop(db, slug)
    order = db.scalar(select(Order).where(Order.shop_id == shop.id, Order.token == token))
    if order is None:
        raise HTTPException(status_code=404, detail="order_not_found")
    if order.status not in BUYER_CANCELLABLE:
        raise HTTPException(status_code=409, detail="order_locked")
    _cancel(db, order)
    db.add(OrderEvent(order_id=order.id, kind="cancelled", reason=payload.reason.strip(), by="buyer"))
    db.commit()
    db.refresh(order)
    return public_order(slug, token, db)


def _photos(shop: Shop, product: Product) -> list[str]:
    """The product's photos, main first: the gallery, then the single stored photo."""
    rows = sorted(product.images, key=lambda row: (row.position, row.id))
    urls = [
        f"/shops/{shop.slug}/products/{product.id}/images/{row.id}?v={int(row.created_at.timestamp())}"
        for row in rows
    ]
    if not urls and product.image_data:
        urls = [
            f"/shops/{shop.slug}/products/{product.id}/image?v={int(product.updated_at.timestamp())}"
        ]
    return urls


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
    # A window that is running right now. Its price is worked out here, from the
    # clock, so an ended window leaves no mark behind.
    window = active_discount(db, shop.id)
    ratings = ratings_for(db, shop.id, [p.id for p in products])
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
        badge=shop.badge,
        hero_product_id=shop.hero_product_id,
        tagline=shop.tagline_ar,
        tagline_ar=shop.tagline_ar,
        tagline_en=shop.tagline_en,
        logo=f"/shops/{shop.slug}/logo?v={shop.logo_version}" if shop.has_logo else "",
        discount=(
            {
                "percent": window.percent,
                "label_ar": window.label_ar,
                "label_en": window.label_en,
                "starts_at": window.starts_at.isoformat(),
                "ends_at": window.ends_at.isoformat(),
            }
            if window
            else None
        ),
        products=[
            {
                "id": p.id,
                "name": p.name_ar,
                "name_ar": p.name_ar,
                "name_en": p.name_en,
                "category": p.category_ar,
                "category_ar": p.category_ar,
                "category_en": p.category_en,
                "price": float(sale_price(p.price, window.percent)) if window else float(p.price),
                "price_was": float(p.price) if window else None,
                "stock": p.stock,
                "in_stock": p.stock > 0,
                "description": p.description_ar,
                "description_ar": p.description_ar,
                "description_en": p.description_en,
                "image": _photos(shop, p)[0] if _photos(shop, p) else p.image_url,
                # Every photo, main first. The card uses the first one.
                "images": _photos(shop, p),
                "rating": ratings.get(p.id, (0.0, 0))[0],
                "rating_count": ratings.get(p.id, (0.0, 0))[1],
            }
            for p in products
        ],
    )


@router.post("/public/shops/{slug}/orders", response_model=OrderOut)
def place_order(
    slug: str,
    payload: OrderIn,
    request: Request,
    buyer: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
) -> OrderOut:
    # A buyer may order without an account. The budget is what stops one address
    # filling a shop's order list with junk.
    rate_limit(request, "order", 20, 3600)
    shop = _shop(db, slug)
    products = {
        p.id: p
        for p in db.scalars(select(Product).where(Product.shop_id == shop.id, Product.active.is_(True))).all()
    }
    method = payload.payment_method
    demo = method == payments.DEMO_METHOD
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
        demo=demo,
        # The demo card takes no data and moves no money; the order still ends
        # where a paid one does, and says so on its face.
        payment_status="paid" if demo else "unpaid",
        payment_reference=payments.DEMO_REFERENCE if demo else payload.payment_reference.strip()[:80],
        buyer_name=payload.name.strip(),
        buyer_phone=payload.phone.strip(),
        buyer_email=(payload.email or "").strip()[:255],
        # Set when the person ordering is signed in: their own order list reads
        # this, never an address typed into a form.
        buyer_user_id=buyer.id if buyer is not None else None,
        note=payload.note.strip(),
        shipping_area_ar=zone.name_ar if zone else "",
        shipping_area_en=zone.name_en if zone else "",
        shipping_fee=Decimal(zone.fee) if zone else Decimal("0"),
        shipping_days=f"{zone.days_min}-{zone.days_max}" if zone else "",
        addr_governorate=payload.governorate.strip(),
        addr_city=payload.city.strip(),
        addr_area=payload.area.strip(),
        addr_street=payload.street.strip(),
        addr_building=payload.building.strip(),
        addr_floor=payload.floor.strip()[:20],
        addr_apartment=payload.apartment.strip()[:20],
        addr_landmark=payload.landmark.strip()[:200],
    )
    window = active_discount(db, shop.id)
    # Price the cart first, then decide the coupon, then take the stock: a code
    # that does not apply must not leave a product half-sold.
    priced = []
    subtotal = Decimal("0")
    for line in payload.items:
        product = products.get(line.product_id)
        if product is None:
            raise HTTPException(status_code=400, detail="item_gone")
        if product.stock <= 0:
            raise HTTPException(status_code=409, detail="product_out_of_stock")
        quantity = min(line.quantity, product.stock)
        unit = sale_price(product.price, window.percent) if window else Decimal(product.price)
        # The line is written in the language the buyer ordered in, so the
        # confirmation and the tracking page read in that language too.
        line_name = product.name_for("en") if payload.lang == "en" else product.name
        priced.append((product, quantity, unit, line_name))
        subtotal += unit * quantity

    coupon, discount, reason = coupon_rules.resolve(db, shop.id, payload.coupon, subtotal)
    if reason:
        # The buyer sees why the code did not apply; the order is not placed.
        raise HTTPException(status_code=400, detail=reason)

    for product, quantity, unit, line_name in priced:
        product.stock -= quantity
        order.items.append(
            OrderItem(product_id=product.id, name=line_name, price=unit, quantity=quantity)
        )
    order.total = subtotal - discount + Decimal(order.shipping_fee)
    db.add(order)
    db.flush()
    if coupon is not None and discount > 0:
        db.add(
            OrderCoupon(
                order_id=order.id,
                shop_id=shop.id,
                code=coupon.code,
                kind=coupon.kind,
                value=coupon.value,
                discount=discount,
            )
        )
        coupon.uses += 1
    db.commit()
    db.refresh(order)
    _send_order_mail(db, shop, order, payload.lang, str(request.base_url))
    notice = notify.notify_new_order(db, shop, order, str(request.base_url))
    return _out(order, notice)


def _send_order_mail(db: Session, shop: Shop, order: Order, lang: str, base_url: str) -> None:
    """The buyer's confirmation and the owner's alert, in each reader's language.

    A mail failure never fails the order: it is recorded in the mail outbox and
    shown in the dashboard instead of being dropped silently.
    """
    reader = "en" if lang == "en" else "ar"
    try:
        if order.buyer_email:
            subject, body = mail.order_customer(shop, order, reader, base_url)
            mail.send(order.buyer_email, subject, body)
        # The owner is told through notify_new_order, which picks the channel
        # and records what actually happened. Mailing here too would say it twice.
    except Exception as exc:  # pragma: no cover - defensive
        log.warning("order mail failed for order %s: %s", order.id, exc)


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
    notices = {
        row.order_id: row
        for row in db.scalars(
            select(OrderNotice).where(OrderNotice.order_id.in_([o.id for o in orders]))
        ).all()
    }
    return [_out(order, notices.get(order.id)) for order in orders]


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
    if status == "cancelled" and order.status != "cancelled":
        reason = str(payload.get("cancel_reason") or "").strip()
        if len(reason) < 3:
            raise HTTPException(status_code=400, detail="cancel_reason_required")
        _cancel(db, order)
        db.add(OrderEvent(order_id=order.id, kind="cancelled", reason=reason[:300], by="merchant"))
    else:
        order.status = status
    if "tracking_number" in payload:
        order.tracking_number = str(payload.get("tracking_number") or "")[:80]
        order.carrier = str(payload.get("carrier") or order.carrier or "manual")[:40]
    if payload.get("items") is not None:
        if order.status not in EDITABLE:
            raise HTTPException(status_code=409, detail="order_locked")
        _reprice(db, shop, order, [OrderItemIn(**line) for line in payload["items"]])
    payment_status = payload.get("payment_status")
    if payment_status in ("paid", "rejected", "awaiting_confirmation", "unpaid"):
        order.payment_status = payment_status
    db.commit()
    db.refresh(order)
    return _out(order)


@router.delete("/shops/{slug}/orders/{order_id}", status_code=204)
def delete_order(
    slug: str,
    order_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    """Remove an order the shop no longer wants on record.

    A buyer's name, phone and address live on this row, so a shop owner needs a
    way to take it down. The lines, events, coupon use, notice and any review go
    with it; stock is not touched, because cancelling already returned it.
    """
    shop = get_owned_shop(slug, db, user)
    order = db.get(Order, order_id)
    if order is None or order.shop_id != shop.id:
        raise HTTPException(status_code=404, detail="No such order")
    for model in (OrderEvent, OrderItem, OrderCoupon, OrderNotice, Review):
        db.query(model).filter(model.order_id == order.id).delete(synchronize_session=False)
    db.delete(order)
    db.commit()
    return Response(status_code=204)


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
    kind = images.sniff(content)
    if kind not in {images.JPEG, images.PNG, images.WEBP}:
        raise HTTPException(status_code=415, detail="Upload a JPEG, PNG or WebP image")
    order.payment_proof = content
    order.payment_proof_type = kind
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
