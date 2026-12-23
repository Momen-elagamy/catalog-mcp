"""The two doors that must stay shut: no codes in responses, no role without proof."""

import os

from app.config import get_settings


def test_signup_does_not_grant_admin_on_a_typed_address(client, monkeypatch, email_delivery):
    """Typing the configured admin address gets no role until the code comes back."""
    monkeypatch.setenv("ADMIN_EMAIL", "boss@example.com")
    get_settings.cache_clear()

    sent = client.post(
        "/api/auth/signup",
        json={"email": "boss@example.com", "name": "Boss", "password": "Passw0rd!23", "shop_name": "متجر"},
    )
    assert sent.status_code == 200, sent.text

    # Unverified: no session at all, so nothing privileged is reachable.
    blocked = client.post("/api/auth/token", json={"email": "boss@example.com", "password": "Passw0rd!23"})
    assert blocked.status_code == 403

    code = sent.json().get("dev_code")
    assert code, "tests run with OTP_DEBUG on"
    verified = client.post("/api/auth/verify", json={"email": "boss@example.com", "code": code})
    assert verified.status_code == 200, verified.text
    # Even a proven address does not become admin by itself: admin is a field
    # someone sets on the row.
    assert verified.json()["role"] == "owner"
    get_settings.cache_clear()


def test_admin_is_a_field_someone_sets_on_the_row(client):
    """Promotion by hand works, and only then do admin routes answer."""
    from sqlalchemy import select

    from app.db import SessionLocal
    from app.models import User

    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == "demo@catalog.dev"))
        user.role = "admin"
        db.commit()
        token = client.post("/api/auth/token", json={"email": "demo@catalog.dev", "password": "demo1234"}).json()
        headers = {"Authorization": f"Bearer {token['access_token']}"}
        assert client.get("/api/admin/overview", headers=headers).status_code == 200
        user.role = "owner"
        db.commit()
    assert client.get("/api/admin/overview", headers=headers).status_code == 403


def test_a_verified_owner_cannot_reach_admin(client):
    sent = client.post(
        "/api/auth/signup",
        json={"email": "owner2@example.com", "name": "Owner", "password": "Passw0rd!23", "shop_name": "متجر ثان"},
    )
    assert sent.json()["role"] == "owner"
    token = sent.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    assert client.get("/api/admin/overview", headers=headers).status_code == 403
    assert client.post("/api/admin/users/1/disabled", headers=headers).status_code == 403


def test_no_code_in_the_response_when_debug_is_off(client, monkeypatch):
    monkeypatch.delenv("OTP_DEBUG", raising=False)
    monkeypatch.setenv("OTP_PROVIDER", "console")
    get_settings.cache_clear()
    sent = client.post(
        "/api/auth/signup",
        json={"email": "quiet@example.com", "name": "Quiet", "password": "Passw0rd!23", "shop_name": "متجر ثالث"},
    )
    assert sent.status_code == 200, sent.text
    assert sent.json().get("dev_code") in (None, "")
    get_settings.cache_clear()
    monkeypatch.setenv("OTP_DEBUG", "true")
    get_settings.cache_clear()


def test_the_sign_in_budget_runs_out(client, monkeypatch):
    """A wordlist against one address stops at the tenth try, not the millionth."""
    monkeypatch.setenv("RATE_LIMIT_ENABLED", "true")
    get_settings.cache_clear()
    codes = []
    for attempt in range(12):
        codes.append(
            client.post(
                "/api/auth/token",
                json={"email": "budget@example.com", "password": f"wrong-{attempt}"},
                headers={"x-forwarded-for": "203.0.113.77"},
            ).status_code
        )
    assert codes[-1] == 429
    assert codes[0] == 401
    # A different address is not punished for it.
    other = client.post(
        "/api/auth/token",
        json={"email": "budget@example.com", "password": "wrong-again"},
        headers={"x-forwarded-for": "203.0.113.78"},
    )
    assert other.status_code == 401
    get_settings.cache_clear()
    monkeypatch.setenv("RATE_LIMIT_ENABLED", "false")
    get_settings.cache_clear()


def test_an_unverified_address_does_not_open_someone_elses_orders(client):
    """A typed address is a claim; only the account that placed the order sees it."""
    claimed = client.post(
        "/api/auth/signup",
        json={
            "email": "claims@example.com",
            "name": "Claims",
            "password": "Passw0rd!23",
            "account_type": "buyer",
        },
    ).json()
    assert claimed["access_token"]
    assert claimed["role"] == "buyer"

    # Whatever the other tests have already sold, this one buys what is left.
    catalogue = client.get("/api/public/shops/dokkan").json()["products"]
    pick = max(catalogue, key=lambda row: row["stock"])["id"]
    body = {
        "name": "Guest",
        "phone": "01099887766",
        "email": "claims@example.com",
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
        "items": [{"product_id": pick, "quantity": 1}],
    }
    guest = client.post("/api/public/shops/dokkan/orders", json=body)
    assert guest.status_code == 200, guest.text

    headers = {"Authorization": f"Bearer {claimed['access_token']}"}
    # The address was typed by a stranger, not proven by this account.
    assert client.get("/api/account/orders", headers=headers).json() == []

    # Signed in, the same person's own order is bound to the account id.
    mine = client.post("/api/public/shops/dokkan/orders", headers=headers, json=body)
    assert mine.status_code == 200, mine.text
    listed = client.get("/api/account/orders", headers=headers).json()
    assert [row["id"] for row in listed] == [mine.json()["id"]]

    # Give the stock back: the suite shares one catalogue.
    for token in (guest.json()["token"], mine.json()["token"]):
        client.post(
            f"/api/public/shops/dokkan/orders/{token}/cancel", json={"reason": "test cleanup"}
        )
