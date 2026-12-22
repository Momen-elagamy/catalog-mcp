"""the question's normalised text and the product a model named

Revision ID: b1d4c7e9a203
Revises: 9f2c1d4a7b10
Create Date: 2026-12-22 17:10:00.000000

"""

import sqlalchemy as sa
from alembic import op

revision = "b1d4c7e9a203"
down_revision = "9f2c1d4a7b10"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("questions", sa.Column("query_norm", sa.String(length=400), nullable=False, server_default=""))
    op.add_column("questions", sa.Column("ai_label", sa.String(length=120), nullable=False, server_default=""))
    op.add_column("questions", sa.Column("ai_confidence", sa.Float(), nullable=True))
    op.create_index("ix_questions_query_norm", "questions", ["query_norm"])
    # Existing rows are backfilled by app.schema.backfill(), which runs at
    # startup and uses the same normaliser the write path uses, so old and new
    # questions can never disagree about spelling.


def downgrade() -> None:
    op.drop_index("ix_questions_query_norm", table_name="questions")
    op.drop_column("questions", "ai_confidence")
    op.drop_column("questions", "ai_label")
    op.drop_column("questions", "query_norm")
