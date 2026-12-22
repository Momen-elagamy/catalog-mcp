"""the delivery address, part by part

Revision ID: 9f2c1d4a7b10
Revises: 68d641b80c4f
Create Date: 2026-12-21 06:55:00.000000

"""

from alembic import op
import sqlalchemy as sa


revision = '9f2c1d4a7b10'
down_revision = '68d641b80c4f'
branch_labels = None
depends_on = None


COLUMNS = [
    ("addr_governorate", 120),
    ("addr_city", 120),
    ("addr_area", 120),
    ("addr_street", 160),
    ("addr_building", 40),
    ("addr_floor", 20),
    ("addr_apartment", 20),
    ("addr_landmark", 200),
]


def upgrade() -> None:
    for name, size in COLUMNS:
        op.add_column(
            "orders",
            sa.Column(name, sa.String(length=size), nullable=False, server_default=""),
        )


def downgrade() -> None:
    for name, _size in COLUMNS:
        op.drop_column("orders", name)
