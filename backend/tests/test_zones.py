"""Delivery areas: the merchant's own list, and what the buyer is charged.

Every case here runs against the real API: the demo shop owns the areas, a
buyer places an order against one of them, and the public payload is what the
shop page and the checkout read.
"""

from __future__ import annotations


def _zone(client, auth, **overrides) -> dict:
    payload = {
        "name_ar": "المنصورة",
        "name_en": "Mansoura",
        "fee": 25,
        "days_min": 1,
        "days_max": 2,
        **overrides,
    }
    answer = client.post("/api/shops/dokkan/zones", json=payload, headers=auth)
    assert answer.status_code == 201, answer.text
    return answer.json()


def test_an_area_carries_its_own_name_fee_and_days(client, auth):
    zone = _zone(client, auth, name_ar="طلخا", name_en="Talkha", fee=30, days_min=2, days_max=3)
    assert zone["name_ar"] == "طلخا"
    assert zone["name_en"] == "Talkha"
    assert zone["fee"] == 30
    assert zone["days_min"] == 2
    assert zone["days_max"] == 3


def test_the_english_name_falls_back_to_the_arabic_one(client, auth):
    zone = _zone(client, auth, name_ar="دكرنس", name_en="")
    assert zone["name_en"] == "دكرنس"


def test_a_name_longer_than_eighty_characters_is_refused(client, auth):
    answer = client.post("/api/shops/dokkan/zones", json={"name_ar": "ا" * 81, "fee": 10}, headers=auth)
    assert answer.status_code == 422


def test_many_areas_are_accepted_and_all_reach_the_buyer(client, auth):
    start = len(client.get("/api/shops/dokkan/zones", headers=auth).json())
    names = ["أجا", "بلقاس", "شربين", "ميت غمر", "السنبلاوين", "تمي الأمديد", "الجمالية", "نبروه",
             "ميت سلسيل", "جمصة", "بلطيم", "كفر الشيخ"]
    for index, name in enumerate(names):
        _zone(client, auth, name_ar=name, name_en=name, fee=20 + index, days_min=1, days_max=1 + index % 5)

    listed = client.get("/api/shops/dokkan/zones", headers=auth).json()
    assert len(listed) == start + len(names)

    public = client.get("/api/public/shops/dokkan").json()
    assert len(public["zones"]) == len(listed)
    by_name = {zone["name_ar"]: zone for zone in public["zones"]}
    assert by_name["كفر الشيخ"]["fee"] == 31
    assert all(zone["days_min"] <= zone["days_max"] for zone in public["zones"])


def test_an_area_can_be_edited_in_place(client, auth):
    zone = _zone(client, auth, name_ar="ميت غمر", fee=35, days_min=2, days_max=4)
    answer = client.put(
        f"/api/shops/dokkan/zones/{zone['id']}",
        json={"name_ar": "ميت غمر", "name_en": "Mit Ghamr", "fee": 45, "days_min": 3, "days_max": 5},
        headers=auth,
    )
    assert answer.status_code == 200, answer.text
    edited = answer.json()
    assert (edited["fee"], edited["days_min"], edited["days_max"]) == (45, 3, 5)

    listed = {row["id"]: row for row in client.get("/api/shops/dokkan/zones", headers=auth).json()}
    assert listed[zone["id"]]["fee"] == 45

    public = {row["id"]: row for row in client.get("/api/public/shops/dokkan").json()["zones"]}
    assert public[zone["id"]]["days_max"] == 5


def test_an_edit_cannot_leave_the_window_backwards(client, auth):
    zone = _zone(client, auth, days_min=1, days_max=2)
    answer = client.put(
        f"/api/shops/dokkan/zones/{zone['id']}",
        json={"name_ar": "المنصورة", "name_en": "Mansoura", "fee": 25, "days_min": 9, "days_max": 2},
        headers=auth,
    )
    assert answer.status_code == 200
    assert answer.json()["days_min"] == 9
    assert answer.json()["days_max"] == 9


def test_another_owner_cannot_touch_an_area(client, auth):
    zone = _zone(client, auth, name_ar="مين؟")
    made = client.post(
        "/api/auth/signup",
        json={
            "name": "تاجر تاني",
            "email": "other-owner@nour.test",
            "password": "other-shop-2026",
            "account_type": "merchant",
            "shop_name": "متجر تاني",
        },
    )
    assert made.status_code == 200, made.text
    other = {"Authorization": f"Bearer {made.json()['access_token']}"}
    answer = client.put(
        f"/api/shops/dokkan/zones/{zone['id']}",
        json={"name_ar": "مسروقة", "fee": 0, "days_min": 1, "days_max": 1},
        headers=other,
    )
    assert answer.status_code in (403, 404)


def test_an_area_can_be_deleted(client, auth):
    zone = _zone(client, auth, name_ar="هتتشال")
    assert client.delete(f"/api/shops/dokkan/zones/{zone['id']}", headers=auth).status_code == 204
    listed = client.get("/api/shops/dokkan/zones", headers=auth).json()
    assert zone["id"] not in [row["id"] for row in listed]
    public = client.get("/api/public/shops/dokkan").json()
    assert zone["id"] not in [row["id"] for row in public["zones"]]


def _in_stock(client) -> tuple[int, float]:
    public = client.get("/api/public/shops/dokkan").json()
    product = next(item for item in public["products"] if item["stock"] > 0)
    return product["id"], float(product["price"])


def _order(client, zone_id=None) -> dict:
    product_id, _price = _in_stock(client)
    body = {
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
        "items": [{"product_id": product_id, "quantity": 1}]}
    if zone_id is not None:
        body["shipping_zone_id"] = zone_id
    answer = client.post("/api/public/shops/dokkan/orders", json=body)
    assert answer.status_code == 200, answer.text
    return answer.json()


def test_the_buyers_area_and_its_fee_are_on_the_order(client, auth):
    zone = _zone(client, auth, name_ar="المنصورة", name_en="Mansoura", fee=25, days_min=1, days_max=2)
    _product_id, price = _in_stock(client)
    order = _order(client, zone["id"])
    assert order["shipping_fee"] == 25
    assert order["shipping_area_ar"] == "المنصورة"
    assert order["shipping_days"] == "1-2"
    # The fee is part of the number the buyer pays, not a separate surprise.
    assert order["total"] == price + 25


def test_an_order_without_an_area_carries_no_fee(client):
    _product_id, price = _in_stock(client)
    order = _order(client)
    assert order["shipping_fee"] == 0
    assert order["total"] == price
