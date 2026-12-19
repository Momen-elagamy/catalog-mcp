from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import JSONResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.answers import answer as build_answer, is_policy_question, policy_answer
from app.cache import read_catalog, write_catalog
from app.db import get_db
from app.events import hub
from app.matching import search
from app.models import Product, Question, Shop
from app.schemas import AskIn, AskOut

router = APIRouter(tags=["catalog"])


def _shop_or_404(db: Session, slug: str) -> Shop:
    shop = db.scalar(select(Shop).where(Shop.slug == slug))
    if shop is None:
        raise HTTPException(status_code=404, detail="Shop not found")
    return shop


@router.get("/shops/{slug}/catalog.json")
def catalog_json(slug: str, db: Session = Depends(get_db)) -> JSONResponse:
    """The public, machine-readable catalogue. No auth: this is what an AI client reads."""
    payload = read_catalog(slug)
    if payload is None:
        shop = _shop_or_404(db, slug)
        payload = write_catalog(db, shop)
    return JSONResponse(payload, headers={"Cache-Control": "public, max-age=30"})


@router.post("/shops/{slug}/ask", response_model=AskOut)
async def ask(slug: str, payload: AskIn, db: Session = Depends(get_db)) -> AskOut:
    """Demo chat: the same matching the MCP tools use, answered in one sentence."""
    shop = _shop_or_404(db, slug)
    products = list(
        db.scalars(select(Product).where(Product.shop_id == shop.id, Product.active.is_(True))).all()
    )
    if is_policy_question(payload.question):
        matches = []
        text, result = policy_answer(shop), "answered"
    else:
        matches = search(products, payload.question, limit=3)
        text, result = build_answer(shop, matches, payload.question)
    question = Question(
        shop_id=shop.id,
        query=payload.question[:400],
        result=result,
        source="demo_chat",
        product_id=matches[0].id if matches else None,
    )
    db.add(question)
    db.commit()
    db.refresh(question)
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
        matched=[
            {
                "name": p.name,
                "price": float(p.price),
                "currency": shop.currency,
                "in_stock": p.stock > 0,
                "stock": p.stock,
            }
            for p in matches
        ],
    )
