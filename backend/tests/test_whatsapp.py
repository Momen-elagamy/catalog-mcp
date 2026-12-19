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
    response = client.post("/api/whatsapp/webhook", json=_payload("demo-shop-number", "بكام تونر ماء الورد؟"))
    assert response.status_code == 200
    assert response.json()["received"] == 1


def test_an_order_lands_in_the_same_order_table(client, auth):
    placed = client.post("/api/whatsapp/webhook", json=_payload("demo-shop-number", "اطلب 2 تونر ماء الورد"))
    assert placed.status_code == 200
    orders = client.get("/api/shops/demo-shop/orders", headers=auth).json()
    assert any("واتساب" in (order["note"] or "") for order in orders)


def test_unknown_number_is_ignored(client):
    response = client.post("/api/whatsapp/webhook", json=_payload("someone-elses-number", "hello"))
    assert response.status_code == 200
    assert response.json()["received"] == 0
