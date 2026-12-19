"""Delivery, behind one interface.

A shop sets its own areas and fees, and that is all the demo needs. A real
courier plugs in here later: the order only ever asks for a tracking number and
a carrier name, so Bosta or Mylerz becomes a provider choice, not a rewrite.
"""

import json
import urllib.request

from app.config import get_settings

settings = get_settings()


def provider() -> str:
    return (settings.shipping_provider or "manual").lower()


def configured() -> bool:
    return provider() == "bosta" and bool(settings.bosta_api_key)


def create_shipment(order, shop) -> dict | None:
    """Hand the order to a courier. None means the shop books it by hand."""
    if not configured():
        return None
    payload = json.dumps(
        {
            "type": 10,
            "cod": float(order.total),
            "dropOffAddress": {"city": order.shipping_area_en or order.shipping_area_ar},
            "receiver": {"firstName": order.buyer_name, "phone": order.buyer_phone},
            "businessReference": str(order.id),
        }
    ).encode()
    request = urllib.request.Request(
        "https://api.bosta.co/api/v2/deliveries",
        data=payload,
        headers={"Authorization": settings.bosta_api_key, "Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=20) as response:
        body = json.loads(response.read().decode())
    return {"tracking_number": body.get("data", {}).get("trackingNumber", ""), "carrier": "bosta"}
