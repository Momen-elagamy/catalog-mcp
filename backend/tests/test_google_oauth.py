"""Google sign-in, run end to end against a local stub of Google.

The stub answers the two endpoints the flow calls (token exchange and user
info), so the whole callback runs here: the state cookie, the exchange, the
account lookup, the link and the redirect. No real Google account is involved
and nothing leaves the machine.
"""

from __future__ import annotations

import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest

from app.config import get_settings

PROFILE = {
    "sub": "google-sub-12345",
    "email": "salma@nour.test",
    "email_verified": True,
    "name": "سلمى فؤاد",
}


class _Stub(BaseHTTPRequestHandler):
    """One object, two endpoints: /token and /userinfo."""

    profile = dict(PROFILE)
    token_status = 200

    def log_message(self, *args):  # keep pytest output clean
        return

    def do_POST(self):
        length = int(self.headers.get("Content-Length", "0"))
        self.rfile.read(length)
        if self.path.startswith("/token"):
            body = json.dumps({"access_token": "stub-access-token", "token_type": "Bearer"}).encode()
            self.send_response(self.token_status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        self.send_error(404)

    def do_GET(self):
        if self.path.startswith("/userinfo"):
            body = json.dumps(self.profile).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        self.send_error(404)


@pytest.fixture()
def stub_google(monkeypatch):
    server = HTTPServer(("127.0.0.1", 0), _Stub)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    base = f"http://127.0.0.1:{server.server_port}"
    _Stub.profile = dict(PROFILE)
    _Stub.token_status = 200
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "stub-client-id.apps.googleusercontent.com")
    monkeypatch.setenv("GOOGLE_CLIENT_SECRET", "stub-client-secret")
    monkeypatch.setenv("GOOGLE_AUTH_URL", base + "/authorize")
    monkeypatch.setenv("GOOGLE_TOKEN_URL", base + "/token")
    monkeypatch.setenv("GOOGLE_USERINFO_URL", base + "/userinfo")
    get_settings.cache_clear()
    yield _Stub
    get_settings.cache_clear()
    server.shutdown()


@pytest.fixture()
def no_google(monkeypatch):
    for key in ("GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"):
        monkeypatch.delenv(key, raising=False)
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def _start(client):
    answer = client.get("/api/auth/google/start")
    assert answer.status_code == 200, answer.text
    return answer.json()


def test_start_is_off_without_keys(client, no_google):
    body = _start(client)
    assert body == {"configured": False, "url": None}
    # And the callback refuses rather than half-running.
    assert client.get("/api/auth/google/callback?code=x&state=y").status_code == 501


def test_start_builds_the_consent_url_with_a_state(client, stub_google):
    body = _start(client)
    assert body["configured"] is True
    url = body["url"]
    assert url.startswith("http://127.0.0.1:")
    assert "client_id=stub-client-id" in url
    assert "scope=openid" in url
    assert "state=" in url
    # The same value travels in a cookie, so the callback can prove this
    # browser started the flow.
    assert client.cookies.get("dokkan_google_state")


def test_callback_creates_an_account_and_a_shop(client, stub_google):
    _start(client)
    state = client.cookies.get("dokkan_google_state")
    answer = client.get(f"/api/auth/google/callback?code=stub-code&state={state}", follow_redirects=False)
    assert answer.status_code == 302, answer.text
    location = answer.headers["location"]
    assert location.startswith("/?token=")
    assert "shop=" in location

    token = location.split("token=")[1].split("&")[0]
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "salma@nour.test"
    assert me.json()["shop_slug"]


def test_callback_links_an_existing_account_by_email(client, stub_google):
    # An account that already exists with this address, made by password.
    stub_google.profile = {**PROFILE, "email": "linked@nour.test", "sub": "google-sub-linked"}
    made = client.post(
        "/api/auth/signup",
        json={
            "name": "سلمى",
            "email": "linked@nour.test",
            "password": "nour-shop-2026",
            "account_type": "merchant",
            "shop_name": "عطارة النور",
        },
    )
    assert made.status_code == 200, made.text
    first_shop = made.json().get("shop_slug")

    _start(client)
    state = client.cookies.get("dokkan_google_state")
    answer = client.get(f"/api/auth/google/callback?code=stub-code&state={state}", follow_redirects=False)
    assert answer.status_code == 302
    token = answer.headers["location"].split("token=")[1].split("&")[0]
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"}).json()
    # Same account, same shop: signing in with Google does not make a second one.
    assert me["email"] == "linked@nour.test"
    assert me["shop_slug"] == first_shop


def test_callback_refuses_a_state_it_did_not_issue(client, stub_google):
    _start(client)
    answer = client.get("/api/auth/google/callback?code=stub-code&state=not-the-one", follow_redirects=False)
    # Back to the sign-in panel with a reason, never a JSON error on a blank page.
    assert answer.status_code == 302
    assert "auth_error=google_state" in answer.headers["location"]


def test_callback_refuses_without_a_state_cookie(client, stub_google):
    client.cookies.clear()
    answer = client.get("/api/auth/google/callback?code=stub-code&state=anything", follow_redirects=False)
    assert answer.status_code == 302
    assert "auth_error=google_state" in answer.headers["location"]


def test_callback_refuses_an_unverified_google_address(client, stub_google):
    stub_google.profile = {**PROFILE, "email": "unverified@nour.test", "email_verified": False}
    _start(client)
    state = client.cookies.get("dokkan_google_state")
    answer = client.get(f"/api/auth/google/callback?code=stub-code&state={state}", follow_redirects=False)
    assert answer.status_code == 302
    assert "auth_error=google_unverified" in answer.headers["location"]


def test_callback_reports_a_google_failure(client, stub_google):
    stub_google.token_status = 500
    _start(client)
    state = client.cookies.get("dokkan_google_state")
    answer = client.get(f"/api/auth/google/callback?code=stub-code&state={state}", follow_redirects=False)
    assert answer.status_code == 302
    assert "auth_error=google_exchange" in answer.headers["location"]


def test_closing_the_consent_screen_is_not_an_error_page(client, stub_google):
    _start(client)
    state = client.cookies.get("dokkan_google_state")
    answer = client.get(
        f"/api/auth/google/callback?error=access_denied&state={state}", follow_redirects=False
    )
    assert answer.status_code == 302
    assert "auth_error=google_cancelled" in answer.headers["location"]
