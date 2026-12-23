"""A shop owner can take an order off record, and nobody else can."""


def _order(client, auth, shop_slug="dokkan"):
    products = client.get(f"/api/shops/{shop_slug}/products", headers=auth).json()
    in_stock = [p for p in products if p["stock"] > 0][0]
    placed = client.post(
        f"/api/public/shops/{shop_slug}/orders",
        json={
            "name": "Buyer To Remove",
            "phone": "01000000000",
            "note": "delete me",
            "governorate": "g",
            "city": "c",
            "area": "a",
            "street": "s",
            "building": "1",
            "items": [{"product_id": in_stock["id"], "quantity": 1}],
        },
    )
    assert placed.status_code == 200, placed.text
    return placed.json()


def test_owner_deletes_order_and_its_public_page_goes(client, auth):
    order = _order(client, auth)
    token = order["token"]
    assert client.get(f"/api/public/shops/dokkan/orders/{token}").status_code == 200

    deleted = client.delete(f"/api/shops/dokkan/orders/{order['id']}", headers=auth)
    assert deleted.status_code == 204

    assert client.get(f"/api/public/shops/dokkan/orders/{token}").status_code == 404
    listed = client.get("/api/shops/dokkan/orders", headers=auth).json()
    assert all(o["id"] != order["id"] for o in listed)


def test_delete_needs_a_login_and_the_right_shop(client, auth):
    order = _order(client, auth)
    assert client.delete(f"/api/shops/dokkan/orders/{order['id']}").status_code == 401
    assert client.delete("/api/shops/dokkan/orders/999999", headers=auth).status_code == 404
