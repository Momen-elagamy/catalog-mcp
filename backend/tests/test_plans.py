"""Plans, the limit that actually refuses, and the admin who turns a plan on."""

import pytest

from app.db import SessionLocal
from app.models import User
from app.security import hash_password


@pytest.fixture()
def admin_headers(client):
    with SessionLocal() as db:
        user = db.query(User).filter_by(email="admin@test.local").first()
        if user is None:
            user = User(
                email="admin@test.local",
                password_hash=hash_password("adminpass12345"),
                name="Admin",
                role="admin",
                is_verified=True,
            )
            db.add(user)
            db.commit()
    token = client.post(
        "/api/auth/token", json={"email": "admin@test.local", "password": "adminpass12345"}
    ).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_the_owner_sees_the_plan_the_limits_and_the_usage(client, auth):
    body = client.get("/api/shops/dokkan/plan", headers=auth).json()
    assert body["plan"] == "free"
    assert body["limits"]["products"] == 20
    assert body["usage"]["products"] >= 15
    assert body["products_left"] == 20 - body["usage"]["products"]
    assert body["upgrade"]["plan"] == "pro"
    assert body["upgrade"]["price"] == 299
    assert body["instructions"]["provider"] == "manual"


def test_the_free_limit_is_a_real_gate(client, auth):
    state = client.get("/api/shops/dokkan/plan", headers=auth).json()
    for index in range(state["products_left"]):
        created = client.post(
            "/api/shops/dokkan/products",
            headers=auth,
            json={"name": f"منتج تجريبي {index}", "price": 50, "stock": 1},
        )
        assert created.status_code == 201, created.text

    refused = client.post(
        "/api/shops/dokkan/products", headers=auth, json={"name": "منتج فوق الحد", "price": 50, "stock": 1}
    )
    assert refused.status_code == 402
    assert refused.json()["detail"] == "plan_limit_products"

    after = client.get("/api/shops/dokkan/plan", headers=auth).json()
    assert after["at_product_limit"] is True
    assert after["products_left"] == 0


def test_a_transfer_request_waits_for_an_admin(client, auth, admin_headers):
    created = client.post(
        "/api/shops/dokkan/plan/requests",
        headers=auth,
        json={"method": "instapay", "reference": "INSTA-778812", "note": "حوّلت من إنستاباي"},
    )
    assert created.status_code == 201, created.text
    request = created.json()
    assert request["status"] == "pending"
    assert request["amount"] == 299

    # One open request at a time, and no reference means no request.
    assert (
        client.post(
            "/api/shops/dokkan/plan/requests", headers=auth, json={"method": "instapay", "reference": "x"}
        ).status_code
        == 409
    )

    pending = client.get("/api/admin/plan-requests", headers=admin_headers).json()
    assert any(row["id"] == request["id"] for row in pending)

    # A shop owner is not an admin.
    assert client.get("/api/admin/plan-requests", headers=auth).status_code == 403

    rejected = client.post(
        f"/api/admin/plan-requests/{request['id']}/decide", headers=admin_headers, json={"approve": False}
    )
    assert rejected.status_code == 200
    assert rejected.json()["status"] == "rejected"
    assert client.get("/api/shops/dokkan/plan", headers=auth).json()["plan"] == "free"


def test_approval_turns_the_paid_plan_on_and_lifts_the_limit(client, auth, admin_headers):
    second = client.post(
        "/api/shops/dokkan/plan/requests",
        headers=auth,
        json={"method": "vodafone_cash", "reference": "VF-99120"},
    )
    assert second.status_code == 201, second.text
    request_id = second.json()["id"]

    approved = client.post(
        f"/api/admin/plan-requests/{request_id}/decide", headers=admin_headers, json={"approve": True}
    )
    assert approved.status_code == 200
    assert approved.json()["status"] == "approved"

    plan = client.get("/api/shops/dokkan/plan", headers=auth).json()
    assert plan["plan"] == "pro"
    assert plan["limits"]["products"] == 500
    assert plan["at_product_limit"] is False
    assert plan["expires_at"]

    # The gate is open again.
    created = client.post(
        "/api/shops/dokkan/products", headers=auth, json={"name": "منتج بعد الترقية", "price": 60, "stock": 2}
    )
    assert created.status_code == 201, created.text

    # A second decision on the same request is refused.
    assert (
        client.post(
            f"/api/admin/plan-requests/{request_id}/decide", headers=admin_headers, json={"approve": True}
        ).status_code
        == 409
    )


def test_a_lapsed_paid_plan_falls_back_to_free(client, auth):
    from datetime import datetime, timedelta, timezone

    from sqlalchemy import select

    from app.models import Shop, ShopPlan

    with SessionLocal() as db:
        shop = db.scalar(select(Shop).where(Shop.slug == "dokkan"))
        row = db.scalar(select(ShopPlan).where(ShopPlan.shop_id == shop.id))
        row.expires_at = datetime.now(timezone.utc) - timedelta(days=1)
        db.commit()

    plan = client.get("/api/shops/dokkan/plan", headers=auth).json()
    assert plan["plan"] == "free"
    assert plan["limits"]["products"] == 20
