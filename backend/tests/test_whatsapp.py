"""WhatsApp runs on the console provider: no Meta app needed to test the flow."""


def _payload(phone_number_id: str, body: str, sender: str = "201000000000"):
    return {
        "entry": [
            {
                "changes": [
                    {
                        "value": {
                            "metadata": {"phone_number_id": phone_number_id},
                            "messages": [
                                {"from": sender, "id": "wamid.test", "type": "text", "text": {"body": body}}
                            ],
                        }
                    }
                ]
            }
        ]
    }


def test_verification_handshake_returns_the_challenge(client):
    response = client.get(
        "/api/whatsapp/webhook",
        params={"hub.mode": "subscribe", "hub.verify_token": "catalog-mcp-verify", "hub.challenge": "42"},
    )
    assert response.status_code == 200
    assert response.text == "42"


def test_wrong_verify_token_is_refused(client):
    response = client.get(
        "/api/whatsapp/webhook",
        params={"hub.mode": "subscribe", "hub.verify_token": "nope", "hub.challenge": "42"},
    )
    assert response.status_code == 403


def test_a_question_gets_an_answer(client):
    response = client.post("/api/whatsapp/webhook", json=_payload("dokkan-number", "بكام تونر ماء الورد؟"))
    assert response.status_code == 200
    assert response.json()["received"] == 1


def test_an_order_lands_in_the_same_order_table(client, auth):
    placed = client.post("/api/whatsapp/webhook", json=_payload("dokkan-number", "اطلب 2 تونر ماء الورد"))
    assert placed.status_code == 200
    orders = client.get("/api/shops/dokkan/orders", headers=auth).json()
    assert any("واتساب" in (order["note"] or "") for order in orders)


def test_unknown_number_is_ignored(client):
    response = client.post("/api/whatsapp/webhook", json=_payload("someone-elses-number", "hello"))
    assert response.status_code == 200
    assert response.json()["received"] == 0


# ---- the signature: a webhook call has to prove it came from Meta ----

def _signed(payload, secret):
    import hashlib
    import hmac
    import json

    raw = json.dumps(payload).encode()
    return raw, "sha256=" + hmac.new(secret.encode(), raw, hashlib.sha256).hexdigest()


def test_unsigned_call_is_refused_once_a_secret_exists(client, monkeypatch):
    from app.config import get_settings

    monkeypatch.setenv("WHATSAPP_APP_SECRET", "meta-app-secret")
    get_settings.cache_clear()
    try:
        response = client.post("/api/whatsapp/webhook", json=_payload("dokkan-number", "اطلب 1 تونر ماء الورد"))
        assert response.status_code == 403
    finally:
        get_settings.cache_clear()


def test_a_correctly_signed_call_is_accepted(client, monkeypatch):
    from app.config import get_settings

    secret = "meta-app-secret"
    monkeypatch.setenv("WHATSAPP_APP_SECRET", secret)
    get_settings.cache_clear()
    try:
        raw, signature = _signed(_payload("dokkan-number", "بكام تونر ماء الورد؟"), secret)
        response = client.post(
            "/api/whatsapp/webhook",
            content=raw,
            headers={"x-hub-signature-256": signature, "content-type": "application/json"},
        )
        assert response.status_code == 200
        assert response.json()["received"] == 1
    finally:
        get_settings.cache_clear()


def test_a_forged_signature_is_refused(client, monkeypatch):
    from app.config import get_settings

    monkeypatch.setenv("WHATSAPP_APP_SECRET", "meta-app-secret")
    get_settings.cache_clear()
    try:
        raw, _ = _signed(_payload("dokkan-number", "اطلب 1 تونر ماء الورد"), "someone-elses-secret")
        response = client.post(
            "/api/whatsapp/webhook",
            content=raw,
            headers={"x-hub-signature-256": "sha256=" + "0" * 64, "content-type": "application/json"},
        )
        assert response.status_code == 403
    finally:
        get_settings.cache_clear()


def test_cloud_mode_without_a_secret_refuses_everything(client, monkeypatch):
    from app.config import get_settings

    monkeypatch.setenv("WHATSAPP_PROVIDER", "cloud")
    monkeypatch.setenv("WHATSAPP_TOKEN", "token")
    get_settings.cache_clear()
    try:
        response = client.post("/api/whatsapp/webhook", json=_payload("dokkan-number", "hello"))
        assert response.status_code == 403
    finally:
        get_settings.cache_clear()
