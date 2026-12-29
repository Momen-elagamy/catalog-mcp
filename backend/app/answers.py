"""Turn a matched product list, or the shop policy, into one sentence a customer would accept."""

import re

from app.matching import score as match_score, tokens as match_tokens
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


def _same_category(one: Product, other: Product) -> bool:
    """Two products on the same shelf of the shop."""
    english = (one.category_en or "").strip().lower()
    if english and (other.category_en or "").strip().lower() == english:
        return True
    arabic = (one.category_ar or "").strip()
    return bool(arabic) and (other.category_ar or "").strip() == arabic


def pick_alternative(catalog: list[Product], products: list[Product]) -> Product | None:
    """The nearest thing the shop does have, when what was asked for has run out.

    The catalogue is the only source: nothing is invented, and a shop with
    nothing left in stock gets no suggestion at all. The order is the same
    category first, then the product sharing the most words with the one that
    ran out, then the closest price, so the suggestion is a real substitute and
    not the cheapest thing on the shelf.
    """
    if not products:
        return None
    wanted = products[0]
    asked = {id(product) for product in products}
    taken = {product.id for product in products if product.id is not None}
    pool = [
        product
        for product in catalog
        if id(product) not in asked
        and (product.id is None or product.id not in taken)
        and product.stock > 0
        and getattr(product, "active", True)
    ]
    if not pool:
        return None
    about = match_tokens(
        f"{wanted.name_ar} {wanted.name_en} {wanted.category_ar} {wanted.category_en}"
    )

    def rank(product: Product) -> tuple:
        return (
            0 if _same_category(product, wanted) else 1,
            -match_score(product, about),
            abs(float(product.price) - float(wanted.price)),
            product.name_ar,
        )

    return sorted(pool, key=rank)[0]


def alternative_line(shop: Shop, product: Product, lang: str = "en", percent: int = 0) -> str:
    """One sentence offering the substitute, in the buyer's language."""
    price = price_line(shop, product, lang, percent)
    if lang == "ar":
        return f"أقرب بديل متوفر: {product.name_ar} بسعر {price}."
    return f"The closest thing in stock: {product.name_for('en')} for {price}."


def answer(
    shop: Shop,
    products: list[Product],
    question: str,
    lang: str = "en",
    percent: int = 0,
    catalog: list[Product] | None = None,
) -> tuple[str, str]:
    """Return (answer, result) where result is answered | out_of_stock | no_match.

    ``catalog`` is everything the shop sells. When it is given, a product that
    has run out is answered with the nearest alternative the shop does have, so
    the buyer is not left at "not available".
    """
    if lang == "ar":
        return _answer_ar(shop, products, question, percent, catalog)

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
        text = (
            f"{sname} has {product.name_for('en')} for {price_line(shop, product, 'en', percent)}, "
            f"but it is out of stock right now."
        )
        alternative = pick_alternative(catalog or [], products)
        if alternative is not None:
            text += " " + alternative_line(shop, alternative, "en", percent)
        return text, "out_of_stock"

    product = in_stock[0]
    text = (
        f"Yes, {sname} has {product.name_for('en')} for {price_line(shop, product, 'en', percent)} "
        "and it's in stock."
    )
    if len(in_stock) > 1:
        text += f" Also available: {', '.join(p.name_for('en') for p in in_stock[1:3])}."
    return text, "answered"


def _answer_ar(
    shop: Shop,
    products: list[Product],
    question: str,
    percent: int = 0,
    catalog: list[Product] | None = None,
) -> tuple[str, str]:
    """The same three outcomes, said the way a buyer here would hear them."""
    if not products:
        base = f"لا يوجد في {shop.name} منتج بهذا الاسم حاليًا."
        if shop.contact:
            base += f" للتواصل: {shop.contact}."
        return base, "no_match"

    in_stock = [p for p in products if p.stock > 0]
    if not in_stock:
        product = products[0]
        text = (
            f"يوفّر {shop.name} {product.name} بسعر {price_line(shop, product, 'ar', percent)}، "
            "لكنه غير متوفر في المخزون حاليًا."
        )
        alternative = pick_alternative(catalog or [], products)
        if alternative is not None:
            text += " " + alternative_line(shop, alternative, "ar", percent)
        return text, "out_of_stock"

    product = in_stock[0]
    text = (
        f"نعم، يتوفر في {shop.name} {product.name} بسعر {price_line(shop, product, 'ar', percent)}، "
        "وهو متاح للطلب."
    )
    if len(in_stock) > 1:
        text += f" ويتوفر أيضًا: {', '.join(p.name_ar for p in in_stock[1:3])}."
    return text, "answered"
