"""Turn a matched product list, or the shop policy, into one sentence a customer would accept."""

import re

from app.models import Product, Shop
from app.money import label as money_label

POLICY_WORDS = {
    "deliver", "delivery", "delivers", "ship", "shipping", "return", "returns", "refund", "exchange",
    "pay", "payment", "cash", "cod", "open", "opening", "close", "closing", "hours", "contact",
    "whatsapp", "phone", "number", "address", "location", "branch",
    "توصيل", "التوصيل", "توصلون", "بتوصلوا", "الشحن", "شحن", "تشحنون", "ارجاع", "استرجاع",
    "الاسترجاع", "استبدال", "الدفع", "كاش", "مواعيد", "العنوان", "رقم", "فرع", "الطلبات",
}


def is_policy_question(question: str) -> bool:
    words = {w for w in re.split(r"[^\w\u0600-\u06FF]+", (question or "").lower()) if w}
    return bool(words & POLICY_WORDS)


def policy_answer(shop: Shop, lang: str = "en") -> str:
    if lang == "ar":
        contact = f" للتواصل: {shop.contact}." if shop.contact else ""
        return f"{shop.name_ar}: {shop.policy}{contact}"
    contact = f" Contact: {shop.contact_en or shop.contact}." if (shop.contact_en or shop.contact) else ""
    return f"{shop.name_for('en')}: {shop.policy_en or shop.policy}{contact}"


def price_line(shop: Shop, product: Product, lang: str = "en", percent: int = 0) -> str:
    """The price the shop is asking right now, discount window included."""
    from app.discounts import sale_price

    price = sale_price(product.price, percent) if percent else product.price
    return f"{float(price):g} {money_label(shop.currency, lang)}"


def answer(
    shop: Shop, products: list[Product], question: str, lang: str = "en", percent: int = 0
) -> tuple[str, str]:
    """Return (answer, result) where result is answered | out_of_stock | no_match."""
    if lang == "ar":
        return _answer_ar(shop, products, question, percent)

    # Content is bilingual, so an English question is answered with the English side of it.
    sname = shop.name_for("en")
    if not products:
        base = f'{sname} doesn\'t list anything matching "{question}" yet.'
        if shop.contact:
            base += f" The shop can be reached on {shop.contact}."
        return base, "no_match"

    in_stock = [p for p in products if p.stock > 0]
    if not in_stock:
        product = products[0]
        return (
            f"{sname} has {product.name_for('en')} for {price_line(shop, product, 'en', percent)}, "
            f"but it is out of stock right now.",
            "out_of_stock",
        )

    product = in_stock[0]
    text = (
        f"Yes, {sname} has {product.name_for('en')} for {price_line(shop, product, 'en', percent)} "
        "and it's in stock."
    )
    if len(in_stock) > 1:
        text += f" Also available: {', '.join(p.name_for('en') for p in in_stock[1:3])}."
    return text, "answered"


def _answer_ar(shop: Shop, products: list[Product], question: str, percent: int = 0) -> tuple[str, str]:
    """The same three outcomes, said the way a buyer here would hear them."""
    if not products:
        base = f"لا يوجد في {shop.name} منتج بهذا الاسم حاليًا."
        if shop.contact:
            base += f" للتواصل: {shop.contact}."
        return base, "no_match"

    in_stock = [p for p in products if p.stock > 0]
    if not in_stock:
        product = products[0]
        return (
            f"يوفّر {shop.name} {product.name} بسعر {price_line(shop, product, 'ar', percent)}، "
            "لكنه غير متوفر في المخزون حاليًا.",
            "out_of_stock",
        )

    product = in_stock[0]
    text = (
        f"نعم، يتوفر في {shop.name} {product.name} بسعر {price_line(shop, product, 'ar', percent)}، "
        "وهو متاح للطلب."
    )
    if len(in_stock) > 1:
        text += f" ويتوفر أيضًا: {', '.join(p.name_ar for p in in_stock[1:3])}."
    return text, "answered"
