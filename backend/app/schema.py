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


def ensure_columns() -> None:
    """Add the columns where the database is older than the model."""
    for statement in _STATEMENTS:
        try:
            with engine.begin() as conn:
                conn.execute(text(statement))
        except Exception as error:  # a dialect that cannot spell IF NOT EXISTS
            log.debug("schema step skipped: %s", error)


def backfill(limit: int = 500) -> int:
    """Fill query_norm for rows written before the column existed."""
    with SessionLocal() as db:
        rows = db.scalars(
            select(Question).where(Question.query_norm == "", Question.query != "").limit(limit)
        ).all()
        for row in rows:
            row.query_norm = normalize(row.query)[:400]
        if rows:
            db.commit()
        return len(rows)
