"""WebSocket endpoint for the owner dashboard.

Mounted outside the /api prefix so browsers can reach it at /ws/dashboard/<slug>.
"""

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from sqlalchemy import select

from app.db import SessionLocal
from app.events import hub
from app.models import Shop, User
from app.security import decode_token

router = APIRouter(tags=["live"])


@router.websocket("/ws/dashboard/{slug}")
async def dashboard_socket(websocket: WebSocket, slug: str, token: str = "") -> None:
    email = decode_token(token) if token else None
    db = SessionLocal()
    try:
        shop = db.scalar(select(Shop).where(Shop.slug == slug))
        user = db.scalar(select(User).where(User.email == email)) if email else None
        if shop is None or user is None or shop.owner_id != user.id:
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
