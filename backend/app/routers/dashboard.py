from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import mail, notify, whatsapp
from app.db import get_db
from app.deps import get_current_user, get_owned_shop
from app.events import hub
from app import question_ai
from app.models import Product, Question, User

router = APIRouter(tags=["dashboard"])


@router.get("/shops/{slug}/dashboard")
def dashboard(
    slug: str,
    days: int = Query(default=7, ge=1, le=90),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    shop = get_owned_shop(slug, db, user)
    settings_row = notify.shop_alert(db, shop.id)
    since = datetime.now(timezone.utc) - timedelta(days=days)

    # Totals come from the database, not from the rows this page happens to
    # read: a busy week must not lose its older questions to a page limit.
    totals = {"questions": 0, "answered": 0, "no_match": 0, "out_of_stock": 0}
    for result, count in db.execute(
        select(Question.result, func.count())
        .where(Question.shop_id == shop.id, Question.created_at >= since)
        .group_by(Question.result)
    ).all():
        totals["questions"] += int(count)
        if result in totals:
            totals[result] += int(count)

    window = list(
        db.scalars(
            select(Question)
            .where(Question.shop_id == shop.id, Question.created_at >= since)
            .order_by(Question.created_at.desc())
        ).all()
    )

    # One entry per thing asked about, not per wording: the product the
    # catalogue matched, else the product the model named, else the question's
    # own words with their spelling flattened.
    grouped: dict[str, dict] = {}
    for question in window:  # newest first, so the first wording seen is the latest
        key = question_ai.group_key(question)
        entry = grouped.get(key)
        if entry is None:
            entry = grouped[key] = {
                "query": question.query.strip(),
                "count": 0,
                "last_asked": question.created_at,
                "results": [],
                # Every wording behind the one row, newest first: opening the
                # group must show what people actually typed, not a summary.
                "questions": [],
            }
        entry["count"] += 1
        entry["results"].append(question.result)
        entry["questions"].append(
            {
                "id": question.id,
                "query": question.query.strip(),
                "result": question.result,
                "source": question.source,
                "created_at": question.created_at,
            }
        )

    ordered = sorted(grouped.values(), key=lambda item: (-item["count"], item["query"]))
    def public(item: dict) -> dict:
        return {
            "query": item["query"],
            "count": item["count"],
            "last_asked": item["last_asked"],
            "questions": item["questions"][:20],
        }

    top_questions = [public(item) for item in ordered[:8]]
    not_in_catalog = [
        public(item) for item in ordered if all(result == "no_match" for result in item["results"])
    ][:8]

    out_of_stock = list(
        db.scalars(
            select(Product)
            .where(Product.shop_id == shop.id, Product.stock <= 0, Product.active.is_(True))
            .order_by(Product.name_ar)
            .limit(10)
        ).all()
    )
    asked_ids = {q.product_id for q in window if q.result == "out_of_stock"}

    return {
        "shop": {
            "slug": shop.slug,
            "name": shop.name_ar,
            "name_ar": shop.name_ar,
            "name_en": shop.name_en,
            "currency": shop.currency,
        },
        "window_days": days,
        "totals": totals,
        "top_questions": top_questions,
        "not_in_catalog": not_in_catalog,
        "ran_out": [
            {
                "id": p.id,
                "name": p.name_ar,
                "name_ar": p.name_ar,
                "name_en": p.name_en,
                "price": float(p.price),
                "asked": p.id in asked_ids,
            }
            for p in out_of_stock
        ],
        "recent": [
            {
                "id": q.id,
                "query": q.query,
                "result": q.result,
                "source": q.source,
                "created_at": q.created_at,
            }
            for q in window[:15]
        ],
        "live_viewers": hub.count(shop.slug),
        # What is running low, and how the owner would actually be told about an
        # order. The interface says which of these is real, not which is meant.
        "alerts": {
            "low_stock": notify.low_stock(db, shop),
            "threshold": settings_row.low_stock_threshold,
            "owner_phone": settings_row.owner_phone,
            "whatsapp_ready": whatsapp.configured(),
            "email_ready": mail.status().configured,
            "email_to": (db.get(User, shop.owner_id).email if db.get(User, shop.owner_id) else ""),
        },
    }


@router.get("/mail/status")
def mail_status(user: User = Depends(get_current_user)) -> dict:
    """Whether transactional mail can actually leave, and what is missing.

    The dashboard shows this so a missing key is visible, never a silent drop.
    """
    state = mail.status()
    return {
        "provider": state.provider,
        "configured": state.configured,
        "missing": state.missing,
        "last_error": state.last_error,
        "recent": mail.OUTBOX[-5:],
    }
