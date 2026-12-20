"""Create the initial application schema.

Revision ID: 0001_initial_schema
Revises:
"""

from alembic import op

from app.database import models  # noqa: F401
from app.database.connection import Base


revision = "0001_initial_schema"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    # checkfirst lets existing databases adopt Alembic without attempting to
    # recreate tables. Future schema changes belong in explicit revisions.
    Base.metadata.create_all(bind=op.get_bind(), checkfirst=True)


def downgrade():
    # This baseline may be applied to an existing database when it is first
    # adopted by Alembic, so dropping its tables cannot be reversed safely.
    pass
