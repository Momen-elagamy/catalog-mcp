"""An account's own settings: its name, its photo, and its password.

The password case is the one that matters: knowing the current password is
required, and changing it ends every session opened with the old one while the
session that changed it keeps working.
"""

import base64

PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
)


def _signed_up(client, email="settings@example.com", password="secret12345"):
    response = client.post(
        "/api/auth/signup",
        json={"name": "Sara", "email": email, "password": password, "shop_name": "Sara Shop"},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["access_token"], body
    return {"Authorization": f"Bearer {body['access_token']}"}, body["access_token"]


def test_the_account_reads_itself(client):
    headers, _ = _signed_up(client)
    me = client.get("/api/account", headers=headers)
    assert me.status_code == 200, me.text
    body = me.json()
    assert body["email"] == "settings@example.com"
    assert body["name"] == "Sara"
    assert body["has_avatar"] is False


def test_the_name_can_be_changed_and_an_empty_one_refused(client):
    headers, _ = _signed_up(client, email="rename@example.com")
    renamed = client.patch("/api/account", json={"name": "سارة"}, headers=headers)
    assert renamed.status_code == 200, renamed.text
    assert renamed.json()["name"] == "سارة"

    blank = client.patch("/api/account", json={"name": "   "}, headers=headers)
    assert blank.status_code in (400, 422)


def test_a_photo_is_stored_with_the_type_the_bytes_prove(client):
    headers, _ = _signed_up(client, email="photo@example.com")
    uploaded = client.post(
        "/api/account/avatar",
        files={"file": ("me.png", PNG, "image/png")},
        headers=headers,
    )
    assert uploaded.status_code == 200, uploaded.text
    assert uploaded.json()["has_avatar"] is True

    photo = client.get("/api/account/avatar", headers=headers)
    assert photo.status_code == 200
    assert photo.headers["content-type"] == "image/png"
    assert photo.content == PNG

    # A file that claims to be an image and is really markup is refused.
    fake = client.post(
        "/api/account/avatar",
        files={"file": ("me.png", b"<html><script>alert(1)</script></html>", "image/png")},
        headers=headers,
    )
    assert fake.status_code == 415

    removed = client.delete("/api/account/avatar", headers=headers)
    assert removed.status_code == 200
    assert removed.json()["has_avatar"] is False
    assert client.get("/api/account/avatar", headers=headers).status_code == 404


def test_the_photo_belongs_to_the_account_that_uploaded_it(client):
    owner, _ = _signed_up(client, email="owner-photo@example.com")
    client.post("/api/account/avatar", files={"file": ("me.png", PNG, "image/png")}, headers=owner)
    other, _ = _signed_up(client, email="other-photo@example.com")
    assert client.get("/api/account/avatar", headers=other).status_code == 404
    assert client.get("/api/account/avatar").status_code == 401


def test_changing_the_password_needs_the_current_one(client):
    headers, _ = _signed_up(client, email="pw@example.com", password="secret12345")
    wrong = client.post(
        "/api/account/password",
        json={"current_password": "not-my-password", "new_password": "newsecret123"},
        headers=headers,
    )
    assert wrong.status_code == 400
    same = client.post(
        "/api/account/password",
        json={"current_password": "secret12345", "new_password": "secret12345"},
        headers=headers,
    )
    assert same.status_code == 400


def test_a_new_password_ends_the_other_sessions_and_keeps_this_one(client):
    headers, old_token = _signed_up(client, email="sessions@example.com", password="secret12345")
    changed = client.post(
        "/api/account/password",
        json={"current_password": "secret12345", "new_password": "brandnew12345"},
        headers=headers,
    )
    assert changed.status_code == 200, changed.text
    fresh = changed.json()["access_token"]
    assert fresh and fresh != old_token

    # The token that made the change still works; the one it replaced does not.
    assert client.get("/api/account", headers={"Authorization": f"Bearer {fresh}"}).status_code == 200
    assert client.get("/api/account", headers={"Authorization": f"Bearer {old_token}"}).status_code == 401

    # And the old password no longer signs in.
    assert (
        client.post("/api/auth/token", json={"email": "sessions@example.com", "password": "secret12345"}).status_code
        == 401
    )
    signed = client.post("/api/auth/token", json={"email": "sessions@example.com", "password": "brandnew12345"})
    assert signed.status_code == 200
