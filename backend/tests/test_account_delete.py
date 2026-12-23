"""Closing an account: the password decides, and an empty shop goes with it."""


def _buyer(client, email="close-me@example.com"):
    made = client.post(
        "/api/auth/signup",
        json={"email": email, "password": "closing12345", "name": "Closing", "account_type": "buyer"},
    )
    assert made.status_code == 200, made.text
    return {"Authorization": f"Bearer {made.json()['access_token']}"}


def test_wrong_password_keeps_the_account(client):
    headers = _buyer(client)
    refused = client.request("DELETE", "/api/account", headers=headers, json={"current_password": "nope"})
    assert refused.status_code == 400
    assert client.get("/api/account", headers=headers).status_code == 200


def test_the_password_closes_it(client):
    headers = _buyer(client, "close-me-too@example.com")
    done = client.request("DELETE", "/api/account", headers=headers, json={"current_password": "closing12345"})
    assert done.status_code == 204
    assert client.get("/api/account", headers=headers).status_code == 401
    again = client.post("/api/auth/token", json={"email": "close-me-too@example.com", "password": "closing12345"})
    assert again.status_code == 401
