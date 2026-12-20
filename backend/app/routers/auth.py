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

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import RedirectResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import email_delivery_ready, get_settings
from app.db import get_db
from app.deps import get_current_user
from app.models import OtpCode, Shop, User
from app.otp import generate_code, hash_code, matches, send_code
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


def _slugify(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return slug[:60] or "shop"


def _unique_slug(db: Session, name: str) -> str:
    base = _slugify(name)
    slug = base
    while db.scalar(select(Shop).where(Shop.slug == slug)) is not None:
        slug = f"{base}-{secrets.token_hex(2)}"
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
    shop = Shop(
        slug=_unique_slug(db, name if re.search(r"[a-z0-9]", name, re.I) else user.email.split("@")[0]),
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
        access_token=create_access_token(user.email),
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


@router.post("/signup", response_model=SignupOut)
def signup(payload: SignupIn, db: Session = Depends(get_db)) -> CodeSentOut:
    email = payload.email.strip().lower()
    if db.scalar(select(User).where(User.email == email)) is not None:
        raise HTTPException(status_code=409, detail="That email already has an account. Sign in instead.")
    # No role is granted here. The address is only a claim until a code sent to
    # it comes back, so elevation waits for verify().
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
def verify(payload: VerifyIn, db: Session = Depends(get_db)) -> TokenAccountOut:
    email = payload.email.strip().lower()
    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        raise HTTPException(status_code=404, detail="No account with that email")
    _check(db, email, payload.code, "verify")
    user.is_verified = True
    db.commit()
    db.refresh(user)
    return _issue(db, user)


@router.post("/resend", response_model=CodeSentOut)
def resend(payload: EmailIn, db: Session = Depends(get_db)) -> CodeSentOut:
    email = payload.email.strip().lower()
    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        raise HTTPException(status_code=404, detail="No account with that email")
    if user.is_verified:
        raise HTTPException(status_code=400, detail="That account is already verified")
    return _send(db, email, "verify")


@router.post("/token", response_model=TokenAccountOut)
def login(payload: LoginIn, db: Session = Depends(get_db)) -> TokenAccountOut:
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
def forgot(payload: EmailIn, db: Session = Depends(get_db)) -> CodeSentOut:
    email = payload.email.strip().lower()
    if db.scalar(select(User).where(User.email == email)) is None:
        raise HTTPException(status_code=404, detail="No account with that email")
    if not email_delivery_ready():
        raise HTTPException(
            status_code=503,
            detail="Email delivery is not configured on this site yet, so password reset is unavailable. Ask the site owner.",
        )
    return _send(db, email, "reset")


@router.post("/reset", response_model=TokenAccountOut)
def reset(payload: ResetIn, db: Session = Depends(get_db)) -> TokenAccountOut:
    email = payload.email.strip().lower()
    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        raise HTTPException(status_code=404, detail="No account with that email")
    _check(db, email, payload.code, "reset")
    user.password_hash = hash_password(payload.password)
    user.is_verified = True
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


@router.get("/google/start")
def google_start(request: Request) -> dict:
    """Hand the browser the consent URL. Answers configured:false until keys exist."""
    settings = get_settings()
    if not _google_ready():
        return {"configured": False, "url": None}
    redirect_uri = settings.google_redirect_uri or str(request.base_url).rstrip("/") + "/api/auth/google/callback"
    query = urllib.parse.urlencode(
        {
            "client_id": settings.google_client_id,
            "redirect_uri": redirect_uri,
            "response_type": "code",
            "scope": "openid email profile",
            "access_type": "offline",
            "prompt": "select_account",
        }
    )
    return {"configured": True, "url": f"https://accounts.google.com/o/oauth2/v2/auth?{query}"}


@router.get("/google/callback")
def google_callback(request: Request, code: str = "", db: Session = Depends(get_db)):
    settings = get_settings()
    if not _google_ready():
        raise HTTPException(status_code=501, detail="Google sign-in is not configured on this deployment")
    if not code:
        raise HTTPException(status_code=400, detail="Google did not return a code")
    redirect_uri = settings.google_redirect_uri or str(request.base_url).rstrip("/") + "/api/auth/google/callback"
    body = urllib.parse.urlencode(
        {
            "code": code,
            "client_id": settings.google_client_id,
            "client_secret": settings.google_client_secret,
            "redirect_uri": redirect_uri,
            "grant_type": "authorization_code",
        }
    ).encode()
    try:
        with urllib.request.urlopen("https://oauth2.googleapis.com/token", data=body, timeout=15) as response:
            tokens = json.loads(response.read())
        with urllib.request.urlopen(
            "https://www.googleapis.com/oauth2/v3/userinfo",
            headers={"Authorization": f"Bearer {tokens['access_token']}"},
            timeout=15,
        ) as response:
            profile = json.loads(response.read())
    except (urllib.error.URLError, KeyError, TimeoutError) as exc:  # pragma: no cover - network
        raise HTTPException(status_code=502, detail=f"Google sign-in failed: {exc}") from exc

    email = str(profile.get("email", "")).strip().lower()
    if not email:
        raise HTTPException(status_code=400, detail="Google did not share an email address")
    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        user = User(
            email=email,
            name=str(profile.get("name", ""))[:120],
            password_hash=hash_password(secrets.token_urlsafe(32)),
            is_verified=True,
            google_sub=str(profile.get("sub", ""))[:120],
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        _shop_for(db, user)
    elif user.is_disabled:
        raise HTTPException(status_code=403, detail="This account is switched off. Talk to the admin.")
    issued = _issue(db, user)
    return RedirectResponse(url=f"/?token={issued.access_token}&shop={issued.shop_slug}", status_code=302)
