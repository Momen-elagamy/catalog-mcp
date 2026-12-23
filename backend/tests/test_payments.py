"""The card path, run end to end against a stub of Paymob.

The stub answers the three calls Paymob's API makes when a payment starts, and
then plays the provider's callback back at us with a real HMAC. No merchant
account is involved and nothing leaves the machine.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest

from app.config import get_settings

SECRET = "paymob-hmac-secret"

# The fields Paymob signs, in order. Kept here on purpose: if the code's list
# and the provider's ever drift apart, this test stops agreeing with it.
SIGNED = [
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


class _Stub(BaseHTTPRequestHandler):
    seen: list[dict] = []

    def log_message(self, *args):
        return

    def do_POST(self):
        length = int(self.headers.get("Content-Length", "0"))
        body = json.loads(self.rfile.read(length) or b"{}")
        _Stub.seen.append({"path": self.path, "body": body})
        if self.path.endswith("/auth/tokens"):
            answer = {"token": "stub-auth-token"}
        elif self.path.endswith("/ecommerce/orders"):
            answer = {"id": 987654}
        elif self.path.endswith("/acceptance/payment_keys"):
            answer = {"token": "stub-payment-token"}
        else:
            self.send_error(404)
            return
        payload = json.dumps(answer).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)


@pytest.fixture()
def stub_paymob(monkeypatch):
    server = HTTPServer(("127.0.0.1", 0), _Stub)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{server.server_port}"
    _Stub.seen = []
    monkeypatch.setenv("PAYMENT_PROVIDER", "paymob")
    monkeypatch.setenv("PAYMOB_BASE_URL", base)
    monkeypatch.setenv("PAYMOB_API_KEY", "stub-api-key")
    monkeypatch.setenv("PAYMOB_INTEGRATION_ID", "12345")
    monkeypatch.setenv("PAYMOB_IFRAME_ID", "67890")
    monkeypatch.setenv("PAYMOB_HMAC_SECRET", SECRET)
    get_settings.cache_clear()
    yield _Stub
    get_settings.cache_clear()
    server.shutdown()


def _order(client) -> dict:
    """A real order on the demo shop, placed the way a buyer places one."""
    placed = client.post(
        "/api/public/shops/dokkan/orders",
        json={
            "name": "محمد علي",
            "phone": "01099887766",
            "email": "buyer@example.com",
            "lang": "ar",
            "note": "",
            "payment_method": "cod",
            "payment_reference": "",
            "coupon": "",
            "governorate": "الدقهلية",
            "city": "المنصورة",
            "area": "حي المثال",
            "street": "شارع المثال",
            "building": "12",
            "items": [{"product_id": 1, "quantity": 1}]},
    )
    assert placed.status_code == 200, placed.text
    return placed.json()


def _seen(client, auth, order_id: int) -> dict:
    orders = client.get("/api/shops/dokkan/orders", headers=auth).json()
    return next(order for order in orders if order["id"] == order_id)


def _callback(
    order_id: int, success: bool, transaction_id: int = 5550001, amount_cents: int = 20000
) -> dict:
    obj = {
        "amount_cents": str(amount_cents),
        "created_at": "2026-12-21T00:00:00.000000",
        "currency": "EGP",
        "error_occured": "false",
        "has_parent_transaction": "false",
        "id": str(transaction_id),
        "integration_id": "12345",
        "is_3d_secure": "true",
        "is_auth": "false",
        "is_capture": "false",
        "is_refunded": "false",
        "is_standalone_payment": "true",
        "is_voided": "false",
        "order": {"id": 987654, "merchant_order_id": str(order_id)},
        "owner": "42",
        "pending": "false",
        "source_data": {"pan": "2346", "sub_type": "MasterCard", "type": "card"},
        "success": "true" if success else "false",
    }
    joined = ""
    for field in SIGNED:
        value = obj
        for part in field.split("."):
            value = value.get(part, "") if isinstance(value, dict) else ""
        joined += str(value)
    digest = hmac.new(SECRET.encode(), joined.encode(), hashlib.sha512).hexdigest()
    return {"obj": obj, "hmac": digest}


def test_cards_are_offered_only_when_the_keys_exist(client, stub_paymob):
    body = client.get("/api/payments/status").json()
    assert body["provider"] == "paymob"
    assert body["configured"] is True
    assert body["methods"] == ["cod", "card"]


def test_paying_sends_the_buyer_to_the_iframe_with_our_order_id(client, stub_paymob):
    order = _order(client)
    answer = client.post(f"/api/public/shops/dokkan/orders/{order['token']}/pay")
    assert answer.status_code == 200, answer.text
    url = answer.json()["redirect_url"]
    assert "acceptance/iframes/67890" in url
    assert "payment_token=stub-payment-token" in url

    paths = [call["path"] for call in stub_paymob.seen]
    assert any(p.endswith("/auth/tokens") for p in paths)
    created = next(call for call in stub_paymob.seen if call["path"].endswith("/ecommerce/orders"))
    # Without this the callback could never be matched back to our order.
    assert created["body"]["merchant_order_id"] == str(order["id"])
    keys = next(call for call in stub_paymob.seen if call["path"].endswith("/acceptance/payment_keys"))
    assert keys["body"]["redirection_url"].endswith(f"/order/{order['token']}")
    assert keys["body"]["amount_cents"] == int(round(order["total"] * 100))


def test_a_signed_callback_marks_the_order_paid(client, stub_paymob, auth):
    order = _order(client)
    client.post(f"/api/public/shops/dokkan/orders/{order['token']}/pay")
    # The provider signs the amount it took: it has to be this order's total.
    cents = int(round(order["total"] * 100))
    payload = _callback(order["id"], success=True, amount_cents=cents)
    answer = client.post(f"/api/payments/paymob/webhook?hmac={payload['hmac']}", json={"obj": payload["obj"]})
    assert answer.status_code == 200, answer.text

    seen = _seen(client, auth, order["id"])
    assert seen["payment_status"] == "paid"
    assert seen["payment_reference"] == "5550001"
    assert seen["status"] == "preparing"


def test_a_callback_for_another_amount_does_not_pay_the_order(client, stub_paymob, auth):
    """A signature proves who sent it, not that it paid this order."""
    order = _order(client)
    cents = int(round(order["total"] * 100)) - 100
    payload = _callback(order["id"], success=True, amount_cents=cents)
    answer = client.post(f"/api/payments/paymob/webhook?hmac={payload['hmac']}", json={"obj": payload["obj"]})
    assert answer.status_code == 200
    assert answer.json().get("ignored") == "amount_mismatch"
    seen = _seen(client, auth, order["id"])
    assert seen["payment_status"] != "paid"
    # Give the stock back: the suite shares one catalogue.
    client.post(
        f"/api/public/shops/dokkan/orders/{order['token']}/cancel",
        json={"reason": "test cleanup"},
    )


def test_a_callback_with_a_wrong_signature_is_refused(client, stub_paymob, auth):
    order = _order(client)
    payload = _callback(order["id"], success=True)
    answer = client.post("/api/payments/paymob/webhook?hmac=deadbeef", json={"obj": payload["obj"]})
    assert answer.status_code == 403
    seen = _seen(client, auth, order["id"])
    assert seen["payment_status"] == "unpaid"


def test_a_failed_payment_is_recorded_as_failed(client, stub_paymob, auth):
    order = _order(client)
    payload = _callback(order["id"], success=False, transaction_id=5550002)
    answer = client.post(f"/api/payments/paymob/webhook?hmac={payload['hmac']}", json={"obj": payload["obj"]})
    assert answer.status_code == 200
    seen = _seen(client, auth, order["id"])
    assert seen["payment_status"] == "failed"


def test_a_callback_for_an_unknown_order_is_refused(client, stub_paymob):
    payload = _callback(999999, success=True)
    answer = client.post(f"/api/payments/paymob/webhook?hmac={payload['hmac']}", json={"obj": payload["obj"]})
    assert answer.status_code == 404


def _stocked(client, auth) -> dict:
    """A product with room for the test, so a later test is not left empty."""
    products = client.get("/api/shops/dokkan/products", headers=auth).json()
    return next(p for p in products if p["stock"] >= 3)


def _put_stock_back(client, auth, product: dict) -> None:
    client.patch(
        f"/api/shops/dokkan/products/{product['id']}",
        headers=auth,
        json={"stock": product["stock"]},
    )


def test_the_demo_card_marks_the_order_paid_and_says_it_is_a_demo(client, auth):
    """No provider, no card data, no charge: the order still lands as paid.

    This is the only path in the product that marks an order paid without a
    provider confirming it, so the flag it leaves behind is the whole point.
    """
    product = _stocked(client, auth)
    placed = client.post(
        "/api/public/shops/dokkan/orders",
        json={
            "name": "عميل تجريبي",
            "phone": "200000000000",
            "email": "",
            "lang": "ar",
            "note": "",
            "payment_method": "card_demo",
            "payment_reference": "4242424242424242",
            "coupon": "",
            "governorate": "الدقهلية",
            "city": "المنصورة",
            "area": "حي المثال",
            "street": "شارع المثال",
            "building": "12",
            "items": [{"product_id": product["id"], "quantity": 1}],
        },
    )
    assert placed.status_code == 200, placed.text
    body = placed.json()
    assert body["demo"] is True
    assert body["payment_method"] == "card_demo"
    assert body["payment_status"] == "paid"
    # Whatever the caller put in the reference field is replaced: the order
    # records the demo, never a card number someone typed.
    assert body["payment_reference"] == "DEMO-NO-CHARGE"

    seen = _seen(client, auth, body["id"])
    assert seen["demo"] is True
    assert seen["payment_status"] == "paid"
    _put_stock_back(client, auth, product)


def test_a_normal_order_is_not_marked_as_a_demo(client):
    order = _order(client)
    assert order["demo"] is False
    assert order["payment_status"] == "unpaid"
