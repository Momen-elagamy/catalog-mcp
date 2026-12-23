"""Columns added after the first deployment.

A fresh database gets them from ``create_all`` and Alembic owns the schema
where a migration can run, but neither helps a serverless deployment whose
database already exists. These statements are idempotent: they run at startup
and cost nothing once applied.
"""

import logging

from sqlalchemy import select, text

from app.db import SessionLocal, engine
from app.matching import normalize
from app.models import Question

log = logging.getLogger(__name__)

# table -> (column the check looks for, statements that add it)
_STATEMENTS = (
    (
        "questions",
        "query_norm",
        (
            "ALTER TABLE questions ADD COLUMN IF NOT EXISTS query_norm VARCHAR(400) NOT NULL DEFAULT ''",
            "ALTER TABLE questions ADD COLUMN IF NOT EXISTS ai_label VARCHAR(120) NOT NULL DEFAULT ''",
            "ALTER TABLE questions ADD COLUMN IF NOT EXISTS ai_confidence DOUBLE PRECISION",
            "CREATE INDEX IF NOT EXISTS ix_questions_query_norm ON questions (query_norm)",
        ),
    ),
    (
        "users",
        "token_version",
        (
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0",
        ),
    ),
    # Its own entry: the gate is the newest column of the group, so a database
    # that already has the older ones still receives these.
    (
        "users",
        "avatar_data",
        (
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_data BYTEA",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_type VARCHAR(60) NOT NULL DEFAULT ''",
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_updated_at TIMESTAMPTZ",
        ),
    ),
    (
        "orders",
        "buyer_user_id",
        (
            "ALTER TABLE orders ADD COLUMN IF NOT EXISTS buyer_user_id INTEGER",
            "CREATE INDEX IF NOT EXISTS ix_orders_buyer_user_id ON orders (buyer_user_id)",
        ),
    ),
)


def _present_columns() -> dict[str, set[str]]:
    with engine.connect() as conn:
        rows = conn.execute(
            text(
                "SELECT table_name, column_name FROM information_schema.columns "
                "WHERE table_name IN ('questions', 'users', 'orders')"
            )
        ).all()
    found: dict[str, set[str]] = {}
    for table, column in rows:
        found.setdefault(table, set()).add(column)
    return found


def ensure_columns() -> None:
    """Add the columns where the database is older than the model.

    One cheap read decides it: a cold start must not pay for a DDL round trip
    against a database across the network, every single time.
    """
    try:
        present = _present_columns()
    except Exception as error:
        log.debug("schema check skipped: %s", error)
        return
    if not present:
        return
    for table, column, statements in _STATEMENTS:
        if column in present.get(table, set()):
            continue
        for statement in statements:
            try:
                with engine.begin() as conn:
                    conn.execute(text(statement))
            except Exception as error:  # a dialect that cannot spell IF NOT EXISTS
                log.debug("schema step skipped: %s", error)


def backfill(limit: int = 500) -> int:
    """Fill query_norm for rows written before the column existed."""
    with SessionLocal() as db:
        pending = db.scalar(
            select(Question.id).where(Question.query_norm == "", Question.query != "").limit(1)
        )
        if pending is None:
            return 0
        rows = db.scalars(
            select(Question).where(Question.query_norm == "", Question.query != "").limit(limit)
        ).all()
        for row in rows:
            row.query_norm = normalize(row.query)[:400]
        if rows:
            db.commit()
        return len(rows)
