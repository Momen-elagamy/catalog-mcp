"""Small, dependency-free product matching used by the MCP tools and the demo chat.

The goal is not clever search: it is that an obvious question ("do you have
sunscreen SPF 50?") finds the product, and a question about something the shop
does not sell ("retinol night cream") comes back empty instead of matching on
the word "cream".
"""

import math
import re

from app.models import Product

_SPLIT = re.compile(r"[^\w\u0600-\u06FF]+")

STOPWORDS = {
    "a", "an", "the", "do", "does", "did", "you", "your", "have", "has", "had", "is", "are", "was",
    "in", "on", "at", "of", "for", "to", "with", "any", "there", "it", "its", "this", "that", "i",
    "we", "me", "my", "can", "could", "would", "how", "much", "many", "what", "which", "price",
    "cost", "costs", "stock", "available", "availability", "shop", "store", "please", "hi", "hello",
    "sell", "selling", "sold", "carry", "got", "get", "need", "want", "looking", "find", "and", "or",
    "هل", "عندكم", "عندك", "فيه", "في", "من", "على", "عن", "ايه", "إيه", "كام", "بكام", "سعر",
    "السعر", "متوفر", "متاح", "موجود", "لو", "سمحت", "عايز", "عاوز", "محتاج", "و",
}


# The catalogue is written in English; buyers here ask in Arabic. One word each.
GLOSSARY = {
    "صن": "sun", "بلوك": "sunscreen", "صنبلوك": "sunscreen", "واقي": "sunscreen",
    "واقية": "sunscreen", "شمس": "sun", "شمسية": "sun", "كريم": "cream",
    "مرطب": "moisturiser", "مرطبات": "moisturiser", "سيروم": "serum", "مصل": "serum",
    "غسول": "wash", "ماسك": "mask", "قناع": "mask", "زيت": "oil", "شامبو": "shampoo",
    "بلسم": "balm", "ماء": "water", "ميسيلار": "micellar", "طين": "clay",
    "صبار": "aloe", "فيتامين": "vitamin", "هيالورونيك": "hyaluronic",
    "نياسيناميد": "niacinamide", "حمض": "acid", "تونر": "toner", "بشرة": "skin",
    "جسم": "body", "وجه": "face", "شفايف": "lip", "شفة": "lip", "مرطبة": "moisturiser",
}


def variants(token: str) -> set[str]:
    """A query word and the catalogue word it stands for, if we know one."""
    out = {token}
    if token in GLOSSARY:
        out.add(GLOSSARY[token])
    if token.startswith("ال") and token[2:] in GLOSSARY:
        out.add(GLOSSARY[token[2:]])
    return out


_AR_PUNCT = re.compile(r"[؟،؛ـ?]")


def tokens(text: str) -> set[str]:
    out: set[str] = set()
    for raw in _SPLIT.split(_AR_PUNCT.sub(" ", (text or "").lower())):
        if not raw or raw in STOPWORDS:
            continue
        out.add(raw)
        if raw.startswith("ال") and len(raw) > 3:  # Arabic definite article
            out.add(raw[2:])
    return out


def _same_word(query_token: str, haystack_token: str) -> bool:
    if query_token == haystack_token:
        return True
    if len(query_token) >= 4 and len(haystack_token) >= 4:
        return query_token[:5] == haystack_token[:5]
    return False


def score(product: Product, query_tokens: set[str]) -> int:
    haystack = tokens(
        " ".join(
            [
                product.name_ar,
                product.name_en,
                product.description_ar,
                product.description_en,
                product.category_ar,
                product.category_en,
                product.sku,
            ]
        )
    )
    matched = 0
    for query_token in query_tokens:
        if any(_same_word(variant, candidate) for variant in variants(query_token) for candidate in haystack):
            matched += 1
    return matched


def name_hits(product: Product, query_tokens: set[str]) -> int:
    """How many of the query's words appear in the product's own name. Used only to rank."""
    name_tokens = tokens(f"{product.name_ar} {product.name_en}")
    hits = 0
    for query_token in query_tokens:
        if any(_same_word(variant, candidate) for variant in variants(query_token) for candidate in name_tokens):
            hits += 1
    return hits


def required_matches(query_tokens: set[str]) -> int:
    """How much of the question a product has to answer to count as a match.

    A one- or two-word question has to be answered in full: "shampoo for kids"
    must not come back with the kids sunscreen just because it matched "kids".
    A longer question may leave one word over.
    """
    count = len(query_tokens)
    if count <= 2:
        return count
    return count - 1


def search(products: list[Product], query: str, limit: int = 5) -> list[Product]:
    query_tokens = tokens(query)
    if not query_tokens:
        return []
    needed = required_matches(query_tokens)
    hits = [(score(p, query_tokens), name_hits(p, query_tokens), p) for p in products]
    hits = [(s, n, p) for s, n, p in hits if s >= needed]
    hits.sort(key=lambda row: (-row[0], -row[1], row[2].name_ar))
    return [p for _, _, p in hits[:limit]]


def best(products: list[Product], name: str) -> Product | None:
    found = search(products, name, limit=1)
    return found[0] if found else None
