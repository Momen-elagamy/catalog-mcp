"""The MCP server: the part that makes this a catalogue an AI client can query.

Three tools, all scoped by the shop slug, so one deployment can serve many shops
while each client only ever sees the catalogue it asked for. Every call writes a
Question row, which is what the owner dashboard reads.
"""

from datetime import datetime, timezone

from mcp.server.mcpserver import MCPServer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.answers import pick_alternative
from app.db import SessionLocal
from app.events import hub
from app.matching import best as best_match
from app.matching import search as search_list
from app.models import Product, Question, Shop

mcp_server = MCPServer(
    name="catalog-mcp",
    instructions=(
        "Tools for answering customer questions about a shop's catalogue. "
        "Call search_products with the customer's own words, get_stock to confirm "
        "availability of one item, and get_policy for delivery and payment rules. "
        "Prices are in the shop's own currency. Never invent a product that these "
        "tools do not return."
    ),
)


def _open(shop_slug: str) -> tuple[Session, Shop | None, list[Product]]:
    db = SessionLocal()
    shop = db.scalar(select(Shop).where(Shop.slug == shop_slug))
    products: list[Product] = []
    if shop is not None:
        products = list(
            db.scalars(
                select(Product).where(Product.shop_id == shop.id, Product.active.is_(True)).order_by(Product.name_ar)
            ).all()
        )
    return db, shop, products


def _record(db: Session, shop: Shop, query: str, result: str, product_id: int | None, source: str = "mcp") -> Question:
    from app import question_ai
    from app.matching import normalize

    question = Question(
        shop_id=shop.id,
        query=query[:400],
        query_norm=normalize(query)[:400],
        result=result,
        source=source,
        product_id=product_id,
    )
    db.add(question)
    db.commit()
    db.refresh(question)
    # After the tool has its answer: labelling is the dashboard's problem, not
    # the caller's.
    question_ai.after_answer(question.id)
    return question


def _window_percent(db: Session, shop: Shop) -> int:
    """The discount running right now, so a quoted price is the one being asked."""
    from app.discounts import active_discount

    row = active_discount(db, shop.id)
    return row.percent if row else 0


def _product_dict(shop: Shop, product: Product, percent: int = 0) -> dict:
    from app.discounts import sale_price

    return {
        "name": product.name_ar,
        "name_ar": product.name_ar,
        "name_en": product.name_en,
        "price": float(sale_price(product.price, percent)) if percent else float(product.price),
        "price_was": float(product.price) if percent else None,
        "currency": shop.currency,
        "in_stock": product.stock > 0,
        "stock": product.stock,
        "description": product.description_ar,
        "description_ar": product.description_ar,
        "description_en": product.description_en,
        "category": product.category_ar,
        "category_ar": product.category_ar,
        "category_en": product.category_en,
    }


async def _announce(shop: Shop, question: Question, product_name: str | None) -> None:
    await hub.broadcast(
        shop.slug,
        {
            "type": "question",
            "query": question.query,
            "result": question.result,
            "product": product_name,
            "source": question.source,
            "id": question.id,
            "at": datetime.now(timezone.utc).isoformat(),
        },
    )


@mcp_server.tool()
async def search_products(shop_slug: str, query: str, limit: int = 5) -> dict:
    """Search the shop catalogue with the customer's own words.

    Returns matching products with price, currency and live stock. When everything
    matching has run out, ``alternative`` holds the nearest product the shop does
    have, and the caller should offer that instead of a bare "not available". An
    empty list means the shop does not list anything matching, so do not offer a
    substitute.
    """
    db, shop, products = _open(shop_slug)
    try:
        if shop is None:
            return {"error": "unknown_shop", "shop_slug": shop_slug, "products": []}
        limit = max(1, min(int(limit or 5), 20))
        matches = search_list(products, query, limit=limit)
        ran_out = bool(matches) and all(p.stock <= 0 for p in matches)
        if matches:
            first = matches[0]
            result = "out_of_stock" if ran_out else "answered"
            question = _record(db, shop, query, result, first.id)
            await _announce(shop, question, first.name)
        else:
            question = _record(db, shop, query, "no_match", None)
            await _announce(shop, question, None)
        percent = _window_percent(db, shop)
        alternative = pick_alternative(products, matches) if ran_out else None
        return {
            "shop": shop.name,
            "query": query,
            "count": len(matches),
            "products": [_product_dict(shop, p, percent) for p in matches],
            "alternative": _product_dict(shop, alternative, percent) if alternative else None,
        }
    finally:
        db.close()


@mcp_server.tool()
async def get_stock(shop_slug: str, product_name: str) -> dict:
    """Check whether one named product is in stock right now.

    Use this when the customer names a specific item. Returns the product, its
    price and the exact stock count, or found=false when the shop does not list it.
    """
    db, shop, products = _open(shop_slug)
    try:
        if shop is None:
            return {"error": "unknown_shop", "shop_slug": shop_slug, "found": False}
        product = best_match(products, product_name)
        if product is None:
            question = _record(db, shop, product_name, "no_match", None)
            await _announce(shop, question, None)
            return {"found": False, "shop": shop.name, "query": product_name}
        result = "out_of_stock" if product.stock <= 0 else "answered"
        question = _record(db, shop, product_name, result, product.id)
        await _announce(shop, question, product.name)
        suggestion = pick_alternative(products, [product]) if result == "out_of_stock" else None
        return {
            "found": True,
            "shop": shop.name,
            "product": _product_dict(shop, product, _window_percent(db, shop)),
            "alternative": (
                _product_dict(shop, suggestion, _window_percent(db, shop)) if suggestion else None
            ),
        }
    finally:
        db.close()


@mcp_server.tool()
async def get_policy(shop_slug: str) -> dict:
    """Delivery, payment and contact policy for the shop.

    Use this for questions about delivery areas, delivery time, cash on delivery
    or how to reach the shop.
    """
    db, shop, products = _open(shop_slug)
    try:
        if shop is None:
            return {"error": "unknown_shop", "shop_slug": shop_slug}
        return {
            "shop": shop.name,
            "city": shop.city,
            "currency": shop.currency,
            "contact": shop.contact,
            "policy": shop.policy,
            "product_count": len(products),
            "in_stock_count": sum(1 for p in products if p.stock > 0),
        }
    finally:
        db.close()
