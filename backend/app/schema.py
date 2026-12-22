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

_STATEMENTS = (
    "ALTER TABLE questions ADD COLUMN IF NOT EXISTS query_norm VARCHAR(400) NOT NULL DEFAULT ''",
    "ALTER TABLE questions ADD COLUMN IF NOT EXISTS ai_label VARCHAR(120) NOT NULL DEFAULT ''",
    "ALTER TABLE questions ADD COLUMN IF NOT EXISTS ai_confidence DOUBLE PRECISION",
    "CREATE INDEX IF NOT EXISTS ix_questions_query_norm ON questions (query_norm)",
)


def _missing_columns() -> set[str]:
    with engine.connect() as conn:
        rows = conn.execute(
            text(
                "SELECT column_name FROM information_schema.columns "
                "WHERE table_name = 'questions'"
            )
        ).all()
    return {row[0] for row in rows}


def ensure_columns() -> None:
    """Add the columns where the database is older than the model.

    One cheap read decides it: a cold start must not pay for four DDL round
    trips against a database across the network, every single time.
    """
    try:
        present = _missing_columns()
    except Exception as error:
        log.debug("schema check skipped: %s", error)
        return
    if not present or {"query_norm", "ai_label", "ai_confidence"} <= present:
        return
    for statement in _STATEMENTS:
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
