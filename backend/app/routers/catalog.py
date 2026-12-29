import re

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.answers import (
    answer as build_answer,
    is_policy_question,
    pick_alternative,
    policy_answer,
)
from app.cache import read_catalog, write_catalog
from app.db import get_db
from app.events import hub
from app.matching import normalize, search
from app import question_ai
from app.ratelimit import limit as rate_limit
from app.models import Product, ProductImage, Question, Shop
from app.schemas import AskIn, AskOut

router = APIRouter(tags=["catalog"])

ARABIC = re.compile(r"[\u0600-\u06FF]")


def _lang(question: str, requested: str) -> str:
    """A buyer is answered in the language they typed in unless the client says otherwise."""
    if requested in ("ar", "en"):
        return requested
    return "ar" if ARABIC.search(question or "") else "en"


def _shop_or_404(db: Session, slug: str) -> Shop:
    shop = db.scalar(select(Shop).where(Shop.slug == slug))
    if shop is None:
        raise HTTPException(status_code=404, detail="Shop not found")
    return shop


@router.get("/api/public/stats")
def public_stats(db: Session = Depends(get_db)) -> dict:
    """Real counts from this database. Nothing here is illustrative."""
    from sqlalchemy import func

    from app.models import Order, Question

    return {
        "shops": int(db.scalar(select(func.count(Shop.id))) or 0),
        "products": int(db.scalar(select(func.count(Product.id))) or 0),
        "orders": int(db.scalar(select(func.count(Order.id))) or 0),
        "answers": int(db.scalar(select(func.count(Question.id))) or 0),
    }


@router.get("/shops/{slug}/catalog.json")
def catalog_json(slug: str, db: Session = Depends(get_db)) -> JSONResponse:
    """The public, machine-readable catalogue. No auth: this is what an AI client reads."""
    payload = read_catalog(slug)
    if payload is None:
        shop = _shop_or_404(db, slug)
        payload = write_catalog(db, shop)
    return JSONResponse(payload, headers={"Cache-Control": "public, max-age=30"})


@router.get("/shops/{slug}/products/{product_id}/image")
def product_image(slug: str, product_id: int, db: Session = Depends(get_db)) -> Response:
    """The photo itself. Public, like the page it appears on."""
    shop = _shop_or_404(db, slug)
    product = db.get(Product, product_id)
    if product is None or product.shop_id != shop.id or not product.image_data:
        raise HTTPException(status_code=404, detail="No photo for that product")
    return Response(
        content=product.image_data,
        media_type=product.image_type or "image/jpeg",
        headers={"Cache-Control": "public, max-age=300"},
    )


@router.get("/shops/{slug}/products/{product_id}/images/{image_id}")
def product_gallery_image(slug: str, product_id: int, image_id: int, db: Session = Depends(get_db)) -> Response:
    """One photo from a product's gallery. Public, like the page it sits on."""
    shop = _shop_or_404(db, slug)
    product = db.get(Product, product_id)
    if product is None or product.shop_id != shop.id:
        raise HTTPException(status_code=404, detail="No photo for that product")
    image = db.scalar(
        select(ProductImage).where(ProductImage.id == image_id, ProductImage.product_id == product.id)
    )
    if image is None:
        raise HTTPException(status_code=404, detail="No photo for that product")
    return Response(
        content=image.data,
        media_type=image.content_type or "image/jpeg",
        headers={"Cache-Control": "public, max-age=300"},
    )


@router.get("/shops/{slug}/logo")
def shop_logo(slug: str, db: Session = Depends(get_db)) -> Response:
    """The store's own logo, public like the page it sits on."""
    shop = _shop_or_404(db, slug)
    branding = shop.branding
    if branding is None or not branding.logo_data:
        raise HTTPException(status_code=404, detail="No logo for that shop")
    return Response(
        content=branding.logo_data,
        media_type=branding.logo_type or "image/png",
        headers={"Cache-Control": "public, max-age=60"},
    )


@router.post("/shops/{slug}/ask", response_model=AskOut)
async def ask(slug: str, payload: AskIn, request: Request, db: Session = Depends(get_db)) -> AskOut:
    """Demo chat: the same matching the MCP tools use, answered in one sentence."""
    rate_limit(request, "ask", 60, 3600)
    shop = _shop_or_404(db, slug)
    products = list(
        db.scalars(select(Product).where(Product.shop_id == shop.id, Product.active.is_(True))).all()
    )
    lang = _lang(payload.question, payload.lang)
    if is_policy_question(payload.question):
        matches = []
        text, result = policy_answer(shop, lang), "answered"
    else:
        matches = search(products, payload.question, limit=3)
        from app.discounts import active_discount

        window = active_discount(db, shop.id)
        text, result = build_answer(
            shop, matches, payload.question, lang, window.percent if window else 0, catalog=products
        )
    # The suggestion the buyer was given, so the page can show the product itself
    # and not only a sentence about it.
    suggestion = pick_alternative(products, matches) if result == "out_of_stock" else None
    question = Question(
        shop_id=shop.id,
        query=payload.question[:400],
        query_norm=normalize(payload.question)[:400],
        result=result,
        source="demo_chat",
        product_id=matches[0].id if matches else None,
    )
    db.add(question)
    db.commit()
    db.refresh(question)
    # The buyer has the answer already; naming the product it was about is
    # for the owner's dashboard and never delays this response.
    question_ai.after_answer(question.id)
    await hub.broadcast(
        shop.slug,
        {
            "type": "question",
            "query": question.query,
            "result": question.result,
            "product": matches[0].name if matches else None,
            "source": "demo_chat",
            "id": question.id,
        },
    )
    return AskOut(
        answer=text,
        result=result,
        alternative=(
            {
                "id": suggestion.id,
                "name_ar": suggestion.name_ar,
                "name_en": suggestion.name_en,
                "price": float(suggestion.price),
                "currency": shop.currency,
                "category_ar": suggestion.category_ar,
                "category_en": suggestion.category_en,
                "has_image": suggestion.has_image,
                "stock": suggestion.stock,
            }
            if suggestion is not None
            else None
        ),
        matched=[
            {
                "name": p.name_ar,
                "name_ar": p.name_ar,
                "name_en": p.name_en,
                "price": float(p.price),
                "currency": shop.currency,
                "in_stock": p.stock > 0,
                "stock": p.stock,
            }
            for p in matches
        ],
    )
