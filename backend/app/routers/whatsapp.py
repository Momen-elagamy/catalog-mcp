"""The WhatsApp webhook: Meta's verification handshake and inbound messages."""

import json

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import whatsapp
from app.config import get_settings
from app.db import get_db
from app.deps import get_current_user, get_owned_shop
from app.models import Order, Shop, User
from app.ratelimit import limit as rate_limit

router = APIRouter(prefix="/api/whatsapp", tags=["whatsapp"])

# The demo page lives on the shop, not under the webhook's prefix: it is the
# buyer-facing simulation of the channel, not a second webhook.
demo_router = APIRouter(tags=["whatsapp"])


@router.get("/webhook", response_class=PlainTextResponse)
def verify(
    mode: str = Query(default="", alias="hub.mode"),
    token: str = Query(default="", alias="hub.verify_token"),
    challenge: str = Query(default="", alias="hub.challenge"),
) -> str:
    """Meta's one-time check that this URL is ours."""
    if mode == "subscribe" and token == get_settings().whatsapp_verify_token:
        return challenge
    raise HTTPException(status_code=403, detail="Verification failed")


@router.post("/webhook")
async def inbound(request: Request, db: Session = Depends(get_db)) -> dict:
    settings = get_settings()
    raw = await request.body()
    signature = request.headers.get("x-hub-signature-256", "")
    if not whatsapp.verify_signature(raw, signature, settings.whatsapp_app_secret):
        # Not from Meta: refuse before a single row is written.
        raise HTTPException(status_code=403, detail="Bad signature")
    try:
        payload = json.loads(raw or b"{}")
    except ValueError:
        raise HTTPException(status_code=400, detail="Body is not JSON")
    base_url = str(request.base_url).rstrip("/")
    handled = 0
    for message in whatsapp.parse_inbound(payload):
        shop = whatsapp.shop_for_phone_number(db, message["phone_number_id"])
        if shop is None:
            continue
        reply, intent = whatsapp.handle_message(db, shop, message["from"], message["text"], base_url)
        whatsapp.send_message(message["from"], reply)
        handled += 1
    return {"received": handled}


@router.get("/status")
def status(
    slug: str = Query(default=""),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """What the owner screen shows: is this shop wired to a number yet, and what is missing.

    The checklist is the real path from the free test number to a live business
    number on Meta's platform. `owner` items need his business documents or his
    account; `config` items are set on this server and can be done for him.

    Owner-only: the verify token used to be readable by anyone who asked, and
    the answer described whichever shop happened to be first in the database.
    """
    settings = get_settings()
    shop = get_owned_shop(slug, db, user) if slug else db.scalar(select(Shop).where(Shop.owner_id == user.id))
    shop_number_set = bool(shop and shop.whatsapp_phone_id)
    token_set = bool(settings.whatsapp_token)
    cloud = whatsapp.provider() == "cloud"

    checklist = [
        {"key": "business_portfolio", "done": cloud, "who": "owner"},
        {"key": "business_verification", "done": cloud, "who": "owner"},
        {"key": "phone_number", "done": shop_number_set, "who": "owner"},
        {"key": "display_name", "done": shop_number_set, "who": "owner"},
        {"key": "payment_method", "done": cloud, "who": "owner"},
        {"key": "templates", "done": bool(settings.whatsapp_template_order), "who": "owner"},
        {"key": "access_token", "done": token_set, "who": "config"},
        {"key": "app_secret", "done": bool(settings.whatsapp_app_secret), "who": "config"},
        {"key": "phone_number_id", "done": shop_number_set, "who": "config"},
        {"key": "webhook", "done": bool(settings.whatsapp_verify_token), "who": "config"},
    ]
    return {
        "provider": whatsapp.provider(),
        "configured": whatsapp.configured(),
        "webhook_path": "/api/whatsapp/webhook",
        "verify_token": settings.whatsapp_verify_token,
        "shop_number_set": shop_number_set,
        "ready": cloud and token_set and shop_number_set and bool(settings.whatsapp_app_secret),
        "checklist": checklist,
        "requires_owner": [item["key"] for item in checklist if item["who"] == "owner" and not item["done"]],
        "requires_config": [item["key"] for item in checklist if item["who"] == "config" and not item["done"]],
    }


# The demo buyer. A placeholder number, not a person: the demo page drives the
# same handle_message the real webhook drives, so what a reviewer clicks through
# is the code that will answer a real message, not a mock of it.
DEMO_SENDER = "200000000000"


class DemoMessageIn(BaseModel):
    text: str = Field(min_length=1, max_length=400)


@demo_router.post("/api/public/shops/{slug}/whatsapp-demo")
def demo_message(
    slug: str, payload: DemoMessageIn, request: Request, db: Session = Depends(get_db)
) -> dict:
    """One turn of the simulated WhatsApp conversation, for the demo page.

    Nothing is sent anywhere: the reply comes back to the page instead of going
    out through the Cloud API. Any order it creates is a real row in the shop's
    order list, flagged as a demo so neither side mistakes it for a sale.
    """
    rate_limit(request, "wa-demo", 60, 3600)
    shop = db.scalar(select(Shop).where(Shop.slug == slug))
    if shop is None:
        raise HTTPException(status_code=404, detail="Shop not found")
    text = payload.text.strip()
    before = db.scalar(select(func.max(Order.id)).where(Order.shop_id == shop.id)) or 0
    # No base URL: the reply comes back to the page, where the order card is
    # the link. A raw tracking URL inside the bubble would only be noise.
    reply, intent = whatsapp.handle_message(db, shop, DEMO_SENDER, text)

    order = None
    for row in db.scalars(select(Order).where(Order.shop_id == shop.id, Order.id > before)).all():
        row.demo = True
        row.buyer_name = "عميل واتساب" if whatsapp.lang_of(text) == "ar" else "WhatsApp buyer"
        row.note = f"عرض تجريبي · {row.note}" if whatsapp.lang_of(text) == "ar" else f"Demo · {row.note}"
        db.add(row)
        order = row
    if order is not None:
        db.commit()
        db.refresh(order)

    return {
        "reply": reply,
        "intent": intent,
        "order": (
            {"id": order.id, "token": order.token, "total": float(order.total)} if order else None
        ),
    }
