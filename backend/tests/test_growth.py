"""Coupons, reviews, photo galleries, reports, alerts and the CSV export.

Each test drives the real endpoints: the server is the one that decides a
coupon applies, a review is allowed, or a number is what it says it is.
"""

import csv
import io
import uuid
from datetime import datetime, timedelta, timezone

SLUG = "dokkan"


def _products(client):
    return client.get(f"/api/public/shops/{SLUG}").json()["products"]


def _product(client, in_stock=True):
    for product in _products(client):
        if in_stock and product["stock"] > 2:
            return product
    raise AssertionError("no product with stock")


def _code():
    return "T" + uuid.uuid4().hex[:6].upper()


def _order(client, product, quantity=1, coupon=""):
    return client.post(
        f"/api/public/shops/{SLUG}/orders",
        json={
            "name": "مريم فتحي",
            "phone": "01099887766",
            "coupon": coupon,
            "governorate": "الدقهلية",
            "city": "المنصورة",
            "area": "حي المثال",
            "street": "شارع المثال",
            "building": "12",
            "items": [{"product_id": product["id"], "quantity": quantity}],
        },
    )


def _clear_coupons(client, auth):
    for row in client.get(f"/api/shops/{SLUG}/coupons", headers=auth).json():
        client.delete(f"/api/shops/{SLUG}/coupons/{row['id']}", headers=auth)


def test_a_percentage_coupon_takes_its_share_and_the_order_records_it(client, auth):
    _clear_coupons(client, auth)
    product = _product(client)
    code = _code()
    created = client.post(
        f"/api/shops/{SLUG}/coupons",
        headers=auth,
        json={"code": code, "kind": "percent", "value": 10, "max_uses": 2},
    )
    assert created.status_code == 201, created.text
    assert created.json()["code"] == code
    assert created.json()["state"] == "running"

    check = client.post(
        f"/api/public/shops/{SLUG}/coupon",
        json={"code": code, "items": [{"product_id": product["id"], "quantity": 2}]},
    )
    assert check.status_code == 200, check.text
    body = check.json()
    assert body["ok"] is True
    assert round(body["discount"], 2) == round(body["subtotal"] * 0.1, 2)

    placed = _order(client, product, quantity=2, coupon=code)
    assert placed.status_code == 200, placed.text
    order = placed.json()
    assert order["coupon_code"] == code
    assert round(order["coupon_discount"], 2) == round(body["discount"], 2)
    assert round(order["total"], 2) == round(body["subtotal"] - body["discount"], 2)

    # The receipt the buyer keeps says the same thing.
    receipt = client.get(f"/api/public/shops/{SLUG}/orders/{order['token']}").json()
    assert receipt["coupon_code"] == code
    assert round(receipt["coupon_discount"], 2) == round(body["discount"], 2)

    coupon = next(row for row in client.get(f"/api/shops/{SLUG}/coupons", headers=auth).json() if row["code"] == code)
    assert coupon["uses"] == 1


def test_a_code_past_its_use_limit_is_refused_and_no_order_is_placed(client, auth):
    _clear_coupons(client, auth)
    product = _product(client)
    code = _code()
    client.post(
        f"/api/shops/{SLUG}/coupons",
        headers=auth,
        json={"code": code, "kind": "amount", "value": 5, "max_uses": 1},
    )
    first = _order(client, product, quantity=1, coupon=code)
    assert first.status_code == 200, first.text

    before = len(client.get(f"/api/shops/{SLUG}/orders", headers=auth).json())
    second = _order(client, product, quantity=1, coupon=code)
    assert second.status_code == 400
    assert second.json()["detail"] == "coupon_used_up"
    after = len(client.get(f"/api/shops/{SLUG}/orders", headers=auth).json())
    assert after == before, "a refused code must not leave an order behind"

    check = client.post(
        f"/api/public/shops/{SLUG}/coupon",
        json={"code": code, "items": [{"product_id": product["id"], "quantity": 1}]},
    ).json()
    assert check["ok"] is False and check["reason"] == "coupon_used_up"


def test_a_minimum_order_and_an_expiry_are_enforced_by_the_server(client, auth):
    _clear_coupons(client, auth)
    product = _product(client)
    code = _code()
    client.post(
        f"/api/shops/{SLUG}/coupons",
        headers=auth,
        json={"code": code, "kind": "percent", "value": 20, "min_order": 100000},
    )
    refused = _order(client, product, quantity=1, coupon=code)
    assert refused.status_code == 400
    assert refused.json()["detail"] == "coupon_min_order"

    expired = _code()
    client.post(
        f"/api/shops/{SLUG}/coupons",
        headers=auth,
        json={
            "code": expired,
            "kind": "percent",
            "value": 20,
            "expires_at": (datetime.now(timezone.utc) - timedelta(days=1)).isoformat(),
        },
    )
    late = _order(client, product, quantity=1, coupon=expired)
    assert late.status_code == 400
    assert late.json()["detail"] == "coupon_ended"


def test_an_unknown_code_is_named_as_such(client):
    product = _product(client)
    check = client.post(
        f"/api/public/shops/{SLUG}/coupon",
        json={"code": "NOSUCHCODE", "items": [{"product_id": product["id"], "quantity": 1}]},
    ).json()
    assert check["ok"] is False
    assert check["reason"] == "coupon_not_found"
    assert check["discount"] == 0


def test_a_buyer_reviews_a_product_they_ordered_once(client, auth):
    product = _product(client)
    order = _order(client, product).json()
    token = order["token"]

    listed = client.get(f"/api/public/shops/{SLUG}/orders/{token}/reviews").json()
    assert [row["product_id"] for row in listed] == [product["id"]]
    assert listed[0]["rating"] is None

    created = client.post(
        f"/api/public/shops/{SLUG}/reviews",
        json={"token": token, "product_id": product["id"], "rating": 4, "body": "وصل بسرعة والتغليف جيد"},
    )
    assert created.status_code == 201, created.text
    assert created.json()["rating"] == 4

    again = client.post(
        f"/api/public/shops/{SLUG}/reviews",
        json={"token": token, "product_id": product["id"], "rating": 1, "body": "مرة أخرى"},
    )
    assert again.status_code == 409

    public = client.get(f"/api/public/shops/{SLUG}/products/{product['id']}/reviews").json()
    assert len(public) == 1
    assert public[0]["body"] == "وصل بسرعة والتغليف جيد"

    shop = client.get(f"/api/public/shops/{SLUG}").json()
    entry = next(p for p in shop["products"] if p["id"] == product["id"])
    assert entry["rating_count"] == 1
    assert entry["rating"] == 4.0


def test_a_product_not_on_the_order_cannot_be_reviewed(client):
    products = [p for p in _products(client) if p["stock"] > 2]
    ordered, other = products[0], products[1]
    token = _order(client, ordered).json()["token"]
    refused = client.post(
        f"/api/public/shops/{SLUG}/reviews",
        json={"token": token, "product_id": other["id"], "rating": 5, "body": "لم أشتره"},
    )
    assert refused.status_code == 400
    assert refused.json()["detail"] == "review_not_in_order"


def test_the_gallery_holds_several_photos_and_the_first_is_main(client, auth):
    product = _product(client)
    png = (
        b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00"
        b"\x1f\x15\xc4\x89\x00\x00\x00\nIDATx\x9cc\x00\x01\x00\x00\x05\x00\x01\r\n-\xb4\x00\x00"
        b"\x00\x00IEND\xaeB`\x82"
    )
    added = client.post(
        f"/api/shops/{SLUG}/products/{product['id']}/images",
        headers=auth,
        files=[
            ("files", ("a.png", io.BytesIO(png), "image/png")),
            ("files", ("b.png", io.BytesIO(png), "image/png")),
        ],
    )
    assert added.status_code == 201, added.text
    photos = added.json()
    assert len(photos) == 2
    first, second = photos[0], photos[1]

    shop = client.get(f"/api/public/shops/{SLUG}").json()
    entry = next(p for p in shop["products"] if p["id"] == product["id"])
    assert len(entry["images"]) == 2
    assert entry["image"] == entry["images"][0]
    assert f"/images/{first['id']}" in entry["image"]

    moved = client.post(
        f"/api/shops/{SLUG}/products/{product['id']}/images/{second['id']}/main", headers=auth
    )
    assert moved.status_code == 200, moved.text
    shop = client.get(f"/api/public/shops/{SLUG}").json()
    entry = next(p for p in shop["products"] if p["id"] == product["id"])
    assert f"/images/{second['id']}" in entry["image"]

    photo = client.get(f"/shops/{SLUG}/products/{product['id']}/images/{second['id']}")
    assert photo.status_code == 200
    assert photo.headers["content-type"].startswith("image/")

    removed = client.delete(
        f"/api/shops/{SLUG}/products/{product['id']}/images/{second['id']}", headers=auth
    )
    assert removed.status_code == 200
    assert len(removed.json()) == 1


def test_reports_count_real_orders_and_leave_cancelled_ones_out(client, auth):
    before = client.get(f"/api/shops/{SLUG}/reports?days=30", headers=auth).json()
    product = _product(client)
    price = product["price"]
    first = _order(client, product, quantity=2).json()
    second = _order(client, product, quantity=1).json()

    after = client.get(f"/api/shops/{SLUG}/reports?days=30", headers=auth).json()
    assert after["totals"]["orders"] == before["totals"]["orders"] + 2
    assert round(after["totals"]["revenue"] - before["totals"]["revenue"], 2) == round(price * 3, 2)
    assert after["totals"]["units"] == before["totals"]["units"] + 3
    assert round(after["totals"]["aov"], 2) == round(after["totals"]["revenue"] / after["totals"]["orders"], 2)
    assert any(row["product_id"] == product["id"] for row in after["best_sellers"])
    series_total = round(sum(row["revenue"] for row in after["series"]), 2)
    assert series_total == round(after["totals"]["revenue"], 2)

    client.patch(
        f"/api/shops/{SLUG}/orders/{first['id']}",
        headers=auth,
        json={"status": "cancelled", "cancel_reason": "العميل غيّر رأيه"},
    )
    cancelled = client.get(f"/api/shops/{SLUG}/reports?days=30", headers=auth).json()
    assert cancelled["totals"]["orders"] == after["totals"]["orders"] - 1
    assert round(cancelled["totals"]["revenue"], 2) == round(after["totals"]["revenue"] - price * 2, 2)
    assert cancelled["totals"]["cancelled"] >= 1
    client.patch(
        f"/api/shops/{SLUG}/orders/{second['id']}", headers=auth, json={"status": "delivered"}
    )


def test_low_stock_flags_a_product_at_its_line(client, auth):
    product = _product(client)
    client.patch(
        f"/api/shops/{SLUG}/products/{product['id']}", headers=auth, json={"stock": 1}
    )
    alerts = client.get(f"/api/shops/{SLUG}/alerts", headers=auth).json()
    assert alerts["low_stock_threshold"] >= 1
    assert any(row["id"] == product["id"] for row in alerts["low_stock"])
    dashboard = client.get(f"/api/shops/{SLUG}/dashboard", headers=auth).json()
    assert any(row["id"] == product["id"] for row in dashboard["alerts"]["low_stock"])

    # A product can carry its own line.
    client.patch(f"/api/shops/{SLUG}/products/{product['id']}/threshold", headers=auth, json={"threshold": 0})
    alerts = client.get(f"/api/shops/{SLUG}/alerts", headers=auth).json()
    assert not any(row["id"] == product["id"] for row in alerts["low_stock"])
    client.patch(f"/api/shops/{SLUG}/products/{product['id']}", headers=auth, json={"stock": 5})
    client.patch(f"/api/shops/{SLUG}/products/{product['id']}/threshold", headers=auth, json={"threshold": None})


def test_the_export_files_carry_the_real_rows_in_the_asked_language(client, auth):
    orders = client.get(f"/api/shops/{SLUG}/orders", headers=auth).json()
    response = client.get(f"/api/shops/{SLUG}/export/orders.csv?lang=ar", headers=auth)
    assert response.status_code == 200
    assert "text/csv" in response.headers["content-type"]
    assert response.headers["content-disposition"].endswith('.csv"')
    text = response.content.decode("utf-8-sig")
    rows = list(csv.reader(io.StringIO(text)))
    assert rows[0][0] == "الطلب"
    assert len(rows) - 1 == len(orders)

    english = client.get(f"/api/shops/{SLUG}/export/products.csv?lang=en", headers=auth)
    assert english.status_code == 200
    en_rows = list(csv.reader(io.StringIO(english.content.decode("utf-8-sig"))))
    assert en_rows[0][0] == "Name"
    products = client.get(f"/api/shops/{SLUG}/products", headers=auth).json()
    assert len(en_rows) - 1 == len(products)

    arabic = client.get(f"/api/shops/{SLUG}/export/products.csv?lang=ar", headers=auth)
    ar_rows = list(csv.reader(io.StringIO(arabic.content.decode("utf-8-sig"))))
    assert ar_rows[0][0] == "الاسم"


def test_a_new_order_records_how_the_owner_was_told(client, auth):
    client.patch(f"/api/shops/{SLUG}/alerts", headers=auth, json={"owner_phone": ""})
    product = _product(client)
    placed = _order(client, product).json()
    assert placed["notice_channel"] in ("email", "dashboard")
    if placed["notice_channel"] == "dashboard":
        assert placed["notice_sent"] is False
        assert "لوحة المتجر" in placed["notice_detail"]
    orders = client.get(f"/api/shops/{SLUG}/orders", headers=auth).json()
    row = next(order for order in orders if order["id"] == placed["id"])
    assert row["notice_channel"] == placed["notice_channel"]
    assert row["notice_detail"]
