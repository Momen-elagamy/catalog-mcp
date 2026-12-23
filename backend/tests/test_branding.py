"""The owner edits the store's own face: name, logo, badge, handles, address."""

import pytest

from app.seed import SHOP

PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06"
    b"\x00\x00\x00\x1f\x15\xc4\x89\x00\x00\x00\nIDATx\x9cc\x00\x01\x00\x00\x05\x00"
    b"\x01\r\n-\xb4\x00\x00\x00\x00IEND\xaeB`\x82"
)


@pytest.fixture()
def shop_reset(client, auth):
    """Every test here starts and ends on the seeded shop, so nothing leaks.

    The shop is found through the owner's own list, not assumed to be on
    "dokkan": a test that renamed it and failed part-way would otherwise leave
    the rest of the session patching an address that no longer answers.
    """

    def reset():
        shops = client.get("/api/shops", headers=auth).json()
        slug = next((shop["slug"] for shop in shops if shop["slug"] == "dokkan"), shops[0]["slug"] if shops else "dokkan")
        patched = client.patch(
            f"/api/shops/{slug}",
            headers=auth,
            json={
                "name": SHOP["name_ar"],
                "name_en": SHOP["name_en"],
                "contact": SHOP["contact"],
                "contact_en": SHOP["contact_en"],
                "policy": SHOP["policy"],
                "policy_en": SHOP["policy_en"],
                "instapay_handle": SHOP["instapay_handle"],
                "vodafone_cash": SHOP["vodafone_cash"],
                "badge": "",
                "tagline": "",
                "tagline_en": "",
                "new_slug": "dokkan",
            },
        )
        # Whatever the patch answered with is the address the logo lives on now.
        current = patched.json()["slug"] if patched.status_code == 200 else slug
        client.delete(f"/api/shops/{current}/logo", headers=auth)

    reset()
    yield
    reset()


def test_owner_can_change_every_visible_piece_of_the_store(client, auth, shop_reset):
    patched = client.patch(
        "/api/shops/dokkan",
        headers=auth,
        json={
            "name": "دكان العناية",
            "name_en": "Dokkan Care",
            "badge": "دع",
            "tagline": "عناية يومية بأسعار واضحة",
            "tagline_en": "Daily care at clear prices",
            "contact": "واتساب ‎+20 100 111 2222",
            "contact_en": "WhatsApp ‎+20 100 111 2222",
            "instapay_handle": "dokkan-care@instapay",
            "vodafone_cash": "01011112222",
        },
    )
    assert patched.status_code == 200, patched.text
    body = patched.json()
    assert body["name_ar"] == "دكان العناية"
    assert body["name_en"] == "Dokkan Care"
    assert body["badge"] == "دع"
    assert body["tagline_ar"] == "عناية يومية بأسعار واضحة"
    assert body["tagline_en"] == "Daily care at clear prices"
    assert body["instapay_handle"] == "dokkan-care@instapay"

    public = client.get("/api/public/shops/dokkan").json()
    assert public["name_ar"] == "دكان العناية"
    assert public["badge"] == "دع"
    assert public["tagline"] == "عناية يومية بأسعار واضحة"
    assert public["tagline_en"] == "Daily care at clear prices"

    # The page reads the same values after a reload, not just the response.
    again = client.get("/api/shops/dokkan", headers=auth).json()
    assert again["name_ar"] == "دكان العناية"
    assert again["tagline_en"] == "Daily care at clear prices"


def test_logo_upload_shows_up_on_the_public_shop(client, auth, shop_reset):
    uploaded = client.post(
        "/api/shops/dokkan/logo",
        headers=auth,
        files={"file": ("logo.png", PNG, "image/png")},
    )
    assert uploaded.status_code == 200, uploaded.text
    assert uploaded.json()["has_logo"] is True
    assert uploaded.json()["logo_version"] > 0

    logo = client.get("/shops/dokkan/logo")
    assert logo.status_code == 200
    assert logo.headers["content-type"].startswith("image/png")
    assert logo.content == PNG

    public = client.get("/api/public/shops/dokkan").json()
    assert public["logo"].startswith("/shops/dokkan/logo?v=")

    removed = client.delete("/api/shops/dokkan/logo", headers=auth)
    assert removed.status_code == 200
    assert removed.json()["has_logo"] is False
    assert client.get("/shops/dokkan/logo").status_code == 404
    assert client.get("/api/public/shops/dokkan").json()["logo"] == ""


def test_a_bad_logo_file_is_rejected_cleanly(client, auth, shop_reset):
    wrong_type = client.post(
        "/api/shops/dokkan/logo",
        headers=auth,
        files={"file": ("logo.txt", b"not an image", "text/plain")},
    )
    assert wrong_type.status_code == 415
    assert wrong_type.json()["detail"] == "logo_bad_type"

    too_big = client.post(
        "/api/shops/dokkan/logo",
        headers=auth,
        files={"file": ("logo.png", b"x" * (2 * 1024 * 1024 + 1), "image/png")},
    )
    assert too_big.status_code == 413
    assert too_big.json()["detail"] == "logo_too_large"

    # A rejected upload leaves the shop exactly as it was.
    assert client.get("/api/shops/dokkan", headers=auth).json()["has_logo"] is False


def test_changing_the_address_keeps_the_old_link_working(client, auth, shop_reset):
    changed = client.patch("/api/shops/dokkan", headers=auth, json={"new_slug": "dokkan-store"})
    assert changed.status_code == 200, changed.text
    assert changed.json()["slug"] == "dokkan-store"

    # The shop answers on the new address.
    assert client.get("/api/public/shops/dokkan-store").status_code == 200
    assert client.get("/api/public/shops/dokkan").status_code == 404

    # A plain page request on the old address redirects to the new one.
    redirect = client.get("/shops/dokkan", follow_redirects=False)
    assert redirect.status_code == 307
    assert redirect.headers["location"] == "/shops/dokkan-store"

    # And an old deep link keeps its tail.
    deep = client.get("/shops/dokkan/order/abc", follow_redirects=False)
    assert deep.status_code == 307
    assert deep.headers["location"] == "/shops/dokkan-store/order/abc"

    back = client.patch("/api/shops/dokkan-store", headers=auth, json={"new_slug": "dokkan"})
    assert back.status_code == 200
    assert back.json()["slug"] == "dokkan"


def test_bad_addresses_are_refused(client, auth, shop_reset):
    assert client.patch("/api/shops/dokkan", headers=auth, json={"new_slug": "Two Words"}).status_code == 422
    assert client.patch("/api/shops/dokkan", headers=auth, json={"new_slug": "api"}).status_code == 422
    assert client.patch("/api/shops/dokkan", headers=auth, json={"new_slug": "ab"}).status_code == 422
    # A refused change leaves the shop on its address.
    assert client.get("/api/shops/dokkan", headers=auth).json()["slug"] == "dokkan"
    # A shop may take back an address it used before.
    assert client.patch("/api/shops/dokkan", headers=auth, json={"new_slug": "dokkan-old"}).status_code == 200
    back = client.patch("/api/shops/dokkan-old", headers=auth, json={"new_slug": "dokkan"})
    assert back.status_code == 200
    assert back.json()["slug"] == "dokkan"


def test_only_the_owner_can_edit_the_store(client, shop_reset):
    anonymous = client.patch("/api/shops/dokkan", json={"name": "Not mine"})
    assert anonymous.status_code == 401
    assert client.post("/api/shops/dokkan/logo", files={"file": ("a.png", PNG, "image/png")}).status_code == 401


def test_the_merchant_picks_which_product_leads_the_shop(client, auth, shop_reset):
    products = client.get("/api/public/shops/dokkan").json()["products"]
    chosen = products[-1]

    patched = client.patch("/api/shops/dokkan", headers=auth, json={"hero_product_id": chosen["id"]})
    assert patched.status_code == 200, patched.text
    assert patched.json()["hero_product_id"] == chosen["id"]
    assert client.get("/api/public/shops/dokkan").json()["hero_product_id"] == chosen["id"]

    # Automatic is the empty choice, and a product from another shop is refused.
    assert client.patch("/api/shops/dokkan", headers=auth, json={"hero_product_id": 0}).json()["hero_product_id"] is None
    assert client.patch("/api/shops/dokkan", headers=auth, json={"hero_product_id": 999999}).status_code == 422
