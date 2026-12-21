"""Card payments, behind one interface.

Cash on delivery always works. A card provider switches on when its keys exist,
so the checkout, the order and the dashboard never depend on which provider a
shop happens to have. Paymob is implemented because it is the one that works in
Egypt without a foreign company: it needs a merchant account, an integration id
and an iframe id, and until those exist `configured()` is false and the shop
simply offers cash on delivery.
"""

import hashlib
import hmac
import json
import urllib.request
from decimal import Decimal

from app.config import get_settings


# The demo card. It is not a provider and it is never presented as one: the
# checkout collects no card data at all, and an order placed with it is marked
# demo so the owner and the buyer both see that no money moved.
DEMO_METHOD = "card_demo"
DEMO_REFERENCE = "DEMO-NO-CHARGE"


def provider() -> str:
    return (get_settings().payment_provider or "manual").lower()


def configured() -> bool:
    settings = get_settings()
    return (
        provider() == "paymob"
        and bool(settings.paymob_api_key)
        and bool(settings.paymob_integration_id)
        and bool(settings.paymob_iframe_id)
    )


def methods() -> list[str]:
    """What this shop can offer right now."""
    return ["cod", "card"] if configured() else ["cod"]


def _post(path: str, payload: dict) -> dict:
    request = urllib.request.Request(
        f"{get_settings().paymob_base_url}{path}",
        data=json.dumps(payload).encode(),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=20) as response:
        return json.loads(response.read().decode())


def start_card_payment(order, shop, buyer: dict, return_url: str = "") -> str | None:
    """Return the URL the buyer is sent to, or None when cards are not set up."""
    if not configured():
        return None
    settings = get_settings()
    cents = int(Decimal(order.total) * 100)
    auth = _post("/auth/tokens", {"api_key": settings.paymob_api_key})
    token = auth["token"]
    created = _post(
        "/ecommerce/orders",
        {
            "auth_token": token,
            "delivery_needed": False,
            # Our own order id comes back on the callback. Without it the
            # confirmation cannot be matched to an order at all.
            "merchant_order_id": str(order.id),
            "amount_cents": cents,
            "currency": shop.currency,
            "items": [
                {
                    "name": item.name,
                    "amount_cents": int(Decimal(item.price) * 100),
                    "quantity": item.quantity,
                }
                for item in order.items
            ],
        },
    )
    keys = _post(
        "/acceptance/payment_keys",
        {
            "auth_token": token,
            "amount_cents": cents,
            "expiration": 3600,
            "order_id": created["id"],
            "currency": shop.currency,
            "integration_id": int(settings.paymob_integration_id),
            # Where the buyer lands when the card step is over.
            **({"redirection_url": return_url} if return_url else {}),
            "billing_data": {
                "first_name": buyer.get("name", "Buyer"),
                "last_name": ".",
                "phone_number": buyer.get("phone", ""),
                "email": buyer.get("email", "buyer@example.com"),
                "country": "EGY",
                "city": "NA",
                "street": "NA",
                "building": "NA",
                "floor": "NA",
                "apartment": "NA",
                "state": "NA",
                "postal_code": "NA",
                "shipping_method": "NA",
            },
        },
    )
    base = get_settings().paymob_base_url
    return f"{base}/acceptance/iframes/{settings.paymob_iframe_id}?payment_token={keys['token']}"


# The fields Paymob signs, in the order it signs them.
SIGNED_FIELDS = [
    "amount_cents",
    "created_at",
    "currency",
    "error_occured",
    "has_parent_transaction",
    "id",
    "integration_id",
    "is_3d_secure",
    "is_auth",
    "is_capture",
    "is_refunded",
    "is_standalone_payment",
    "is_voided",
    "order",
    "owner",
    "pending",
    "source_data.pan",
    "source_data.sub_type",
    "source_data.type",
    "success",
]


def _dig(payload: dict, path: str):
    value = payload
    for part in path.split("."):
        if not isinstance(value, dict):
            return ""
        value = value.get(part, "")
    return value


def verify_webhook(payload: dict, given: str = "") -> tuple[str, bool] | None:
    """Check Paymob's HMAC and return (merchant order id, paid) when it is genuine.

    Paymob sends the signature as a query parameter on the callback, not in the
    body, so the caller reads it from the request and hands it over.
    """
    secret = get_settings().paymob_hmac_secret
    obj = payload.get("obj") or {}
    given = given or payload.get("hmac") or ""
    if not secret or not obj:
        return None
    joined = "".join(str(_dig(obj, field)) for field in SIGNED_FIELDS)
    expected = hmac.new(secret.encode(), joined.encode(), hashlib.sha512).hexdigest()
    if not hmac.compare_digest(expected, str(given)):
        return None
    order = obj.get("order") or {}
    merchant_order_id = str(order.get("merchant_order_id") or "")
    # Paymob sends the flag as the string "true" or "false", so bool() would
    # read a failed payment as a paid one.
    paid = str(obj.get("success", "")).strip().lower() in {"true", "1", "yes"}
    return merchant_order_id, paid
