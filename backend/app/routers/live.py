"""WebSocket endpoint for the owner dashboard.

Mounted outside the /api prefix so browsers can reach it at /ws/dashboard/<slug>.
"""

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from sqlalchemy import select

from app.db import SessionLocal
from app.events import hub
from app.models import Shop, User
from app.security import decode_claims

router = APIRouter(tags=["live"])


@router.websocket("/ws/dashboard/{slug}")
async def dashboard_socket(websocket: WebSocket, slug: str, token: str = "") -> None:
    from app.config import get_settings

    if not get_settings().realtime:
        # Serverless deployment: the dashboard polls /api/shops/{slug}/dashboard.
        await websocket.close(code=4003)
        return
    claims = decode_claims(token) if token else None
    email = claims.get("sub") if claims else None
    db = SessionLocal()
    try:
        shop = db.scalar(select(Shop).where(Shop.slug == slug))
        user = db.scalar(select(User).where(User.email == email)) if email else None
        if user is not None and int(claims.get("ver", 0) or 0) != int(user.token_version or 0):
            user = None
        if shop is None or user is None or user.is_disabled or shop.owner_id != user.id:
            await websocket.close(code=4401)
            return
    finally:
        db.close()

    await hub.connect(slug, websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        hub.disconnect(slug, websocket)
    except Exception:
        hub.disconnect(slug, websocket)
