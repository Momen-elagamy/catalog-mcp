"""Telling the owner an order came in, and saying plainly what happened.

The order is placed whether or not a message leaves: the dashboard badge is
always there. What this module adds is a record of which channel was used, so
the interface can say "sent on WhatsApp" or "nothing was sent, there is no
number and no mail" instead of implying a message went out.
"""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app import mail, whatsapp
from app.models import Order, OrderNotice, Product, Shop, ShopAlert, User
from app.money import label as money_label


def shop_alert(db: Session, shop_id: int) -> ShopAlert:
    """The shop's notification settings, created with the defaults on first read."""
    row = db.get(ShopAlert, shop_id)
    if row is None:
        row = ShopAlert(shop_id=shop_id, owner_phone="", low_stock_threshold=3)
        db.add(row)
        db.commit()
        db.refresh(row)
    return row


def delivery_address_line(order: Order) -> str:
    """The address on one line, for a message or a label.

    Only the parts that were filled in are joined, so an address without a
    floor or an apartment still reads as a sentence rather than a row of commas.
    """
    parts = [
        order.addr_governorate,
        order.addr_city,
        order.addr_area,
        order.addr_street,
        f"عمارة {order.addr_building}" if order.addr_building else "",
        f"دور {order.addr_floor}" if order.addr_floor else "",
        f"شقة {order.addr_apartment}" if order.addr_apartment else "",
    ]
    line = "، ".join(part.strip() for part in parts if part and part.strip())
    if order.addr_landmark:
        line = f"{line} — {order.addr_landmark.strip()}" if line else order.addr_landmark.strip()
    return line


def _owner_text(shop: Shop, order: Order, lang: str) -> str:
    money = money_label(shop.currency, lang)
    lines = [
        f"طلب جديد #{order.id} في {shop.name_for(lang)}",
        f"{order.buyer_name} — {order.buyer_phone}",
    ]
    for item in order.items:
        lines.append(f"{item.quantity} × {item.name}")
    lines.append(f"الإجمالي: {float(order.total):g} {money}")
    if order.coupon_row is not None:
        lines.append(f"كود {order.coupon_row.code}: خصم {float(order.coupon_row.discount):g} {money}")
    if order.shipping_area_ar:
        lines.append(f"التوصيل: {order.shipping_area_ar}")
    address = delivery_address_line(order)
    if address:
        lines.append(f"العنوان: {address}")
    return "\n".join(lines)


def notify_new_order(db: Session, shop: Shop, order: Order, base_url: str = "") -> OrderNotice:
    """WhatsApp first when a number is set, then the owner's email, then the dashboard."""
    settings_row = shop_alert(db, shop.id)
    owner = db.get(User, shop.owner_id)
    lang = "en" if (shop.default_lang or "ar") == "en" else "ar"
    notice: OrderNotice

    if settings_row.owner_phone:
        try:
            provider = whatsapp.send_message(settings_row.owner_phone, _owner_text(shop, order, lang))
            # The console provider prints the message instead of sending it, so
            # the record says what really happened rather than claiming a send.
            sent = provider != "console"
            notice = OrderNotice(
                order_id=order.id,
                channel="whatsapp",
                sent=sent,
                detail=(
                    "أُرسل على واتساب"
                    if sent
                    else "واتساب في وضع التجربة: لم تُرسل رسالة حقيقية"
                ),
            )
            db.add(notice)
            db.commit()
            return notice
        except Exception as exc:  # pragma: no cover - network path
            notice = OrderNotice(
                order_id=order.id, channel="whatsapp", sent=False, detail=f"تعذر إرسال واتساب: {exc}"[:200]
            )
            db.add(notice)
            db.commit()
            return notice

    if owner is not None and owner.email:
        try:
            subject, body = mail.order_owner(shop, order, lang, base_url)
            provider = mail.send(owner.email, subject, body)
            sent = provider not in ("console", "none", "")
            notice = OrderNotice(
                order_id=order.id,
                channel="email",
                sent=sent,
                detail="أُرسل بالبريد إلى مالك المتجر" if sent else "البريد في وضع التجربة: لم تُرسل رسالة حقيقية",
            )
            db.add(notice)
            db.commit()
            return notice
        except Exception as exc:  # pragma: no cover - network path
            notice = OrderNotice(
                order_id=order.id, channel="email", sent=False, detail=f"تعذر إرسال البريد: {exc}"[:200]
            )
            db.add(notice)
            db.commit()
            return notice

    notice = OrderNotice(
        order_id=order.id,
        channel="dashboard",
        sent=False,
        detail="لا رقم واتساب ولا بريد: التنبيه هنا في لوحة المتجر",
    )
    db.add(notice)
    db.commit()
    return notice


def notice_for(db: Session, order_id: int) -> OrderNotice | None:
    return db.get(OrderNotice, order_id)


def low_stock(db: Session, shop: Shop, limit: int = 20) -> list[dict]:
    """Every active product at or below its line, with the line it crossed."""
    from app.models import ProductAlert

    default_line = shop_alert(db, shop.id).low_stock_threshold
    overrides = {
        row.product_id: row.threshold
        for row in db.scalars(select(ProductAlert).where(ProductAlert.shop_id == shop.id)).all()
    }
    rows = db.scalars(
        select(Product)
        .where(Product.shop_id == shop.id, Product.active.is_(True), Product.stock > 0)
        .order_by(Product.stock, Product.name_ar)
    ).all()
    out = []
    for product in rows:
        line = overrides.get(product.id, default_line)
        if product.stock <= line:
            out.append(
                {
                    "id": product.id,
                    "name": product.name_ar,
                    "name_ar": product.name_ar,
                    "name_en": product.name_en,
                    "stock": product.stock,
                    "threshold": line,
                }
            )
    return out[:limit]
