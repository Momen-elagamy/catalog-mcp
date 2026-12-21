"""WhatsApp runs on the console provider: no Meta app needed to test the flow.

Every webhook call is signed, because the endpoint refuses anything it cannot
verify, so the helper below signs the way Meta does.
"""

import os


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


def _post(client, payload):
    raw, signature = _signed(payload, os.environ["WHATSAPP_APP_SECRET"])
    return client.post(
        "/api/whatsapp/webhook",
        content=raw,
        headers={"x-hub-signature-256": signature, "content-type": "application/json"},
    )


def _clear_zones(client, auth):
    for zone in client.get("/api/shops/dokkan/zones", headers=auth).json():
        client.delete(f"/api/shops/dokkan/zones/{zone['id']}", headers=auth)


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
    response = _post(client, _payload("dokkan-number", "بكام تونر ماء الورد؟"))
    assert response.status_code == 200
    assert response.json()["received"] == 1


def test_an_order_lands_in_the_same_order_table(client, auth):
    # No areas, so this case is only about the order landing in the shop's own
    # order list; the area cases are further down.
    _clear_zones(client, auth)
    placed = _post(client, _payload("dokkan-number", "اطلب 2 تونر ماء الورد"))
    assert placed.status_code == 200
    orders = client.get("/api/shops/dokkan/orders", headers=auth).json()
    assert any("واتساب" in (order["note"] or "") for order in orders)


def test_unknown_number_is_ignored(client):
    response = _post(client, _payload("someone-elses-number", "hello"))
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


def test_no_secret_means_no_call_is_accepted(client, monkeypatch):
    from app.config import get_settings

    # Even a correctly signed body cannot be checked without the secret, so
    # nothing gets in. There is no unsigned path at all.
    monkeypatch.setenv("WHATSAPP_APP_SECRET", "")
    monkeypatch.setenv("WHATSAPP_PROVIDER", "console")
    get_settings.cache_clear()
    try:
        raw, signature = _signed(_payload("dokkan-number", "hello"), "whatever")
        signed = client.post(
            "/api/whatsapp/webhook",
            content=raw,
            headers={"x-hub-signature-256": signature, "content-type": "application/json"},
        )
        unsigned = client.post("/api/whatsapp/webhook", json=_payload("dokkan-number", "hello"))
        assert signed.status_code == 403
        assert unsigned.status_code == 403
    finally:
        get_settings.cache_clear()


# ---- a WhatsApp order carries the delivery area and its fee ----

def _zone(client, auth, name_ar, fee, days=(1, 2)):
    answer = client.post(
        "/api/shops/dokkan/zones",
        json={"name_ar": name_ar, "name_en": name_ar, "fee": fee, "days_min": days[0], "days_max": days[1]},
        headers=auth,
    )
    assert answer.status_code == 201, answer.text
    return answer.json()


def _orders(client, auth):
    return client.get("/api/shops/dokkan/orders", headers=auth).json()


def test_a_single_area_is_used_without_being_named(client, auth):
    _clear_zones(client, auth)
    _zone(client, auth, "المنصورة", 25)
    before = len(_orders(client, auth))
    answer = _post(client, _payload("dokkan-number", "اطلب 1 تونر ماء الورد"))
    assert answer.status_code == 200
    orders = _orders(client, auth)
    assert len(orders) == before + 1
    newest = orders[0]
    assert newest["shipping_area_ar"] == "المنصورة"
    assert newest["shipping_fee"] == 25
    # The fee is inside the total the buyer is told about.
    assert newest["total"] == 200 + 25


def test_an_area_named_in_the_message_is_the_one_charged(client, auth):
    _clear_zones(client, auth)
    _zone(client, auth, "المنصورة", 25)
    _zone(client, auth, "طلخا", 40)
    before = len(_orders(client, auth))
    answer = _post(client, _payload("dokkan-number", "اطلب 1 تونر ماء الورد طلخا"))
    assert answer.status_code == 200
    orders = _orders(client, auth)
    assert len(orders) == before + 1
    newest = orders[0]
    assert newest["shipping_area_ar"] == "طلخا"
    assert newest["shipping_fee"] == 40
    assert newest["total"] == 200 + 40


def test_several_areas_and_none_named_asks_instead_of_guessing(client, auth):
    _clear_zones(client, auth)
    _zone(client, auth, "المنصورة", 25)
    _zone(client, auth, "طلخا", 40)
    before = len(_orders(client, auth))
    answer = _post(client, _payload("dokkan-number", "اطلب 1 تونر ماء الورد"))
    assert answer.status_code == 200
    # No order is created on a guess: the merchant would charge the wrong fee.
    assert len(_orders(client, auth)) == before


def test_an_order_with_no_areas_at_all_carries_no_fee(client, auth):
    _clear_zones(client, auth)
    before = len(_orders(client, auth))
    _post(client, _payload("dokkan-number", "اطلب 1 تونر ماء الورد"))
    orders = _orders(client, auth)
    assert len(orders) == before + 1
    assert orders[0]["shipping_fee"] == 0
    assert orders[0]["shipping_area_ar"] == ""


def _demo_product(client, auth) -> dict:
    products = client.get("/api/shops/dokkan/products", headers=auth).json()
    return next(p for p in products if p["stock"] >= 3)


def test_the_demo_page_answers_through_the_same_handler(client, auth):
    product = _demo_product(client, auth)
    response = client.post(
        "/api/public/shops/dokkan/whatsapp-demo", json={"text": f"بكام {product['name_ar']}؟"}
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["intent"] in ("answer", "policy")
    assert body["reply"].strip()
    assert body["order"] is None


def test_a_demo_order_lands_in_the_dashboard_flagged_as_a_demo(client, auth):
    _clear_zones(client, auth)
    product = _demo_product(client, auth)
    response = client.post(
        "/api/public/shops/dokkan/whatsapp-demo", json={"text": f"اطلب 2 {product['name_ar']}"}
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["intent"] == "order"
    assert body["order"] is not None

    orders = client.get("/api/shops/dokkan/orders", headers=auth).json()
    landed = next(order for order in orders if order["id"] == body["order"]["id"])
    assert landed["demo"] is True
    assert landed["buyer_name"] == "عميل واتساب"
    assert "عرض تجريبي" in landed["note"]
    # The demo buyer never invents a real phone number.
    assert landed["buyer_phone"] == "200000000000"
    client.patch(
        f"/api/shops/dokkan/products/{product['id']}",
        headers=auth,
        json={"stock": product["stock"]},
    )


def test_the_area_answer_completes_the_order_it_was_asked_about(client, auth):
    """Ask, then answer with the area alone: that answer is the order."""
    _clear_zones(client, auth)
    client.post(
        "/api/shops/dokkan/zones",
        headers=auth,
        json={"name_ar": "المنصورة", "name_en": "Mansoura", "fee": 25, "days_min": 1, "days_max": 2},
    )
    client.post(
        "/api/shops/dokkan/zones",
        headers=auth,
        json={"name_ar": "طلخا", "name_en": "Talkha", "fee": 35, "days_min": 1, "days_max": 2},
    )
    product = _demo_product(client, auth)

    asked = client.post(
        "/api/public/shops/dokkan/whatsapp-demo", json={"text": f"اطلب 1 {product['name_ar']}"}
    ).json()
    assert asked["intent"] == "ask_area"
    assert asked["order"] is None

    finished = client.post("/api/public/shops/dokkan/whatsapp-demo", json={"text": "طلخا"}).json()
    assert finished["intent"] == "order"
    assert finished["order"] is not None

    orders = client.get("/api/shops/dokkan/orders", headers=auth).json()
    landed = next(order for order in orders if order["id"] == finished["order"]["id"])
    assert landed["shipping_area_ar"] == "طلخا"
    assert landed["shipping_fee"] == 35
    client.patch(
        f"/api/shops/dokkan/products/{product['id']}", headers=auth, json={"stock": product["stock"]}
    )
