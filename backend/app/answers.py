"""Turn a matched product list, or the shop policy, into one sentence a customer would accept."""

import re

from app.models import Product, Shop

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
        return f"{shop.name}: {shop.policy}{contact}"
    contact = f" Contact: {shop.contact}." if shop.contact else ""
    return f"{shop.name}: {shop.policy}{contact}"


def price_line(shop: Shop, product: Product) -> str:
    return f"{float(product.price):g} {shop.currency}"


def answer(shop: Shop, products: list[Product], question: str, lang: str = "en") -> tuple[str, str]:
    """Return (answer, result) where result is answered | out_of_stock | no_match."""
    if lang == "ar":
        return _answer_ar(shop, products, question)
    if not products:
        return (
            f"{shop.name} doesn't list anything matching \"{question}\" yet. "
            f"The shop can be reached on {shop.contact}." if shop.contact else
            f"{shop.name} doesn't list anything matching \"{question}\" yet.",
            "no_match",
        )

    in_stock = [p for p in products if p.stock > 0]
    if not in_stock:
        product = products[0]
        return (
            f"{shop.name} has {product.name} for {price_line(shop, product)}, "
            f"but it is out of stock right now.",
            "out_of_stock",
        )

    product = in_stock[0]
    extra = ""
    if len(in_stock) > 1:
        extra = f" Also available: {', '.join(p.name for p in in_stock[1:3])}."
    return (
        f"Yes, {shop.name} has {product.name} for {price_line(shop, product)} and it's in stock.",
        "answered",
    ) if not extra else (
        f"Yes, {shop.name} has {product.name} for {price_line(shop, product)} and it's in stock.{extra}",
        "answered",
    )


def _answer_ar(shop: Shop, products: list[Product], question: str) -> tuple[str, str]:
    """The same three outcomes, said the way a buyer here would hear them."""
    if not products:
        base = f"{shop.name} مش لاقي حاجة بالاسم ده دلوقتي."
        if shop.contact:
            base += f" تقدر تكلمنا على {shop.contact}."
        return base, "no_match"

    in_stock = [p for p in products if p.stock > 0]
    if not in_stock:
        product = products[0]
        return (
            f"{shop.name} عندها {product.name} بـ {price_line(shop, product)}، بس خلص من المخزن دلوقتي.",
            "out_of_stock",
        )

    product = in_stock[0]
    text = f"أيوه، {shop.name} عندها {product.name} بـ {price_line(shop, product)} ومتوفر."
    if len(in_stock) > 1:
        text += f" وكمان متوفر: {', '.join(p.name for p in in_stock[1:3])}."
    return text, "answered"
