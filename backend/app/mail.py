"""The one place that sends mail: order confirmations, owner alerts, codes.

The provider is chosen by MAIL_PROVIDER (falling back to OTP_PROVIDER) so no
part of the shop depends on one vendor:

  console  writes the message to the log and to OUTBOX (development, tests)
  brevo    Brevo's transactional API      BREVO_API_KEY, MAIL_FROM_EMAIL
  resend   Resend's HTTP API              RESEND_API_KEY, MAIL_FROM_EMAIL
  smtp     any SMTP server                SMTP_HOST, SMTP_PORT, SMTP_USER, ...

Nothing is ever dropped silently: every attempt lands in OUTBOX with the
provider that handled it, a missing key is reported by status() and shown in
the dashboard, and the last failure is kept for the owner to read.
"""

from __future__ import annotations

import json
import logging
import smtplib
import urllib.error
import urllib.request
from email.message import EmailMessage
from typing import NamedTuple

from app.config import get_settings

log = logging.getLogger("catalog.mail")

# The last few attempts, newest last. Small and bounded: it exists so a
# dashboard, a test or the owner can see what actually happened.
OUTBOX: list[dict] = []
OUTBOX_LIMIT = 50
LAST_ERROR: str = ""


class MailStatus(NamedTuple):
    configured: bool
    provider: str
    missing: list[str]
    last_error: str


def provider() -> str:
    settings = get_settings()
    chosen = (settings.mail_provider or settings.otp_provider or "console").lower()
    return chosen if chosen in {"console", "brevo", "resend", "smtp"} else "console"


def _from_email() -> str:
    settings = get_settings()
    return settings.mail_from_email or settings.otp_from_email


def status() -> MailStatus:
    """What is missing for real mail to leave the building."""
    settings = get_settings()
    chosen = provider()
    missing: list[str] = []
    if chosen == "brevo" and not settings.brevo_api_key:
        missing.append("BREVO_API_KEY")
    if chosen == "resend" and not settings.resend_api_key:
        missing.append("RESEND_API_KEY")
    if chosen == "smtp" and not settings.smtp_host:
        missing.append("SMTP_HOST")
    if chosen in {"brevo", "resend", "smtp"} and not _from_email():
        missing.append("MAIL_FROM_EMAIL")
    return MailStatus(configured=not missing and chosen != "console", provider=chosen, missing=missing, last_error=LAST_ERROR)


def _record(entry: dict) -> None:
    global LAST_ERROR
    OUTBOX.append(entry)
    del OUTBOX[:-OUTBOX_LIMIT]
    if entry.get("error"):
        LAST_ERROR = f"{entry['provider']}: {entry['error']}"


def _post_json(url: str, payload: dict, headers: dict) -> None:
    request = urllib.request.Request(
        url, data=json.dumps(payload).encode(), headers=headers, method="POST"
    )
    with urllib.request.urlopen(request, timeout=15) as response:
        response.read()


def send(to: str, subject: str, text: str, html: str = "") -> str:
    """Deliver one message. Returns the provider that handled it."""
    chosen = provider()
    sender = _from_email()
    entry = {"to": to, "subject": subject, "text": text, "provider": chosen, "error": ""}

    if not to:
        entry.update(provider="none", error="no recipient address")
        _record(entry)
        return "none"

    if chosen == "brevo":
        settings = get_settings()
        if not settings.brevo_api_key:
            entry["error"] = "BREVO_API_KEY is not set"
            entry["provider"] = "brevo-unconfigured"
            _record(entry)
            log.warning("Mail to %s not sent: BREVO_API_KEY is empty", to)
            return "brevo-unconfigured"
        payload = {
            "sender": {"email": sender, "name": settings.mail_from_name or "Dokkan"},
            "to": [{"email": to}],
            "subject": subject,
            "textContent": text,
        }
        if html:
            payload["htmlContent"] = html
        try:
            _post_json(
                "https://api.brevo.com/v3/smtp/email",
                payload,
                {"api-key": settings.brevo_api_key, "Content-Type": "application/json", "accept": "application/json"},
            )
        except (urllib.error.URLError, TimeoutError, OSError) as exc:  # pragma: no cover - network
            entry["error"] = str(exc)
            entry["provider"] = "brevo-failed"
            _record(entry)
            log.warning("Brevo refused mail to %s: %s", to, exc)
            return "brevo-failed"
        _record(entry)
        return "brevo"

    if chosen == "resend":
        settings = get_settings()
        if not settings.resend_api_key:
            entry["error"] = "RESEND_API_KEY is not set"
            entry["provider"] = "resend-unconfigured"
            _record(entry)
            log.warning("Mail to %s not sent: RESEND_API_KEY is empty", to)
            return "resend-unconfigured"
        try:
            _post_json(
                "https://api.resend.com/emails",
                {"from": sender, "to": [to], "subject": subject, "text": text, **({"html": html} if html else {})},
                {"Authorization": f"Bearer {settings.resend_api_key}", "Content-Type": "application/json"},
            )
        except (urllib.error.URLError, TimeoutError, OSError) as exc:  # pragma: no cover - network
            entry["error"] = str(exc)
            entry["provider"] = "resend-failed"
            _record(entry)
            return "resend-failed"
        _record(entry)
        return "resend"

    if chosen == "smtp":
        settings = get_settings()
        if not settings.smtp_host:
            entry["error"] = "SMTP_HOST is not set"
            entry["provider"] = "smtp-unconfigured"
            _record(entry)
            log.warning("Mail to %s not sent: SMTP_HOST is empty", to)
            return "smtp-unconfigured"
        message = EmailMessage()
        message["From"] = sender
        message["To"] = to
        message["Subject"] = subject
        message.set_content(text)
        if html:
            message.add_alternative(html, subtype="html")
        try:
            with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as server:
                if settings.smtp_starttls:
                    server.starttls()
                if settings.smtp_user:
                    server.login(settings.smtp_user, settings.smtp_password)
                server.send_message(message)
        except OSError as exc:  # pragma: no cover - network
            entry["error"] = str(exc)
            entry["provider"] = "smtp-failed"
            _record(entry)
            log.warning("SMTP refused mail to %s: %s", to, exc)
            return "smtp-failed"
        _record(entry)
        return "smtp"

    log.info("[mail:console] to=%s subject=%s\n%s", to, subject, text)
    _record(entry)
    return "console"


# --------------------------------------------------------------------------
# Messages. Every one exists in formal Arabic and in English, and the reader's
# language picks which one is sent.
# --------------------------------------------------------------------------


def _money(value, currency: str, lang: str) -> str:
    amount = f"{value:,.2f}".rstrip("0").rstrip(".") if isinstance(value, float) else str(value)
    return f"{amount} ج.م" if lang == "ar" else f"{amount} {currency}"


def _lines(order, currency: str, lang: str) -> list[str]:
    out = []
    for item in order.items:
        price = _money(float(item.price) * item.quantity, currency, lang)
        out.append(f"- {item.quantity} × {item.name} — {price}")
    return out


def order_customer(shop, order, lang: str, base_url: str) -> tuple[str, str]:
    name_ar = shop.name_ar or shop.name
    total = _money(float(order.total), shop.currency, lang)
    link = f"{base_url.rstrip('/')}/shops/{shop.slug}/order/{order.token}"
    if lang == "ar":
        subject = f"وصلنا طلبك من {name_ar} — رقم {order.id}"
        body = "\n".join(
            [
                f"مرحبًا {order.buyer_name}،",
                "",
                f"وصلنا طلبك من {name_ar}، وسنتواصل معك على {order.buyer_phone} لتأكيده.",
                "",
                f"رقم الطلب: {order.id}",
                "المنتجات:",
                *_lines(order, shop.currency, lang),
                f"الإجمالي: {total}",
                "",
                f"تابع طلبك من هنا: {link}",
                "",
                f"مع تحيات {name_ar}.",
            ]
        )
        return subject, body
    subject = f"Your order from {shop.name_en or name_ar} — #{order.id}"
    body = "\n".join(
        [
            f"Hello {order.buyer_name},",
            "",
            f"We received your order from {shop.name_en or name_ar} and will call you on {order.buyer_phone} to confirm it.",
            "",
            f"Order number: {order.id}",
            "Items:",
            *_lines(order, shop.currency, lang),
            f"Total: {total}",
            "",
            f"Track your order here: {link}",
            "",
            f"— {shop.name_en or name_ar}",
        ]
    )
    return subject, body


def order_owner(shop, order, lang: str, base_url: str) -> tuple[str, str]:
    name_ar = shop.name_ar or shop.name
    total = _money(float(order.total), shop.currency, lang)
    dashboard = f"{base_url.rstrip('/')}/"
    if lang == "ar":
        subject = f"طلب جديد في {name_ar} — رقم {order.id} · {total}"
        body = "\n".join(
            [
                f"وصل طلب جديد إلى {name_ar}.",
                "",
                f"رقم الطلب: {order.id}",
                f"العميل: {order.buyer_name} — {order.buyer_phone}",
                "المنتجات:",
                *_lines(order, shop.currency, lang),
                f"الإجمالي: {total}",
                "",
                f"افتح لوحة المتجر: {dashboard}",
            ]
        )
        return subject, body
    subject = f"New order at {shop.name_en or name_ar} — #{order.id} · {total}"
    body = "\n".join(
        [
            f"A new order arrived at {shop.name_en or name_ar}.",
            "",
            f"Order number: {order.id}",
            f"Customer: {order.buyer_name} — {order.buyer_phone}",
            "Items:",
            *_lines(order, shop.currency, lang),
            f"Total: {total}",
            "",
            f"Open the dashboard: {dashboard}",
        ]
    )
    return subject, body
