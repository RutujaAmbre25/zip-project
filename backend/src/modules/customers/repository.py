"""Tenant-scoped SQLAlchemy repository queries for customers and measurements."""

from __future__ import annotations

from sqlalchemy import func, or_

from src.database import db
from src.modules.customers.models import Customer, MeasurementVersion


def get_customer_by_id(tenant_id: str, customer_id: str) -> Customer | None:
    return db.session.query(Customer).filter_by(id=customer_id, tenant_id=tenant_id).first()


def list_customers(
    tenant_id: str,
    *,
    status: str = "active",
    tier: str = "",
    search: str = "",
    limit: int = 100,
    offset: int = 0,
) -> tuple[list[Customer], int]:
    query = db.session.query(Customer).filter(Customer.tenant_id == tenant_id)

    if status == "active":
        query = query.filter(Customer.is_archived.is_(False))
    elif status == "archived":
        query = query.filter(Customer.is_archived.is_(True))

    if tier:
        query = query.filter(Customer.tier == tier)

    if search:
        pattern = f"%{search}%"
        digits = "".join(ch for ch in search if ch.isdigit())
        conditions = [
            Customer.name.ilike(pattern),
            Customer.phone.ilike(pattern),
            Customer.email.ilike(pattern),
            Customer.customer_code.ilike(pattern),
        ]
        if digits:
            conditions.append(Customer.phone_normalized.ilike(f"%{digits}%"))
        query = query.filter(or_(*conditions))

    total = query.count()
    items = query.order_by(Customer.updated_at.desc()).offset(offset).limit(limit).all()
    return items, total


def find_duplicate_candidates(
    tenant_id: str,
    *,
    phone_normalized: str,
    email: str,
    name: str,
) -> list[Customer]:
    conditions = [Customer.phone_normalized == phone_normalized]
    if email:
        conditions.append(func.lower(Customer.email) == email.lower())
    conditions.append(func.lower(Customer.name) == name.lower())

    return (
        db.session.query(Customer)
        .filter(Customer.tenant_id == tenant_id, or_(*conditions))
        .limit(5)
        .all()
    )


def next_customer_code(tenant_id: str) -> str:
    count = (
        db.session.query(func.count(Customer.id)).filter(Customer.tenant_id == tenant_id).scalar()
        or 0
    )
    candidate_num = 1001 + int(count)
    while (
        db.session.query(Customer.id)
        .filter_by(tenant_id=tenant_id, customer_code=f"CUS-{candidate_num}")
        .first()
        is not None
    ):
        candidate_num += 1
    return f"CUS-{candidate_num}"


def list_measurements_for_customer(tenant_id: str, customer_id: str) -> list[MeasurementVersion]:
    return (
        db.session.query(MeasurementVersion)
        .filter_by(tenant_id=tenant_id, customer_id=customer_id)
        .order_by(MeasurementVersion.version_number.desc())
        .all()
    )


def get_measurement_by_id(
    tenant_id: str, customer_id: str, measurement_id: str
) -> MeasurementVersion | None:
    return (
        db.session.query(MeasurementVersion)
        .filter_by(id=measurement_id, tenant_id=tenant_id, customer_id=customer_id)
        .first()
    )


def next_measurement_version_number(tenant_id: str, customer_id: str) -> int:
    current_max = (
        db.session.query(func.max(MeasurementVersion.version_number))
        .filter_by(tenant_id=tenant_id, customer_id=customer_id)
        .scalar()
    )
    return int(current_max or 0) + 1
