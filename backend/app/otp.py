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
import logging
import secrets

from app import mail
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
    """Arabic first, then the same words in English: the reader picks one."""
    minutes = get_settings().otp_ttl_minutes
    if purpose == "reset":
        return (
            f"رمز استعادة كلمة المرور في دكان هو {code}.\n"
            f"ينتهي الرمز خلال {minutes} دقيقة. إن لم تطلب هذا، تجاهل هذه الرسالة.\n\n"
            f"Use {code} to reset your Dokkan password. "
            f"The code expires in {minutes} minutes. If you did not ask for this, ignore this email."
        )
    return (
        f"رمز تأكيد حسابك في دكان هو {code}.\n"
        f"ينتهي الرمز خلال {minutes} دقيقة.\n\n"
        f"Use {code} to finish creating your Dokkan account. "
        f"The code expires in {minutes} minutes."
    )


def send_code(email: str, code: str, purpose: str = "verify") -> str:
    """Deliver a code through the same mail layer every other message uses."""
    subject = SUBJECTS.get(purpose, SUBJECTS["verify"])
    return mail.send(email, subject, _body(code, purpose))
