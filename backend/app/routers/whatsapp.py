"""The WhatsApp webhook: Meta's verification handshake and inbound messages."""

import json

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import PlainTextResponse
from sqlalchemy.orm import Session

from app import whatsapp
from app.config import get_settings
from app.db import get_db
from app.models import Shop

router = APIRouter(prefix="/api/whatsapp", tags=["whatsapp"])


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
def status(db: Session = Depends(get_db)) -> dict:
    """What the owner screen shows: is this shop wired to a number yet, and what is missing.

    The checklist is the real path from the free test number to a live business
    number on Meta's platform. `owner` items need his business documents or his
    account; `config` items are set on this server and can be done for him.
    """
    settings = get_settings()
    shop = db.query(Shop).first()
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
