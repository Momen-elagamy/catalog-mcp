"""One-time codes and the one place that sends them.

The provider is chosen by OTP_PROVIDER so the auth flow never depends on a
single vendor:

  console  prints the code to the server log (development and tests)
  resend   Resend's HTTP API        RESEND_API_KEY, OTP_FROM_EMAIL
  smtp     any SMTP server          SMTP_HOST, SMTP_PORT, SMTP_USER,
                                    SMTP_PASSWORD, SMTP_STARTTLS, OTP_FROM_EMAIL
"""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
import secrets
import smtplib
import urllib.error
import urllib.request
from email.message import EmailMessage

from app.config import get_settings

log = logging.getLogger("catalog.otp")

SUBJECTS = {
    "verify": "Your Catalog MCP code",
    "reset": "Reset your Catalog MCP password",
}


def generate_code() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def hash_code(code: str) -> str:
    settings = get_settings()
    return hmac.new(settings.jwt_secret.encode(), code.encode(), hashlib.sha256).hexdigest()


def matches(code: str, code_hash: str) -> bool:
    return hmac.compare_digest(hash_code(code.strip()), code_hash)


def _body(code: str, purpose: str) -> str:
    minutes = get_settings().otp_ttl_minutes
    if purpose == "reset":
        return (
            f"Use {code} to reset your Catalog MCP password. "
            f"The code expires in {minutes} minutes. If you did not ask for this, ignore this email."
        )
    return (
        f"Use {code} to finish creating your Catalog MCP account. "
        f"The code expires in {minutes} minutes."
    )


def send_code(email: str, code: str, purpose: str = "verify") -> str:
    """Deliver a code. Returns the provider that handled it."""
    settings = get_settings()
    provider = (settings.otp_provider or "console").lower()
    subject = SUBJECTS.get(purpose, SUBJECTS["verify"])
    body = _body(code, purpose)

    if provider == "resend":
        if not settings.resend_api_key:
            log.warning("OTP_PROVIDER=resend but RESEND_API_KEY is empty; code not sent")
            return "resend-unconfigured"
        payload = json.dumps(
            {"from": settings.otp_from_email, "to": [email], "subject": subject, "text": body}
        ).encode()
        request = urllib.request.Request(
            "https://api.resend.com/emails",
            data=payload,
            headers={
                "Authorization": f"Bearer {settings.resend_api_key}",
                "Content-Type": "application/json",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(request, timeout=10) as response:
                response.read()
        except (urllib.error.URLError, TimeoutError) as exc:  # pragma: no cover - network
            log.warning("Resend refused the code for %s: %s", email, exc)
            return "resend-failed"
        return "resend"

    if provider == "smtp":
        if not settings.smtp_host:
            log.warning("OTP_PROVIDER=smtp but SMTP_HOST is empty; code not sent")
            return "smtp-unconfigured"
        message = EmailMessage()
        message["From"] = settings.otp_from_email
        message["To"] = email
        message["Subject"] = subject
        message.set_content(body)
        try:
            with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as server:
                if settings.smtp_starttls:
                    server.starttls()
                if settings.smtp_user:
                    server.login(settings.smtp_user, settings.smtp_password)
                server.send_message(message)
        except OSError as exc:  # pragma: no cover - network
            log.warning("SMTP refused the code for %s: %s", email, exc)
            return "smtp-failed"
        return "smtp"

    log.warning("OTP for %s (%s): %s", email, purpose, code)
    return "console"
