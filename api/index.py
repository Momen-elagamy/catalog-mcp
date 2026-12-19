"""Vercel entrypoint.

The hosted demo runs the same app in serverless mode: no worker, no broker, no
socket. Everything else - the catalogue endpoint, the MCP server, the dashboard
data - is the same code path. See "Two hosting modes" in the README.
"""

import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "backend"))

os.environ.setdefault("REALTIME", "false")
os.environ.setdefault("INLINE_TASKS", "true")
os.environ.setdefault("REDIS_URL", "none")

from app.main import app  # noqa: E402

__all__ = ["app"]
