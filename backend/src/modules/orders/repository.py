"""Tenant-scoped SQLAlchemy queries for Module 3 Orders & Designer Studio."""

from __future__ import annotations

from sqlalchemy import func, or_

from src.database import db
from src.modules.auth.models import TenantMembership, User
from src.modules.customers.models import Customer
from src.modules.orders.models import Order, OrderDesignRevision


def get_order_by_id(tenant_id: str, order_id: str) -> Order | None:
    return db.session.query(Order).filter_by(id=order_id, tenant_id=tenant_id).first()


def get_order_by_idempotency_key(tenant_id: str, key: str) -> Order | None:
    return db.session.query(Order).filter_by(tenant_id=tenant_id, idempotency_key=key).first()


def list_orders(
    tenant_id: str,
    *,
    stage: str = "",
    priority: str = "",
    search: str = "",
    customer_id: str = "",
    assigned_membership_id: str = "",
    limit: int = 100,
    offset: int = 0,
) -> tuple[list[Order], int]:
    query = (
        db.session.query(Order)
        .join(Customer, Customer.id == Order.customer_id)
        .filter(Order.tenant_id == tenant_id)
    )

    if stage:
        query = query.filter(Order.stage == stage)
    if priority:
        query = query.filter(Order.priority == priority)
    if customer_id:
        query = query.filter(Order.customer_id == customer_id)
    if assigned_membership_id:
        query = query.filter(Order.assigned_membership_id == assigned_membership_id)
    if search:
        pattern = f"%{search}%"
        query = query.filter(
            or_(
                Order.order_number.ilike(pattern),
                Order.garment_category.ilike(pattern),
                Customer.name.ilike(pattern),
                Customer.phone.ilike(pattern),
                Customer.customer_code.ilike(pattern),
            )
        )

    total = query.count()
    items = query.order_by(Order.created_at.desc()).offset(offset).limit(limit).all()
    return items, total


def next_order_number(tenant_id: str) -> str:
    count = (
        db.session.query(func.count(Order.id)).filter(Order.tenant_id == tenant_id).scalar() or 0
    )
    candidate_num = 1001 + int(count)
    while (
        db.session.query(Order.id)
        .filter_by(tenant_id=tenant_id, order_number=f"ORD-{candidate_num}")
        .first()
        is not None
    ):
        candidate_num += 1
    return f"ORD-{candidate_num}"


def next_design_revision_number(tenant_id: str, order_id: str) -> int:
    current_max = (
        db.session.query(func.max(OrderDesignRevision.revision_number))
        .filter_by(tenant_id=tenant_id, order_id=order_id)
        .scalar()
    )
    return int(current_max or 0) + 1


def get_active_membership(tenant_id: str, membership_id: str) -> TenantMembership | None:
    return (
        db.session.query(TenantMembership)
        .filter_by(id=membership_id, tenant_id=tenant_id, status="active")
        .first()
    )


def list_assignable_staff(tenant_id: str) -> list[tuple[TenantMembership, User]]:
    return (
        db.session.query(TenantMembership, User)
        .join(User, User.id == TenantMembership.user_id)
        .filter(
            TenantMembership.tenant_id == tenant_id,
            TenantMembership.status == "active",
            User.is_active.is_(True),
        )
        .order_by(User.full_name.asc())
        .all()
    )
