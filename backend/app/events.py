"""In-process WebSocket fan-out for the live dashboard.

One process serves the demo, so a plain connection registry is enough. The
README says what changes when this runs on more than one worker.
"""

from collections import defaultdict
from datetime import datetime, timezone

from fastapi import WebSocket


class DashboardHub:
    def __init__(self) -> None:
        self._connections: dict[str, set[WebSocket]] = defaultdict(set)

    async def connect(self, slug: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self._connections[slug].add(websocket)

    def disconnect(self, slug: str, websocket: WebSocket) -> None:
        self._connections[slug].discard(websocket)

    def count(self, slug: str) -> int:
        return len(self._connections[slug])

    async def broadcast(self, slug: str, event: dict) -> None:
        event.setdefault("at", datetime.now(timezone.utc).isoformat())
        dead = []
        for ws in list(self._connections[slug]):
            try:
                await ws.send_json(event)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self._connections[slug].discard(ws)


hub = DashboardHub()
