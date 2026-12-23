"""Accounts: sign-up with a verified email, sign-in, password reset, Google.

Every account owns one shop, created with it, so a new owner lands in their own
empty catalogue instead of the demo shop.
"""

from __future__ import annotations

import json
import re
import secrets
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import email_delivery_ready, get_settings
from app.db import get_db
from app.deps import get_current_user
from app.models import OtpCode, Shop, User
from app.otp import generate_code, hash_code, matches, send_code
from app.ratelimit import limit as rate_limit
from app.schemas import LoginIn
from app.schemas_accounts import (
    CodeSentOut,
    EmailIn,
    MeOut,
    ResetIn,
    SignupIn,
    SignupOut,
    TokenAccountOut,
    VerifyIn,
)
from app.security import create_access_token, hash_password, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])


# An Arabic shop name has to become a readable address, so the letters are
# carried over rather than dropped: "عطارة النور" is "atarat-al-nur", not the
# name of whoever signed up.
_ARABIC_LATIN = {
    "ا": "a", "أ": "a", "إ": "e", "آ": "a", "ب": "b", "ت": "t", "ث": "th",
    "ج": "j", "ح": "h", "خ": "kh", "د": "d", "ذ": "dh", "ر": "r", "ز": "z",
    "س": "s", "ش": "sh", "ص": "s", "ض": "d", "ط": "t", "ظ": "z", "ع": "a",
    "غ": "gh", "ف": "f", "ق": "q", "ك": "k", "ل": "l", "م": "m", "ن": "n",
    "ه": "h", "و": "w", "ي": "y", "ى": "a", "ة": "a", "ء": "", "ئ": "e",
    "ؤ": "o", "پ": "p", "چ": "ch", "ژ": "zh", "گ": "g", "ک": "k", "ی": "y",
}


def _transliterate_word(word: str) -> str:
    out = []
    for index, char in enumerate(word):
        if "\u064b" <= char <= "\u0652" or char == "\u0640":
            continue
        # A waw or ya inside a word carries the long vowel, not the consonant.
        if char == "و" and index:
            out.append("u")
        elif char == "ي" and index:
            out.append("i")
        elif char in _ARABIC_LATIN:
            out.append(_ARABIC_LATIN[char])
        else:
            out.append(char)
    return "".join(out)


def _transliterate(value: str) -> str:
    words = []
    for word in value.split():
        # A leading "al" is the article, and it reads as its own beat.
        if len(word) > 2 and word.startswith("ال"):
            words.append("al-" + _transliterate_word(word[2:]))
        else:
            words.append(_transliterate_word(word))
    return " ".join(words)


def _slugify(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", _transliterate(value).lower()).strip("-")
    return slug[:60].strip("-")


def _unique_slug(db: Session, name: str) -> str:
    base = _slugify(name)
    if not base:
        return "shop"
    slug = base
    suffix = 2
    while db.scalar(select(Shop).where(Shop.slug == slug)) is not None:
        slug = f"{base}-{suffix}"
        suffix += 1
    return slug


def _shop_for(db: Session, user: User, shop_name: str = "") -> Shop:
    """Every account owns exactly one shop, made the moment they sign up.

    Nothing about it is hand-made: the name they typed becomes the shop, the
    slug is derived and made unique, and the catalogue starts empty.
    """
    shop = db.scalar(select(Shop).where(Shop.owner_id == user.id))
    if shop is not None:
        return shop
    name = (shop_name or user.name or "").strip() or "متجري"
    # The address comes from the shop's own name, in either script; the
    # owner's name is the second choice, never their email.
    slug_source = name if _slugify(name) else (user.name or "")
    shop = Shop(
        slug=_unique_slug(db, slug_source),
        name_ar=name,
        owner_id=user.id,
    )
    db.add(shop)
    db.commit()
    db.refresh(shop)
    return shop


def _issue(db: Session, user: User) -> TokenAccountOut:
    # A buyer's account owns no shop, so none is made for it.
    shop = None if user.role == "buyer" else _shop_for(db, user)
    return TokenAccountOut(
        access_token=create_access_token(user.email, user.token_version),
        shop_slug=shop.slug if shop else "",
        email=user.email,
        name=user.name,
        role=user.role,
    )


def _send(db: Session, email: str, purpose: str) -> CodeSentOut:
    settings = get_settings()
    code = generate_code()
    row = OtpCode(
        email=email,
        code_hash=hash_code(code),
        purpose=purpose,
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=settings.otp_ttl_minutes),
    )
    db.add(row)
    db.commit()
    provider = send_code(email, code, purpose)
    return CodeSentOut(
        provider=provider,
        expires_in=settings.otp_ttl_minutes * 60,
        dev_code=code if settings.otp_debug else None,
    )


def _check(db: Session, email: str, code: str, purpose: str) -> OtpCode:
    row = db.scalar(
        select(OtpCode)
        .where(OtpCode.email == email, OtpCode.purpose == purpose, OtpCode.consumed_at.is_(None))
        .order_by(OtpCode.created_at.desc())
    )
    if row is None:
        raise HTTPException(status_code=400, detail="No code was sent to that address")
    expires = row.expires_at
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)
    if expires < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="That code has expired. Ask for a new one.")
    if row.attempts >= 5:
        raise HTTPException(status_code=429, detail="Too many tries on that code. Ask for a new one.")
    if not matches(code, row.code_hash):
        row.attempts += 1
        db.commit()
        raise HTTPException(status_code=400, detail="That code is not right")
    row.consumed_at = datetime.now(timezone.utc)
    db.commit()
    return row


def _sent_shape() -> CodeSentOut:
    """The same answer whatever is true of the address.

    "We sent a code" is the only reply the code endpoints give: whether an
    address has an account is not something a stranger gets to ask.
    """
    settings = get_settings()
    ready = email_delivery_ready()
    return CodeSentOut(
        provider=(settings.otp_provider or "console") if ready else "none",
        expires_in=settings.otp_ttl_minutes * 60,
        email_delivery=ready,
    )


@router.post("/signup", response_model=SignupOut)
def signup(payload: SignupIn, request: Request, db: Session = Depends(get_db)) -> CodeSentOut:
    rate_limit(request, "signup", 10, 3600)
    email = payload.email.strip().lower()
    settings = get_settings()
    existing = db.scalar(select(User).where(User.email == email))
    if existing is not None:
        if email_delivery_ready():
            # Indistinguishable from a real sign-up: a code is "sent" either way.
            return _sent_shape()
        raise HTTPException(status_code=409, detail="That email already has an account. Sign in instead.")
    # No role is granted here: an address is a claim, and admin is set by hand
    # on the row. Nothing typed at sign-up can raise an account's privileges.
    is_buyer = payload.account_type == "buyer"
    user = User(
        email=email,
        name=payload.name.strip(),
        password_hash=hash_password(payload.password),
        is_verified=False,
        role="buyer" if is_buyer else "owner",
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    if not is_buyer:
        _shop_for(db, user, payload.shop_name)
    if not email_delivery_ready():
        # No sender on this deployment: sign them in straight away, unverified,
        # as a plain owner. Nothing more is granted, and the demo stays usable.
        issued = _issue(db, user)
        return SignupOut(**issued.model_dump(), provider="none", email_delivery=False)
    sent = _send(db, email, "verify")
    return SignupOut(**sent.model_dump(), email_delivery=True)


@router.post("/verify", response_model=TokenAccountOut)
def verify(payload: VerifyIn, request: Request, db: Session = Depends(get_db)) -> TokenAccountOut:
    rate_limit(request, "verify", 20, 600)
    email = payload.email.strip().lower()
    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        # Same answer as an address with no code outstanding.
        raise HTTPException(status_code=400, detail="No code was sent to that address")
    _check(db, email, payload.code, "verify")
    user.is_verified = True
    db.commit()
    db.refresh(user)
    return _issue(db, user)


@router.post("/resend", response_model=CodeSentOut)
def resend(payload: EmailIn, request: Request, db: Session = Depends(get_db)) -> CodeSentOut:
    rate_limit(request, "resend", 5, 3600)
    email = payload.email.strip().lower()
    user = db.scalar(select(User).where(User.email == email))
    if user is None or user.is_verified or not email_delivery_ready():
        return _sent_shape()
    return _send(db, email, "verify")


@router.post("/token", response_model=TokenAccountOut)
def login(payload: LoginIn, request: Request, db: Session = Depends(get_db)) -> TokenAccountOut:
    # Two budgets: one per address and email, so a stranger cannot walk a known
    # address through a wordlist, and one per address alone, which also covers
    # somebody spraying many accounts from one place.
    rate_limit(request, "login", 10, 600, key=payload.email)
    rate_limit(request, "login-ip", 40, 600)
    email = payload.email.strip().lower()
    user = db.scalar(select(User).where(User.email == email))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Wrong email or password")
    if user.is_disabled:
        raise HTTPException(status_code=403, detail="This account is switched off. Talk to the admin.")
    if email_delivery_ready() and not user.is_verified:
        raise HTTPException(status_code=403, detail="Verify your email first. We can send a new code.")
    db.commit()
    return _issue(db, user)


@router.post("/forgot", response_model=CodeSentOut)
def forgot(payload: EmailIn, request: Request, db: Session = Depends(get_db)) -> CodeSentOut:
    rate_limit(request, "forgot", 5, 3600)
    email = payload.email.strip().lower()
    if not email_delivery_ready():
        # Said to everybody, before the address is even looked at.
        raise HTTPException(
            status_code=503,
            detail="Email delivery is not configured on this site yet, so password reset is unavailable. Ask the site owner.",
        )
    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        return _sent_shape()
    return _send(db, email, "reset")


@router.post("/reset", response_model=TokenAccountOut)
def reset(payload: ResetIn, request: Request, db: Session = Depends(get_db)) -> TokenAccountOut:
    rate_limit(request, "reset", 10, 600)
    email = payload.email.strip().lower()
    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        raise HTTPException(status_code=400, detail="No code was sent to that address")
    _check(db, email, payload.code, "reset")
    user.password_hash = hash_password(payload.password)
    user.is_verified = True
    # A new password ends every session that was opened with the old one.
    user.token_version = int(user.token_version or 0) + 1
    db.commit()
    db.refresh(user)
    return _issue(db, user)


@router.get("/me", response_model=MeOut)
def me(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> MeOut:
    shop = db.scalar(select(Shop).where(Shop.owner_id == user.id))
    return MeOut(
        id=user.id,
        email=user.email,
        name=user.name,
        role=user.role,
        is_verified=user.is_verified,
        shop_slug=shop.slug if shop else None,
    )


def _google_ready() -> bool:
    settings = get_settings()
    return bool(settings.google_client_id and settings.google_client_secret)


# The consent screen round trip carries a one-time value in a cookie and in the
# state parameter. Without it, anyone could hand a browser a callback URL that
# signs the visitor into an account the visitor does not own.
GOOGLE_STATE_COOKIE = "dokkan_google_state"


def _google_redirect_uri(request: Request) -> str:
    settings = get_settings()
    return settings.google_redirect_uri or str(request.base_url).rstrip("/") + "/api/auth/google/callback"


def _google_failure(reason: str) -> RedirectResponse:
    """A failed Google round trip goes back to the sign-in panel with a reason
    the page can say in words, never to a JSON error on a blank screen."""
    response = RedirectResponse(url=f"/?signin=1&auth_error={reason}", status_code=302)
    response.delete_cookie(GOOGLE_STATE_COOKIE, path="/api/auth")
    return response


@router.get("/google/start")
def google_start(request: Request, response: Response) -> dict:
    """Hand the browser the consent URL. Answers configured:false until keys exist."""
    settings = get_settings()
    if not _google_ready():
        return {"configured": False, "url": None}
    state = secrets.token_urlsafe(24)
    response.set_cookie(
        GOOGLE_STATE_COOKIE,
        state,
        max_age=600,
        httponly=True,
        samesite="lax",
        secure=request.url.scheme == "https",
        path="/api/auth",
    )
    query = urllib.parse.urlencode(
        {
            "client_id": settings.google_client_id,
            "redirect_uri": _google_redirect_uri(request),
            "response_type": "code",
            "scope": "openid email profile",
            "access_type": "offline",
            "prompt": "select_account",
            "state": state,
        }
    )
    return {"configured": True, "url": f"{settings.google_auth_url}?{query}"}


@router.get("/google/callback")
def google_callback(
    request: Request,
    code: str = "",
    state: str = "",
    error: str = "",
    db: Session = Depends(get_db),
):
    settings = get_settings()
    if not _google_ready():
        raise HTTPException(status_code=501, detail="Google sign-in is not configured on this deployment")
    if error:
        # The person closed the consent screen, or Google refused: not a fault.
        return _google_failure("google_cancelled")
    expected = request.cookies.get(GOOGLE_STATE_COOKIE, "")
    if not state or not expected or not secrets.compare_digest(state, expected):
        # A callback we did not start, or one from another browser: refuse it.
        return _google_failure("google_state")
    if not code:
        return _google_failure("google_state")
    body = urllib.parse.urlencode(
        {
            "code": code,
            "client_id": settings.google_client_id,
            "client_secret": settings.google_client_secret,
            "redirect_uri": _google_redirect_uri(request),
            "grant_type": "authorization_code",
        }
    ).encode()
    try:
        with urllib.request.urlopen(settings.google_token_url, data=body, timeout=15) as response:
            tokens = json.loads(response.read())
        info_request = urllib.request.Request(
            settings.google_userinfo_url,
            headers={"Authorization": f"Bearer {tokens['access_token']}"},
        )
        with urllib.request.urlopen(info_request, timeout=15) as response:
            profile = json.loads(response.read())
    except (urllib.error.URLError, KeyError, TimeoutError):  # pragma: no cover - network
        return _google_failure("google_exchange")

    email = str(profile.get("email", "")).strip().lower()
    if not email:
        return _google_failure("google_no_email")
    # An address Google has not confirmed is no better than a typed one.
    if profile.get("email_verified") is False:
        return _google_failure("google_unverified")
    sub = str(profile.get("sub", ""))[:120]
    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        user = User(
            email=email,
            name=str(profile.get("name", ""))[:120],
            password_hash=hash_password(secrets.token_urlsafe(32)),
            is_verified=True,
            google_sub=sub,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        _shop_for(db, user)
    else:
        if user.is_disabled:
            return _google_failure("google_disabled")
        # An account that already exists with this address is the same person:
        # Google has just proved the address. Remember the link for next time.
        if not user.google_sub and sub:
            user.google_sub = sub
            user.is_verified = True
            db.commit()
    issued = _issue(db, user)
    landing = RedirectResponse(url=f"/?token={issued.access_token}&shop={issued.shop_slug}", status_code=302)
    landing.delete_cookie(GOOGLE_STATE_COOKIE, path="/api/auth")
    return landing
