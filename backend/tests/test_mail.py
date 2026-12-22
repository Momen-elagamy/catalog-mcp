"""Transactional mail: the buyer's confirmation, the owner's alert, the codes."""

import pytest

from app import mail


@pytest.fixture(autouse=True)
def clear_outbox():
    mail.OUTBOX.clear()
    mail.LAST_ERROR = ""
    yield
    mail.OUTBOX.clear()
    mail.LAST_ERROR = ""


def _order(client, email="buyer@example.com", lang="ar"):
    products = client.get("/api/public/shops/dokkan").json()["products"]
    product = next(p for p in products if p["stock"] > 0)
    payload = {
        "name": "منى عبد الله",
        "phone": "01000000000",
        "email": email,
        "lang": lang,
        "note": "",
        "governorate": "الدقهلية",
        "city": "المنصورة",
        "area": "حي المثال",
        "street": "شارع المثال",
        "building": "12",
        "items": [{"product_id": product["id"], "quantity": 1}],
    }
    response = client.post("/api/public/shops/dokkan/orders", json=payload)
    assert response.status_code == 200, response.text
    return response.json()


def test_order_confirmation_reaches_the_buyer_in_their_language(client, auth):
    order = _order(client, lang="ar")
    buyer = next(m for m in mail.OUTBOX if m["to"] == "buyer@example.com")
    assert f"#{order['id']}" in buyer["subject"] or str(order["id"]) in buyer["subject"]
    assert "وصلنا طلبك" in buyer["text"]
    assert "تابع طلبك" in buyer["text"]
    assert "الدفع" not in buyer["subject"]


def test_english_buyer_gets_an_english_confirmation(client, auth):
    _order(client, lang="en")
    buyer = next(m for m in mail.OUTBOX if m["to"] == "buyer@example.com")
    assert "Your order from" in buyer["subject"]
    assert "We received your order" in buyer["text"]
    assert "Track your order" in buyer["text"]


def test_the_owner_is_alerted_about_every_order(client, auth):
    order = _order(client)
    owner = next(m for m in mail.OUTBOX if m["to"] == "demo@catalog.dev")
    assert str(order["id"]) in owner["subject"]
    assert "طلب جديد" in owner["subject"]
    assert "منى عبد الله" in owner["text"]


def test_an_order_without_an_email_still_alerts_the_owner(client, auth):
    _order(client, email="")
    assert not [m for m in mail.OUTBOX if m["to"] == ""]
    assert [m for m in mail.OUTBOX if m["to"] == "demo@catalog.dev"]


def test_the_console_provider_is_reported_as_not_configured(client, auth):
    body = client.get("/api/mail/status", headers=auth).json()
    assert body["provider"] == "console"
    assert body["configured"] is False
    assert body["missing"] == []


def test_a_missing_brevo_key_is_reported_and_never_dropped_silently(client, auth, monkeypatch):
    from app.config import get_settings

    monkeypatch.setenv("MAIL_PROVIDER", "brevo")
    monkeypatch.setenv("BREVO_API_KEY", "")
    get_settings.cache_clear()
    try:
        body = client.get("/api/mail/status", headers=auth).json()
        assert body["provider"] == "brevo"
        assert body["configured"] is False
        assert "BREVO_API_KEY" in body["missing"]

        _order(client)
        sent = [m for m in mail.OUTBOX if m["to"] == "buyer@example.com"]
        assert sent and sent[0]["provider"] == "brevo-unconfigured"
        assert "BREVO_API_KEY" in sent[0]["error"]
        assert "BREVO_API_KEY" in client.get("/api/mail/status", headers=auth).json()["last_error"]
    finally:
        monkeypatch.delenv("MAIL_PROVIDER", raising=False)
        monkeypatch.delenv("BREVO_API_KEY", raising=False)
        get_settings.cache_clear()


def test_a_password_reset_code_goes_through_the_same_layer():
    from app import otp

    assert otp.send_code("demo@catalog.dev", "123456", "reset") == "console"
    message = mail.OUTBOX[-1]
    assert message["to"] == "demo@catalog.dev"
    assert "رمز استعادة كلمة المرور" in message["text"]
    assert "reset your Dokkan password" in message["text"]


def test_a_reset_without_mail_configured_refuses_instead_of_pretending(client):
    # A site with no mail provider says so plainly rather than answering "sent".
    response = client.post("/api/auth/forgot", json={"email": "demo@catalog.dev"})
    assert response.status_code == 503
    assert "not configured" in response.json()["detail"]
