"""What the checkout may offer, and the provider's confirmation callback."""

import logging
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import payments
from app.db import get_db
from app.models import Order, Shop

log = logging.getLogger("catalog.payments")

router = APIRouter(tags=["payments"])


@router.get("/api/payments/status")
def status() -> dict:
    return {"provider": payments.provider(), "configured": payments.configured(), "methods": payments.methods()}


@router.post("/api/public/shops/{slug}/orders/{token}/pay")
def pay(slug: str, token: str, request: Request, db: Session = Depends(get_db)) -> dict:
    """Send the buyer to the provider's page for an order that already exists."""
    shop = db.scalar(select(Shop).where(Shop.slug == slug))
    if shop is None:
        raise HTTPException(status_code=404, detail="Shop not found")
    order = db.scalar(select(Order).where(Order.shop_id == shop.id, Order.token == token))
    if order is None:
        raise HTTPException(status_code=404, detail="No such order")
    back = f"{str(request.base_url).rstrip('/')}/shops/{shop.slug}/order/{order.token}"
    url = payments.start_card_payment(
        order, shop, {"name": order.buyer_name, "phone": order.buyer_phone, "email": order.buyer_email}, back
    )
    if url is None:
        raise HTTPException(status_code=409, detail="This shop does not take card payments yet")
    return {"redirect_url": url}


@router.post("/api/payments/paymob/webhook")
async def paymob_webhook(request: Request, db: Session = Depends(get_db)) -> dict:
    payload = await request.json()
    # The signature rides on the query string, not in the body.
    verified = payments.verify_webhook(payload, request.query_params.get("hmac", ""))
    if verified is None:
        raise HTTPException(status_code=403, detail="Bad signature")
    merchant_order_id, paid = verified
    order = db.get(Order, int(merchant_order_id)) if merchant_order_id.isdigit() else None
    if order is None:
        raise HTTPException(status_code=404, detail="No such order")
    obj = payload.get("obj") or {}
    if not paid:
        order.payment_status = "failed"
    elif order.payment_status != "paid":
        # The callback has to describe this order's money: a valid signature over
        # a different amount is a payment for something else.
        paid_cents = obj.get("amount_cents")
        expected = int(Decimal(order.total) * 100)
        try:
            matches_amount = int(paid_cents) == expected
        except (TypeError, ValueError):
            matches_amount = False
        if not matches_amount:
            log.warning(
                "paymob callback for order %s said %s cents, order total is %s",
                order.id,
                paid_cents,
                expected,
            )
            return {"ok": True, "ignored": "amount_mismatch"}
        # A repeated callback must not push a paid order back through the states.
        order.payment_status = "paid"
        order.payment_reference = str(obj.get("id", ""))[:80] or order.payment_reference
        if order.status == "new":
            order.status = "preparing"
    db.commit()
    return {"ok": True}
