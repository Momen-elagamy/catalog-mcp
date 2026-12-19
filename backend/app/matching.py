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


def tokens(text: str) -> set[str]:
    out: set[str] = set()
    for raw in _SPLIT.split((text or "").lower()):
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
    haystack = tokens(" ".join([product.name, product.description, product.category, product.sku]))
    matched = 0
    for query_token in query_tokens:
        if any(_same_word(query_token, candidate) for candidate in haystack):
            matched += 1
    return matched


def required_matches(query_tokens: set[str]) -> int:
    return max(1, math.ceil(len(query_tokens) / 2))


def search(products: list[Product], query: str, limit: int = 5) -> list[Product]:
    query_tokens = tokens(query)
    if not query_tokens:
        return []
    needed = required_matches(query_tokens)
    hits = [(score(p, query_tokens), p) for p in products]
    hits = [(s, p) for s, p in hits if s >= needed]
    hits.sort(key=lambda pair: (-pair[0], pair[1].name))
    return [p for _, p in hits[:limit]]


def best(products: list[Product], name: str) -> Product | None:
    found = search(products, name, limit=1)
    return found[0] if found else None
