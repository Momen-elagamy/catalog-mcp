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
