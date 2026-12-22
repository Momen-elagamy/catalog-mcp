"""A discount is a window: it prices the shop while it runs and stops by itself."""

from datetime import datetime, timedelta, timezone

NAME = "سيروم فيتامين سي 30 مل"


def _window(percent, starts, ends, label="عرض"):
    return {
        "percent": percent,
        "starts_at": starts.isoformat(),
        "ends_at": ends.isoformat(),
        "label_ar": label,
        "label_en": "Sale",
    }


def _clear(client, auth):
    for row in client.get("/api/shops/dokkan/discounts", headers=auth).json():
        client.delete(f"/api/shops/dokkan/discounts/{row['id']}", headers=auth)


def _entry(client):
    shop = client.get("/api/public/shops/dokkan").json()
    return next(p for p in shop["products"] if p["name_ar"] == NAME), shop


def _base_price(client):
    entry, _ = _entry(client)
    return entry["price_was"] if entry.get("price_was") is not None else entry["price"]


def test_running_window_cuts_the_public_price_and_the_order(client, auth):
    _clear(client, auth)
    base = _base_price(client)
    now = datetime.now(timezone.utc)
    opened = client.post(
        "/api/shops/dokkan/discounts",
        headers=auth,
        json=_window(25, now - timedelta(hours=1), now + timedelta(days=2)),
    )
    assert opened.status_code == 201, opened.text
    assert opened.json()["state"] == "running"

    entry, shop = _entry(client)
    assert round(entry["price"], 2) == round(base * 0.75, 2)
    assert entry["price_was"] == base
    assert shop["discount"]["percent"] == 25

    order = client.post(
        "/api/public/shops/dokkan/orders",
        json={"name": "Buyer", "phone": "01000000000", "governorate": "الدقهلية", "city": "المنصورة", "area": "حي المثال", "street": "شارع المثال", "building": "12", "items": [{"product_id": entry["id"], "quantity": 2}]},
    )
    assert order.status_code == 200, order.text
    assert round(order.json()["total"], 2) == round(base * 0.75 * 2, 2)


def test_ended_window_gives_the_price_back(client, auth):
    _clear(client, auth)
    base = _base_price(client)
    now = datetime.now(timezone.utc)
    past = client.post(
        "/api/shops/dokkan/discounts",
        headers=auth,
        json=_window(50, now - timedelta(days=3), now - timedelta(days=1)),
    )
    assert past.status_code == 201, past.text
    assert past.json()["state"] == "ended"

    entry, shop = _entry(client)
    assert entry["price"] == base
    assert entry["price_was"] is None
    assert shop["discount"] is None

    order = client.post(
        "/api/public/shops/dokkan/orders",
        json={"name": "Buyer", "phone": "01000000000", "governorate": "الدقهلية", "city": "المنصورة", "area": "حي المثال", "street": "شارع المثال", "building": "12", "items": [{"product_id": entry["id"], "quantity": 1}]},
    )
    assert order.status_code == 200, order.text
    assert order.json()["total"] == base


def test_a_window_that_ends_before_it_starts_is_refused(client, auth):
    _clear(client, auth)
    now = datetime.now(timezone.utc)
    response = client.post(
        "/api/shops/dokkan/discounts",
        headers=auth,
        json=_window(10, now, now - timedelta(hours=1)),
    )
    assert response.status_code == 400


def test_deleting_a_window_restores_the_price(client, auth):
    _clear(client, auth)
    base = _base_price(client)
    now = datetime.now(timezone.utc)
    opened = client.post(
        "/api/shops/dokkan/discounts",
        headers=auth,
        json=_window(10, now - timedelta(minutes=5), now + timedelta(days=1)),
    ).json()
    assert round(_entry(client)[0]["price"], 2) == round(base * 0.9, 2)

    removed = client.delete(f"/api/shops/dokkan/discounts/{opened['id']}", headers=auth)
    assert removed.status_code == 200
    assert _entry(client)[0]["price"] == base


def test_answers_quote_the_window_price(client, auth):
    """A buyer asking in the shop's own chat is quoted what the cart charges."""
    _clear(client, auth)
    now = datetime.now(timezone.utc)
    opened = client.post(
        "/api/shops/dokkan/discounts",
        headers=auth,
        json=_window(20, now - timedelta(hours=1), now + timedelta(days=1)),
    )
    assert opened.status_code == 201, opened.text
    entry, _ = _entry(client)
    asked = client.post(
        "/shops/dokkan/ask",
        json={"question": NAME, "lang": "en"},
    )
    assert asked.status_code == 200, asked.text
    answer = asked.json()["answer"]
    assert str(int(entry["price"])) in answer
    assert str(int(entry["price_was"])) not in answer


def test_a_product_the_shop_does_not_sell_is_not_affirmed(client):
    """'shampoo for kids' must not come back with the kids sunscreen."""
    asked = client.post(
        "/shops/dokkan/ask",
        json={"question": "do you have shampoo for kids?", "lang": "en"},
    )
    assert asked.status_code == 200, asked.text
    body = asked.json()
    assert body["result"] == "no_match", body
    assert "yes" not in body["answer"].lower()
