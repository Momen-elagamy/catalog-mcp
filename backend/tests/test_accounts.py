"""Accounts, orders, admin and product photos, end to end against the real app."""

import base64

PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
)


def _signup(client, email="nour@example.com", password="secret12345", shop="Nour Skincare"):
    response = client.post(
        "/api/auth/signup",
        json={"name": "Nour", "email": email, "password": password, "shop_name": shop},
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_signup_needs_the_code_before_the_account_works(client, email_delivery):
    sent = _signup(client)
    assert sent["dev_code"]

    blocked = client.post("/api/auth/token", json={"email": "nour@example.com", "password": "secret12345"})
    assert blocked.status_code == 403
    assert "verify" in blocked.json()["detail"].lower()

    wrong = client.post("/api/auth/verify", json={"email": "nour@example.com", "code": "000000"})
    assert wrong.status_code == 400

    ok = client.post("/api/auth/verify", json={"email": "nour@example.com", "code": sent["dev_code"]})
    assert ok.status_code == 200, ok.text
    body = ok.json()
    assert body["access_token"]
    assert body["shop_slug"] == "nour-skincare"

    signed_in = client.post("/api/auth/token", json={"email": "nour@example.com", "password": "secret12345"})
    assert signed_in.status_code == 200


def test_a_new_account_starts_with_an_empty_shop_of_its_own(client):
    """Signing up is all it takes: the shop exists, empty, and only theirs."""
    email = "new-shop@example.com"
    signed = client.post(
        "/api/auth/signup",
        json={"name": "هدى", "email": email, "password": "secret12345", "shop_name": "متجر هدى"},
    )
    assert signed.status_code == 200, signed.text
    body = signed.json()
    # No sender on this deployment: the account is signed in at once, unverified,
    # as a plain owner.
    assert body["email_delivery"] is False
    assert body["access_token"]
    assert body["role"] == "owner"
    headers = {"Authorization": f"Bearer {body['access_token']}"}
    shops = client.get("/api/shops", headers=headers).json()
    assert len(shops) == 1
    assert shops[0]["name_ar"] == "متجر هدى"
    assert client.get(f"/api/shops/{shops[0]['slug']}/products", headers=headers).json() == []
    # Password reset says plainly that email is not wired up, instead of failing silently.
    assert client.post("/api/auth/forgot", json={"email": email}).status_code == 503


def test_duplicate_signup_is_refused(client):
    again = client.post(
        "/api/auth/signup",
        json={"name": "Nour", "email": "nour@example.com", "password": "secret12345", "shop_name": "Nour"},
    )
    assert again.status_code == 409


def test_password_reset_by_code(client, email_delivery):
    sent = client.post("/api/auth/forgot", json={"email": "nour@example.com"})
    assert sent.status_code == 200
    code = sent.json()["dev_code"]
    reset = client.post(
        "/api/auth/reset",
        json={"email": "nour@example.com", "code": code, "password": "another12345"},
    )
    assert reset.status_code == 200
    assert client.post("/api/auth/token", json={"email": "nour@example.com", "password": "another12345"}).status_code == 200


def test_a_buyer_order_lands_on_the_owner_dashboard(client, auth):
    products = client.get("/api/shops/dokkan/products", headers=auth).json()
    in_stock = next(p for p in products if p["stock"] > 0)

    placed = client.post(
        "/api/public/shops/dokkan/orders",
        json={
            "name": "Sara",
            "phone": "01000000000",
            "note": "call before",
            "governorate": "الدقهلية",
            "city": "المنصورة",
            "area": "حي المثال",
            "street": "شارع المثال",
            "building": "12",
            "items": [{"product_id": in_stock["id"], "quantity": 2}],
        },
    )
    assert placed.status_code == 200, placed.text
    order = placed.json()
    assert order["total"] == in_stock["price"] * 2
    assert order["status"] == "new"

    listed = client.get("/api/shops/dokkan/orders", headers=auth).json()
    assert any(row["id"] == order["id"] for row in listed)

    confirmed = client.patch(f"/api/shops/dokkan/orders/{order['id']}", json={"status": "preparing"}, headers=auth)
    assert confirmed.status_code == 200
    assert confirmed.json()["status"] == "preparing"


def test_an_out_of_stock_item_cannot_be_ordered(client, auth):
    products = client.get("/api/shops/dokkan/products", headers=auth).json()
    empty = next(p for p in products if p["stock"] == 0)
    response = client.post(
        "/api/public/shops/dokkan/orders",
        json={"name": "Sara", "phone": "0100", "note": "", "governorate": "الدقهلية", "city": "المنصورة", "area": "حي المثال", "street": "شارع المثال", "building": "12", "items": [{"product_id": empty["id"], "quantity": 1}]},
    )
    assert response.status_code == 409


def test_admin_area_is_for_admins_only(client, auth, email_delivery):
    anonymous = client.get("/api/admin/overview")
    assert anonymous.status_code == 401

    nour = client.post("/api/auth/token", json={"email": "nour@example.com", "password": "another12345"})
    headers = {"Authorization": f"Bearer {nour.json()['access_token']}"}
    assert client.get("/api/admin/overview", headers=headers).status_code == 403


def test_product_photo_round_trip(client, auth):
    products = client.get("/api/shops/dokkan/products", headers=auth).json()
    target = products[0]

    uploaded = client.post(
        f"/api/shops/dokkan/products/{target['id']}/image",
        files={"file": ("photo.png", PNG, "image/png")},
        headers=auth,
    )
    assert uploaded.status_code == 200, uploaded.text
    assert uploaded.json()["has_image"] is True

    image = client.get(f"/shops/dokkan/products/{target['id']}/image")
    assert image.status_code == 200
    assert image.headers["content-type"].startswith("image/")

    public = client.get("/api/public/shops/dokkan").json()
    row = next(p for p in public["products"] if p["id"] == target["id"])
    assert row["image"].startswith(f"/shops/dokkan/products/{target['id']}/image")

    removed = client.delete(f"/api/shops/dokkan/products/{target['id']}/image", headers=auth)
    assert removed.status_code == 200
    assert client.get(f"/shops/dokkan/products/{target['id']}/image").status_code == 404


def test_a_hosted_photo_url_is_used_when_there_is_no_upload(client, auth):
    products = client.get("/api/shops/dokkan/products", headers=auth).json()
    target = products[1]
    # The demo seed may ship a photograph for this product; the case under test
    # is a product with no stored image at all.
    client.delete(f"/api/shops/dokkan/products/{target['id']}/image", headers=auth)
    patched = client.patch(
        f"/api/shops/dokkan/products/{target['id']}",
        json={"image_url": "https://cdn.example.com/photo.jpg"},
        headers=auth,
    )
    assert patched.status_code == 200
    public = client.get("/api/public/shops/dokkan").json()
    row = next(p for p in public["products"] if p["id"] == target["id"])
    assert row["image"] == "https://cdn.example.com/photo.jpg"
