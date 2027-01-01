"""SQLAlchemy ORM models for Module 3: Orders, Status History, and Designer Studio."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy import (
    JSON,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.database import db
from src.modules.auth.models import TenantMembership
from src.modules.customers.models import Customer, MeasurementVersion


def _new_id() -> str:
    return str(uuid.uuid4())


def _utcnow() -> datetime:
    return datetime.now(UTC)


def _today_iso() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%d")


class Order(db.Model):  # type: ignore[name-defined]
    """Tenant-scoped bespoke stitching order linked to a customer and frozen measurement version."""

    __tablename__ = "orders"
    __table_args__ = (
        UniqueConstraint("tenant_id", "order_number", name="uq_orders_tenant_number"),
        UniqueConstraint("tenant_id", "idempotency_key", name="uq_orders_tenant_idempotency"),
        Index("ix_orders_tenant_stage", "tenant_id", "stage"),
        Index("ix_orders_tenant_promised", "tenant_id", "promised_date"),
        Index("ix_orders_tenant_assignee", "tenant_id", "assigned_membership_id"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    tenant_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    order_number: Mapped[str] = mapped_column(String(32), nullable=False)
    customer_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("customers.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    measurement_version_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("measurement_versions.id", ondelete="RESTRICT"), nullable=True
    )
    measurement_version_label: Mapped[str] = mapped_column(
        String(32), nullable=False, default="baseline"
    )
    garment_category: Mapped[str] = mapped_column(String(160), nullable=False)
    order_date: Mapped[str] = mapped_column(String(10), nullable=False, default=_today_iso)
    promised_date: Mapped[str] = mapped_column(String(10), nullable=False)
    original_promised_date: Mapped[str] = mapped_column(String(10), nullable=False)
    promised_time_label: Mapped[str] = mapped_column(String(32), nullable=False, default="")
    priority: Mapped[str] = mapped_column(String(16), nullable=False, default="Normal")
    stage: Mapped[str] = mapped_column(String(32), nullable=False, default="Measured")
    assigned_membership_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("tenant_memberships.id", ondelete="SET NULL"), nullable=True
    )
    agreed_price: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    design_notes_json: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    cancellation_reason: Mapped[str] = mapped_column(Text, nullable=False, default="")
    handover_notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    delivered_by_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    idempotency_key: Mapped[str | None] = mapped_column(String(128), nullable=True)
    created_by_user_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow
    )

    customer: Mapped[Customer] = relationship()
    measurement_version: Mapped[MeasurementVersion | None] = relationship()
    assigned_membership: Mapped[TenantMembership | None] = relationship()
    status_history: Mapped[list[OrderStatusHistory]] = relationship(
        back_populates="order",
        cascade="all, delete-orphan",
        order_by="OrderStatusHistory.created_at.desc()",
    )
    design_revisions: Mapped[list[OrderDesignRevision]] = relationship(
        back_populates="order",
        cascade="all, delete-orphan",
        order_by="OrderDesignRevision.revision_number.desc()",
    )
    design_references: Mapped[list[OrderDesignReference]] = relationship(
        back_populates="order",
        cascade="all, delete-orphan",
        order_by="OrderDesignReference.created_at.desc()",
    )


class OrderStatusHistory(db.Model):  # type: ignore[name-defined]
    """Immutable audit log of order stage transitions."""

    __tablename__ = "order_status_history"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    tenant_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    order_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True
    )
    from_status: Mapped[str] = mapped_column(String(32), nullable=False)
    to_status: Mapped[str] = mapped_column(String(32), nullable=False)
    actor_user_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    actor_name: Mapped[str] = mapped_column(String(120), nullable=False)
    note: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    order: Mapped[Order] = relationship(back_populates="status_history")


class OrderDesignRevision(db.Model):  # type: ignore[name-defined]
    """Timestamped, attributable revision of approved design instructions."""

    __tablename__ = "order_design_revisions"
    __table_args__ = (
        UniqueConstraint("order_id", "revision_number", name="uq_order_design_rev_num"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    tenant_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    order_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True
    )
    revision_number: Mapped[int] = mapped_column(Integer, nullable=False)
    revision_label: Mapped[str] = mapped_column(String(24), nullable=False)
    instructions: Mapped[str] = mapped_column(Text, nullable=False)
    updated_by_user_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    updated_by_name: Mapped[str] = mapped_column(String(120), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    order: Mapped[Order] = relationship(back_populates="design_revisions")


class OrderDesignReference(db.Model):  # type: ignore[name-defined]
    """Validated design swatch, sketch, or visual reference attached to an order."""

    __tablename__ = "order_design_references"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    tenant_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    order_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("orders.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    reference_url: Mapped[str] = mapped_column(String(500), nullable=False)
    ref_type: Mapped[str] = mapped_column(String(24), nullable=False, default="Reference")
    uploaded_by_user_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    uploaded_by_name: Mapped[str] = mapped_column(String(120), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    order: Mapped[Order] = relationship(back_populates="design_references")
