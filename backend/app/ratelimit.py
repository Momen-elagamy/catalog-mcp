"""Request limits for the endpoints a stranger can hammer.

Sign-in, sign-up, the code endpoints, ordering and the public chat are all open
to the internet, so each one gets a small budget per address. Counters live in
the database, not in memory: a serverless deployment runs several instances and
a cold start forgets anything held in a process.

A limit that cannot be checked never blocks a real person: if the database call
fails the request is let through and the failure is logged.
"""

from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, Request
from sqlalchemy import delete, func, select

from app.config import get_settings
from app.db import SessionLocal
from app.models import RateHit

log = logging.getLogger("catalog.ratelimit")


def client_ip(request: Request) -> str:
    """The caller's address, as the platform in front of the app reports it."""
    forwarded = request.headers.get("x-forwarded-for", "")
    if forwarded:
        return forwarded.split(",")[0].strip()[:64]
    if request.client is not None and request.client.host:
        return request.client.host[:64]
    return "unknown"


def limit(request: Request, bucket: str, allowance: int, window_seconds: int, key: str = "") -> None:
    """Count this hit against `bucket` and refuse it once the allowance is spent.

    `key` narrows the counter to something other than the address, such as the
    email being tried, so one person guessing passwords cannot lock out another.
    """
    if not get_settings().rate_limit_enabled:
        return
    who = client_ip(request)
    label = f"{bucket}:{who}:{(key or '').lower()[:80]}"[:200]
    now = datetime.now(timezone.utc)
    since = now - timedelta(seconds=window_seconds)
    try:
        with SessionLocal() as db:
            db.execute(delete(RateHit).where(RateHit.key == label, RateHit.created_at < since))
            used = db.scalar(
                select(func.count(RateHit.id)).where(RateHit.key == label, RateHit.created_at >= since)
            ) or 0
            if used >= allowance:
                db.commit()
                raise HTTPException(
                    status_code=429,
                    detail="too_many_requests",
                    headers={"Retry-After": str(window_seconds)},
                )
            db.add(RateHit(key=label, created_at=now))
            db.commit()
    except HTTPException:
        raise
    except Exception as error:  # a limiter that breaks must not break the app
        log.warning("rate limit check skipped: %s", error)
