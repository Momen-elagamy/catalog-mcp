"""WhatsApp as a second counter for the same shop.

The Cloud API is spoken to through one small adapter, the same way email is:
nothing in the shop logic knows whether a message really left the building.
With WHATSAPP_PROVIDER=console the reply is logged and the flow is testable
end to end without a Meta app, a business number or a token.
"""

import hashlib
import hmac
import json
import re
import urllib.request
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.answers import answer, is_policy_question, policy_answer
from app.config import get_settings
from app.matching import search
from app.models import Order, OrderItem, Product, Question, Shop
from app.money import label as money_label

ARABIC = re.compile(r"[\u0600-\u06FF]")
ORDER_WORDS = {"اطلب", "أطلب", "عايز", "عاوز", "محتاج", "هات", "order", "buy", "want", "need"}
QUANTITY = re.compile(r"^\s*(\d{1,2})\s*(?:x|×)?\s+(.*)$")


def lang_of(text: str) -> str:
    return "ar" if ARABIC.search(text or "") else "en"


def provider() -> str:
    return (get_settings().whatsapp_provider or "console").lower()


def configured() -> bool:
    settings = get_settings()
    return provider() == "cloud" and bool(settings.whatsapp_token and settings.whatsapp_phone_id)


def send_message(to: str, text: str) -> str:
    """Deliver one reply. Returns the provider that handled it."""
    if not configured():
        print(f"[whatsapp:console] to={to} text={text[:400]}")
        return "console"
    settings = get_settings()
    payload = json.dumps(
        {
            "messaging_product": "whatsapp",
            "to": to,
            "type": "text",
            "text": {"body": text[:4000]},
        }
    ).encode()
    request = urllib.request.Request(
        f"https://graph.facebook.com/v20.0/{settings.whatsapp_phone_id}/messages",
        data=payload,
        headers={
            "Authorization": f"Bearer {settings.whatsapp_token}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=15) as response:
        response.read()
    return "cloud"


def shop_for_phone_number(db: Session, phone_number_id: str) -> Shop | None:
    """Meta tells us which business number was written to; that names the shop."""
    if not phone_number_id:
        return None
    return db.scalar(select(Shop).where(Shop.whatsapp_phone_id == phone_number_id))


def verify_signature(raw: bytes, header: str, secret: str) -> bool:
    """Meta signs every call with the app secret, and a call we cannot verify is
    refused. There is no unsigned path: a public URL that accepts one lets
    anyone place orders in a shop."""
    if not secret or not header or not header.startswith("sha256="):
        return False
    expected = hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, header[len("sha256="):])


def parse_inbound(payload: dict) -> list[dict]:
    """Flatten the Cloud API webhook into the messages we care about."""
    messages: list[dict] = []
    for entry in payload.get("entry", []) or []:
        for change in entry.get("changes", []) or []:
            value = change.get("value", {}) or {}
            phone_number_id = ((value.get("metadata") or {}).get("phone_number_id")) or ""
            for message in value.get("messages", []) or []:
                if message.get("type") != "text":
                    continue
                body = ((message.get("text") or {}).get("body")) or ""
                messages.append(
                    {
                        "from": message.get("from", ""),
                        "text": body.strip(),
                        "phone_number_id": phone_number_id,
                        "message_id": message.get("id", ""),
                    }
                )
    return messages


def zone_in_text(shop: Shop, text: str):
    """The area the buyer named, if they named one. Longest name wins, so a
    district inside a city does not shadow the city."""
    haystack = (text or "").lower()
    best = None
    best_length = 0
    for zone in shop.zones:
        for name in (zone.name_ar, zone.name_en):
            if not name:
                continue
            if name.strip().lower() in haystack and len(name) > best_length:
                best, best_length = zone, len(name)
    return best


# A buyer who was asked which area answers with the area name alone. Keeping the
# request for a few minutes is what turns that answer into the order. The map is
# per process and self-expiring: losing it only means asking again, never
# guessing a fee.
_PENDING: dict[tuple[int, str], tuple[str, float]] = {}
PENDING_TTL = 600


def _remember(db: Session, shop: Shop, sender: str, text: str) -> None:
    import time

    if len(_PENDING) > 500:
        oldest = min(_PENDING, key=lambda key: _PENDING[key][1])
        _PENDING.pop(oldest, None)
    _PENDING[(shop.id, sender)] = (text, time.time() + PENDING_TTL)


def take_pending(shop: Shop, sender: str) -> str:
    """The request this sender was asked to finish, if it is still fresh."""
    import time

    row = _PENDING.get((shop.id, sender))
    if row is None:
        return ""
    text, expires = row
    if expires < time.time():
        _PENDING.pop((shop.id, sender), None)
        return ""
    return text


def area_question(shop: Shop) -> str:
    """Ask which area, listing what the shop actually delivers to."""
    lines = []
    for zone in shop.zones:
        price = "بلا مقابل" if float(zone.fee) == 0 else f"{float(zone.fee):g} {money_label(shop.currency, 'ar')}"
        lines.append(f"• {zone.name_ar} — {price}")
    head = "من أي منطقة؟ اكتب اسم المنطقة مع طلبك:"
    return head + "\n" + "\n".join(lines)


def _order_from_text(
    db: Session, shop: Shop, products: list[Product], text: str, sender: str, zone=None
) -> Order | None:
    """`2 toner` or `اطلب 2 تونر`: the simplest order a buyer can type."""
    cleaned = text
    if zone is not None:
        # The area name is not part of the product the buyer asked for.
        for name in (zone.name_ar, zone.name_en):
            if name:
                cleaned = re.sub(re.escape(name), " ", cleaned, flags=re.IGNORECASE)
    for word in ORDER_WORDS:
        cleaned = re.sub(rf"\b{re.escape(word)}\b", " ", cleaned, flags=re.IGNORECASE)
    quantity = 1
    match = QUANTITY.match(cleaned.strip())
    if match:
        quantity = max(1, min(99, int(match.group(1))))
        cleaned = match.group(2)
    matches = search(products, cleaned.strip(), limit=1)
    if not matches:
        return None
    product = matches[0]
    fee = Decimal(zone.fee) if zone is not None else Decimal("0")
    order = Order(
        shop_id=shop.id,
        buyer_name=f"WhatsApp {sender[-4:]}" if sender else "WhatsApp",
        buyer_phone=sender,
        note="طلب من واتساب" if lang_of(text) == "ar" else "Order from WhatsApp",
        shipping_area_ar=zone.name_ar if zone is not None else "",
        shipping_area_en=zone.name_en if zone is not None else "",
        shipping_fee=fee,
        shipping_days=f"{zone.days_min}-{zone.days_max}" if zone is not None else "",
        total=Decimal(product.price) * quantity + fee,
    )
    order.items = [
        OrderItem(product_id=product.id, name=product.name_ar, price=product.price, quantity=quantity)
    ]
    db.add(order)
    db.commit()
    db.refresh(order)
    return order


def _record_question(db: Session, shop: Shop, text: str, result: str, product_id: int | None) -> None:
    """Keep the question, so the owner's dashboard sees this counter too."""
    from app import question_ai
    from app.matching import normalize

    question = Question(
        shop_id=shop.id,
        query=(text or "")[:400],
        query_norm=normalize(text)[:400],
        result=result,
        source="whatsapp",
        product_id=product_id,
    )
    db.add(question)
    db.commit()
    db.refresh(question)
    question_ai.after_answer(question.id)


def handle_message(db: Session, shop: Shop, sender: str, text: str, base_url: str = "") -> tuple[str, str]:
    """One inbound message in, one reply out. Returns (reply, intent)."""
    lang = lang_of(text)
    products = list(
        db.scalars(select(Product).where(Product.shop_id == shop.id, Product.active.is_(True))).all()
    )
    words = set(re.findall(r"[^\W\d_]+", text.lower()))
    wants_order = bool(words & ORDER_WORDS) or bool(QUANTITY.match(text.strip() or ""))
    if not wants_order:
        # The previous turn asked which area. An answer that names one finishes
        # that request instead of being read as a fresh question.
        waiting = take_pending(shop, sender)
        if waiting and zone_in_text(shop, text) is not None:
            text = f"{waiting} {text}"
            wants_order = True

    if wants_order:
        zone = zone_in_text(shop, text)
        if zone is None and len(shop.zones) == 1:
            # One area means there is nothing to ask: the shop delivers there.
            zone = shop.zones[0]
        if zone is None and len(shop.zones) > 1:
            # Several areas and none named: ask, rather than guess a fee, and
            # keep the request so the answer completes it.
            _remember(db, shop, sender, text)
            return area_question(shop), "ask_area"
        order = _order_from_text(db, shop, products, text, sender, zone)
        if order is not None:
            link = f"{base_url}/shops/{shop.slug}/order/{order.token}" if base_url else ""
            if lang == "ar":
                reply = f"تم تسجيل طلبك رقم {order.id} بمبلغ {float(order.total):g} {money_label(shop.currency, 'ar')}."
                if zone is not None and float(zone.fee) > 0:
                    reply += f" منها {float(zone.fee):g} {money_label(shop.currency, 'ar')} توصيل {zone.name_ar}."
                if link:
                    reply += f" تابع الطلب من هنا: {link}"
            else:
                reply = f"Order {order.id} is in, {float(order.total):g} {money_label(shop.currency, 'en')}."
                if zone is not None and float(zone.fee) > 0:
                    reply += f" including {float(zone.fee):g} delivery to {zone.name_en or zone.name_ar}."
                if link:
                    reply += f" Track it here: {link}"
            return reply, "order"

    if is_policy_question(text):
        _record_question(db, shop, text, "answered", None)
        return policy_answer(shop, lang), "policy"

    matches = search(products, text, limit=3)
    from app.discounts import active_discount

    window = active_discount(db, shop.id)
    reply, result = answer(shop, matches, text, lang, window.percent if window else 0, catalog=products)
    # This channel used to answer and forget, so a whole counter was invisible
    # on the dashboard. Every question is kept now.
    _record_question(db, shop, text, result, matches[0].id if matches else None)
    return reply, "answer"
