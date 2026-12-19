"""The WhatsApp webhook: Meta's verification handshake and inbound messages."""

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
    payload = await request.json()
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
    """What the owner screen shows: is this shop wired to a number yet."""
    shop = db.query(Shop).first()
    return {
        "provider": whatsapp.provider(),
        "configured": whatsapp.configured(),
        "webhook_path": "/api/whatsapp/webhook",
        "verify_token": get_settings().whatsapp_verify_token,
        "shop_number_set": bool(shop and shop.whatsapp_phone_id),
    }
