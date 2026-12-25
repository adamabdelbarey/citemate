"""add user gemini key fields

Revision ID: 269ff798d54f
Revises: fc20576afc0f
Create Date: 2026-12-24 18:48:11.000000
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = '269ff798d54f'
down_revision: Union[str, None] = 'fc20576afc0f'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('users', sa.Column('encrypted_gemini_key', sa.Text(), nullable=True))
    op.add_column('users', sa.Column('gemini_key_hint', sa.String(length=32), nullable=True))
    op.add_column('users', sa.Column('gemini_onboarding_done', sa.Boolean(), nullable=False, server_default=sa.false()))


def downgrade() -> None:
    op.drop_column('users', 'gemini_onboarding_done')
    op.drop_column('users', 'gemini_key_hint')
    op.drop_column('users', 'encrypted_gemini_key')
