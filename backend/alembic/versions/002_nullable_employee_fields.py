"""Make employee fields nullable for registration simplicity

Revision ID: 002_nullable_employee_fields
Revises: 001_master_schema
Create Date: 2026-11-16
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = '002_nullable_employee_fields'
down_revision: Union[str, None] = '001_master_schema'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

def upgrade() -> None:
    with op.batch_alter_table("employees", recreate="always") as batch_op:
        batch_op.alter_column("department_id", existing_type=sa.Integer(), nullable=True)
        batch_op.alter_column("designation_id", existing_type=sa.Integer(), nullable=True)
        batch_op.alter_column("first_name", existing_type=sa.String(80), nullable=True)
        batch_op.alter_column("last_name", existing_type=sa.String(80), nullable=True)

def downgrade() -> None:
    with op.batch_alter_table("employees", recreate="always") as batch_op:
        batch_op.alter_column("department_id", existing_type=sa.Integer(), nullable=False)
        batch_op.alter_column("designation_id", existing_type=sa.Integer(), nullable=False)
        batch_op.alter_column("first_name", existing_type=sa.String(80), nullable=False)
        batch_op.alter_column("last_name", existing_type=sa.String(80), nullable=False)
