"""SQLAlchemy ORM models for Module 2: Customers and Versioned Measurements."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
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


def _new_id() -> str:
    return str(uuid.uuid4())


def _utcnow() -> datetime:
    return datetime.now(UTC)


def _today_iso() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%d")


class Customer(db.Model):  # type: ignore[name-defined]
    """Tenant-scoped tailoring customer profile."""

    __tablename__ = "customers"
    __table_args__ = (
        UniqueConstraint("tenant_id", "customer_code", name="uq_customers_tenant_code"),
        Index("ix_customers_tenant_archived", "tenant_id", "is_archived"),
        Index("ix_customers_tenant_phone_norm", "tenant_id", "phone_normalized"),
        Index("ix_customers_tenant_name", "tenant_id", "name"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    tenant_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    customer_code: Mapped[str] = mapped_column(String(32), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    phone: Mapped[str] = mapped_column(String(40), nullable=False)
    phone_normalized: Mapped[str] = mapped_column(String(32), nullable=False)
    email: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    address: Mapped[str] = mapped_column(String(300), nullable=False, default="")
    tier: Mapped[str] = mapped_column(String(16), nullable=False, default="Standard")
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    is_archived: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    last_visit_date: Mapped[str] = mapped_column(String(10), nullable=False, default=_today_iso)
    created_by_user_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow
    )

    measurements: Mapped[list[MeasurementVersion]] = relationship(
        back_populates="customer",
        cascade="all, delete-orphan",
        order_by="MeasurementVersion.version_number.desc()",
    )


class MeasurementVersion(db.Model):  # type: ignore[name-defined]
    """Immutable dated measurement snapshot belonging to a customer and tenant."""

    __tablename__ = "measurement_versions"
    __table_args__ = (
        UniqueConstraint(
            "customer_id", "version_number", name="uq_measurement_versions_customer_ver"
        ),
        Index(
            "ix_measurement_versions_tenant_customer_ver",
            "tenant_id",
            "customer_id",
            "version_number",
        ),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    tenant_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False, index=True
    )
    customer_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("customers.id", ondelete="CASCADE"), nullable=False, index=True
    )
    version_number: Mapped[int] = mapped_column(Integer, nullable=False)
    version_label: Mapped[str] = mapped_column(String(16), nullable=False)
    recorded_date: Mapped[str] = mapped_column(String(10), nullable=False, default=_today_iso)
    session_label: Mapped[str] = mapped_column(String(120), nullable=False, default="Fit Session")
    garment_category: Mapped[str] = mapped_column(String(120), nullable=False)
    unit: Mapped[str] = mapped_column(String(4), nullable=False)
    chest_bust: Mapped[Decimal] = mapped_column(Numeric(7, 2), nullable=False)
    waist: Mapped[Decimal] = mapped_column(Numeric(7, 2), nullable=False)
    length: Mapped[Decimal] = mapped_column(Numeric(7, 2), nullable=False)
    shoulder: Mapped[Decimal | None] = mapped_column(Numeric(7, 2), nullable=True)
    sleeve: Mapped[Decimal | None] = mapped_column(Numeric(7, 2), nullable=True)
    hip: Mapped[Decimal | None] = mapped_column(Numeric(7, 2), nullable=True)
    fit_notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    recorded_by_user_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    recorded_by_name: Mapped[str] = mapped_column(String(120), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    customer: Mapped[Customer] = relationship(back_populates="measurements")
