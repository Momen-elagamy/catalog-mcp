"""An order can be changed or cancelled until it ships, and cancelling returns stock."""

NAME = "سيروم فيتامين سي 30 مل"


def _product(client, name=NAME):
    shop = client.get("/api/public/shops/dokkan").json()
    return next(p for p in shop["products"] if p["name_ar"] == name)


def _place(client, quantity=2, email="buyer@example.com"):
    product = _product(client)
    response = client.post(
        "/api/public/shops/dokkan/orders",
        json={
            "name": "Buyer",
            "phone": "01000000000",
            "email": email,
            "governorate": "الدقهلية",
            "city": "المنصورة",
            "area": "حي المثال",
            "street": "شارع المثال",
            "building": "12",
            "items": [{"product_id": product["id"], "quantity": quantity}],
        },
    )
    assert response.status_code == 200, response.text
    return response.json(), product


def test_buyer_edits_quantities_and_contact_before_shipping(client):
    order, product = _place(client, 2)
    stock_after_order = _product(client)["stock"]

    edited = client.patch(
        f"/api/public/shops/dokkan/orders/{order['token']}",
        json={"name": "Buyer Two", "items": [{"product_id": product["id"], "quantity": 1}]},
    )
    assert edited.status_code == 200, edited.text
    body = edited.json()
    assert body["items"][0]["quantity"] == 1
    assert body["total"] == _product(client)["price"]
    assert _product(client)["stock"] == stock_after_order + 1


def test_cancelling_returns_the_stock_and_keeps_the_order(client):
    order, product = _place(client, 3)
    stock_after_order = _product(client)["stock"]

    cancelled = client.post(
        f"/api/public/shops/dokkan/orders/{order['token']}/cancel",
        json={"reason": "غيّرت رأيي"},
    )
    assert cancelled.status_code == 200, cancelled.text
    assert cancelled.json()["status"] == "cancelled"
    assert _product(client)["stock"] == stock_after_order + 3

    # still readable on its own page: the order does not vanish
    still = client.get(f"/api/public/shops/dokkan/orders/{order['token']}")
    assert still.status_code == 200
    assert still.json()["status"] == "cancelled"


def test_shipped_order_cannot_be_changed_or_cancelled(client, auth):
    order, product = _place(client, 1)
    shipped = client.patch(
        f"/api/shops/dokkan/orders/{order['id']}", headers=auth, json={"status": "out_for_delivery"}
    )
    assert shipped.status_code == 200, shipped.text

    edit = client.patch(
        f"/api/public/shops/dokkan/orders/{order['token']}",
        json={"items": [{"product_id": product["id"], "quantity": 2}]},
    )
    assert edit.status_code == 409
    cancel = client.post(
        f"/api/public/shops/dokkan/orders/{order['token']}/cancel", json={"reason": "غيّرت رأيي"}
    )
    assert cancel.status_code == 409


def test_merchant_cancel_returns_stock(client, auth):
    order, product = _place(client, 2)
    stock_after_order = _product(client)["stock"]
    cancelled = client.patch(
        f"/api/shops/dokkan/orders/{order['id']}",
        headers=auth,
        json={"status": "cancelled", "cancel_reason": "نفد المنتج"},
    )
    assert cancelled.status_code == 200, cancelled.text
    assert cancelled.json()["status"] == "cancelled"
    assert _product(client)["stock"] == stock_after_order + 2


def test_edit_uses_the_running_discount(client, auth):
    from datetime import datetime, timedelta, timezone

    now = datetime.now(timezone.utc)
    opened = client.post(
        "/api/shops/dokkan/discounts",
        headers=auth,
        json={
            "percent": 50,
            "starts_at": (now - timedelta(hours=1)).isoformat(),
            "ends_at": (now + timedelta(days=1)).isoformat(),
            "label_ar": "عرض",
            "label_en": "Sale",
        },
    )
    assert opened.status_code == 201, opened.text
    try:
        order, product = _place(client, 1)
        discounted = _product(client)["price"]
        edited = client.patch(
            f"/api/public/shops/dokkan/orders/{order['token']}",
            json={"items": [{"product_id": product["id"], "quantity": 2}]},
        )
        assert edited.status_code == 200, edited.text
        assert edited.json()["total"] == round(discounted * 2, 2)
    finally:
        client.delete(f"/api/shops/dokkan/discounts/{opened.json()['id']}", headers=auth)


def test_a_cancel_needs_a_reason_and_keeps_it(client):
    order, _ = _place(client, 1)
    refused = client.post(f"/api/public/shops/dokkan/orders/{order['token']}/cancel", json={"reason": ""})
    assert refused.status_code == 422
    cancelled = client.post(
        f"/api/public/shops/dokkan/orders/{order['token']}/cancel", json={"reason": "الطلب متأخر"}
    )
    assert cancelled.status_code == 200, cancelled.text
    assert cancelled.json()["cancel_reason"] == "الطلب متأخر"
    assert cancelled.json()["cancelled_by"] == "buyer"
