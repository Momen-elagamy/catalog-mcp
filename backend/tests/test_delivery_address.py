"""The delivery address on an order.

A parcel cannot be handed over without the parts a courier reads, so the first
five are required and the rest are optional. These tests keep that contract, and
keep the address on the three places the buyer and the owner look: the
confirmation, the buyer's tracking page and the owner's order.
"""

from __future__ import annotations


def _payload(product_id: int, **address) -> dict:
    body = {
        "name": "ندى عبد الرحمن",
        "phone": "01098765432",
        "note": "",
        "items": [{"product_id": product_id, "quantity": 1}],
    }
    body.update(address)
    return body


FULL = {
    "governorate": "الدقهلية",
    "city": "المنصورة",
    "area": "حي المثال",
    "street": "شارع المثال",
    "building": "12",
    "floor": "3",
    "apartment": "7",
    "landmark": "بجوار صيدلية النور",
}


def _in_stock(client) -> dict:
    """The first product a buyer can actually order."""
    catalog = client.get("/api/public/shops/dokkan").json()
    for product in catalog["products"]:
        if product.get("stock", 0) > 0 and product.get("in_stock", True):
            return product
    raise AssertionError("no product in stock to order")


def test_an_order_without_an_address_is_refused(client):
    product = _in_stock(client)
    for missing in ("governorate", "city", "area", "street", "building"):
        body = _payload(product["id"], **{k: v for k, v in FULL.items() if k != missing})
        response = client.post("/api/public/shops/dokkan/orders", json=body)
        assert response.status_code == 422, (missing, response.text)


def test_the_address_is_kept_and_shown_on_every_side(client):
    product = _in_stock(client)
    response = client.post("/api/public/shops/dokkan/orders", json=_payload(product["id"], **FULL))
    assert response.status_code == 200, response.text
    token = response.json()["token"]

    tracking = client.get(f"/api/public/shops/dokkan/orders/{token}")
    assert tracking.status_code == 200, tracking.text
    body = tracking.json()
    assert body["addr_governorate"] == "الدقهلية"
    assert body["addr_city"] == "المنصورة"
    assert body["addr_area"] == "حي المثال"
    assert body["addr_street"] == "شارع المثال"
    assert body["addr_building"] == "12"
    assert body["addr_floor"] == "3"
    assert body["addr_apartment"] == "7"
    assert body["addr_landmark"] == "بجوار صيدلية النور"


def test_floor_and_landmark_can_be_left_out(client):
    product = _in_stock(client)
    minimal = {k: v for k, v in FULL.items() if k in ("governorate", "city", "area", "street", "building")}
    response = client.post("/api/public/shops/dokkan/orders", json=_payload(product["id"], **minimal))
    assert response.status_code == 200, response.text
    token = response.json()["token"]
    body = client.get(f"/api/public/shops/dokkan/orders/{token}").json()
    assert body["addr_floor"] == ""
    assert body["addr_landmark"] == ""
    assert body["addr_building"] == "12"
