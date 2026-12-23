import os
import sys

os.environ["DATABASE_URL"] = "sqlite:///./test_catalog.db"
os.environ["REDIS_URL"] = "fake://"
os.environ["CELERY_EAGER"] = "true"
os.environ["JWT_SECRET"] = "test-secret"
os.environ["DEMO_EMAIL"] = "demo@catalog.dev"
os.environ["DEMO_PASSWORD"] = "demo1234"
# Tests read the code from the response; production never returns it.
os.environ["OTP_DEBUG"] = "true"
# The suite signs in hundreds of times from one address; the limiter has its own test.
os.environ["RATE_LIMIT_ENABLED"] = "false"
# Every webhook call has to be signed, so the tests hold a secret and sign with
# it. The value itself means nothing: only that the caller knows it.
os.environ["WHATSAPP_APP_SECRET"] = "test-whatsapp-app-secret"

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import seed as seed_module  # noqa: E402
from app.db import Base, engine  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def database():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    seed_module.seed()
    yield
    Base.metadata.drop_all(bind=engine)


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture()
def auth(client):
    response = client.post("/api/auth/token", json={"email": "demo@catalog.dev", "password": "demo1234"})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.fixture()
def email_delivery(monkeypatch):
    """Pretend a real sender is configured, so the code path runs in tests.

    Nothing is actually delivered: the SMTP host refuses at once and the code
    row still exists, which is exactly what the verify endpoint reads.
    """
    from app.config import get_settings

    monkeypatch.setenv("OTP_PROVIDER", "smtp")
    monkeypatch.setenv("SMTP_HOST", "127.0.0.1")
    monkeypatch.setenv("SMTP_PORT", "1")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()
