"""Module 2: customers and immutable versioned measurement_versions with RLS.

Revision ID: 0002_module2_customers_measurements
Revises: 0001_module1_auth_tenant_audit
Create Date: 2026-12-26
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0002_module2_customers_measurements"
down_revision = "0001_module1_auth_tenant_audit"
branch_labels = None
depends_on = None

_RLS_TABLES = (
    "customers",
    "measurement_versions",
)


def upgrade() -> None:
    op.create_table(
        "customers",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("tenant_id", sa.String(length=36), nullable=False),
        sa.Column("customer_code", sa.String(length=32), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("phone", sa.String(length=40), nullable=False),
        sa.Column("phone_normalized", sa.String(length=32), nullable=False),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("address", sa.String(length=300), nullable=False),
        sa.Column("tier", sa.String(length=16), nullable=False),
        sa.Column("notes", sa.Text(), nullable=False),
        sa.Column("is_archived", sa.Boolean(), nullable=False),
        sa.Column("last_visit_date", sa.String(length=10), nullable=False),
        sa.Column("created_by_user_id", sa.String(length=36), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["created_by_user_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["tenant_id"], ["tenants.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("tenant_id", "customer_code", name="uq_customers_tenant_code"),
    )
    op.create_index("ix_customers_tenant_id", "customers", ["tenant_id"])
    op.create_index("ix_customers_tenant_archived", "customers", ["tenant_id", "is_archived"])
    op.create_index(
        "ix_customers_tenant_phone_norm", "customers", ["tenant_id", "phone_normalized"]
    )
    op.create_index("ix_customers_tenant_name", "customers", ["tenant_id", "name"])

    op.create_table(
        "measurement_versions",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("tenant_id", sa.String(length=36), nullable=False),
        sa.Column("customer_id", sa.String(length=36), nullable=False),
        sa.Column("version_number", sa.Integer(), nullable=False),
        sa.Column("version_label", sa.String(length=16), nullable=False),
        sa.Column("recorded_date", sa.String(length=10), nullable=False),
        sa.Column("session_label", sa.String(length=120), nullable=False),
        sa.Column("garment_category", sa.String(length=120), nullable=False),
        sa.Column("unit", sa.String(length=4), nullable=False),
        sa.Column("chest_bust", sa.Numeric(precision=7, scale=2), nullable=False),
        sa.Column("waist", sa.Numeric(precision=7, scale=2), nullable=False),
        sa.Column("length", sa.Numeric(precision=7, scale=2), nullable=False),
        sa.Column("shoulder", sa.Numeric(precision=7, scale=2), nullable=True),
        sa.Column("sleeve", sa.Numeric(precision=7, scale=2), nullable=True),
        sa.Column("hip", sa.Numeric(precision=7, scale=2), nullable=True),
        sa.Column("fit_notes", sa.Text(), nullable=False),
        sa.Column("recorded_by_user_id", sa.String(length=36), nullable=True),
        sa.Column("recorded_by_name", sa.String(length=120), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["customer_id"], ["customers.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["recorded_by_user_id"], ["users.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["tenant_id"], ["tenants.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "customer_id", "version_number", name="uq_measurement_versions_customer_ver"
        ),
    )
    op.create_index("ix_measurement_versions_tenant_id", "measurement_versions", ["tenant_id"])
    op.create_index("ix_measurement_versions_customer_id", "measurement_versions", ["customer_id"])
    op.create_index(
        "ix_measurement_versions_tenant_customer_ver",
        "measurement_versions",
        ["tenant_id", "customer_id", "version_number"],
    )

    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        for table in _RLS_TABLES:
            op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
            op.execute(f"ALTER TABLE {table} FORCE ROW LEVEL SECURITY")
            op.execute(
                f"CREATE POLICY {table}_tenant_isolation ON {table} "
                "USING (tenant_id = current_setting('app.current_tenant_id', true)) "
                "WITH CHECK (tenant_id = current_setting('app.current_tenant_id', true))"
            )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        for table in _RLS_TABLES:
            op.execute(f"DROP POLICY IF EXISTS {table}_tenant_isolation ON {table}")

    op.drop_table("measurement_versions")
    op.drop_table("customers")
