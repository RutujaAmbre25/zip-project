"""Business logic for Module 3: Orders, Lifecycle Transitions, and Designer Studio."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from src.common.errors import BadRequestError, ConflictError, NotFoundError
from src.database import db
from src.modules.auth.models import TenantMembership, User
from src.modules.auth.service import record_audit_event
from src.modules.customers import repository as customer_repo
from src.modules.customers.service import serialize_measurement
from src.modules.orders import repository
from src.modules.orders.models import (
    Order,
    OrderDesignReference,
    OrderDesignRevision,
    OrderStatusHistory,
)
from src.modules.orders.schemas import ORDER_STAGE_FLOW, TERMINAL_STAGES


def _iso(dt: datetime | None) -> str | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC).isoformat()
    return dt.astimezone(UTC).isoformat()


def _serialize_assignee(membership: TenantMembership | None) -> dict[str, str] | None:
    if membership is None or membership.user is None:
        return None
    initials = "".join(part[0].upper() for part in membership.user.full_name.split()[:2]) or "ST"
    return {
        "id": membership.id,
        "name": membership.user.full_name,
        "role": membership.role,
        "title": membership.title,
        "initials": initials,
    }


def serialize_order(order: Order, *, include_detail: bool = False) -> dict[str, Any]:
    customer = order.customer
    payload: dict[str, Any] = {
        "id": order.id,
        "orderNumber": order.order_number,
        "customerId": order.customer_id,
        "customer": {
            "id": customer.id,
            "customerCode": customer.customer_code,
            "name": customer.name,
            "phone": customer.phone,
            "tier": customer.tier,
        },
        "measurementVersionId": order.measurement_version_id,
        "measurementVersionLabel": order.measurement_version_label,
        "garmentCategory": order.garment_category,
        "orderDate": order.order_date,
        "promisedDate": order.promised_date,
        "originalPromisedDate": order.original_promised_date,
        "promisedTimeLabel": order.promised_time_label,
        "priority": order.priority,
        "stage": order.stage,
        "assignedMembershipId": order.assigned_membership_id,
        "assignee": _serialize_assignee(order.assigned_membership),
        "agreedPrice": float(order.agreed_price),
        "designNotes": list(order.design_notes_json or []),
        "cancellationReason": order.cancellation_reason,
        "handoverNotes": order.handover_notes,
        "deliveredAt": _iso(order.delivered_at),
        "deliveredBy": order.delivered_by_name,
        "createdAt": _iso(order.created_at),
        "updatedAt": _iso(order.updated_at),
    }
    if include_detail:
        payload["measurementSnapshot"] = (
            serialize_measurement(order.measurement_version)
            if order.measurement_version is not None
            else None
        )
        payload["statusHistory"] = [
            {
                "id": h.id,
                "fromStatus": h.from_status,
                "toStatus": h.to_status,
                "actor": h.actor_name,
                "note": h.note,
                "timestamp": _iso(h.created_at),
            }
            for h in order.status_history
        ]
        payload["designRevisions"] = [
            {
                "id": r.id,
                "revisionNumber": r.revision_number,
                "revisionLabel": r.revision_label,
                "instructions": r.instructions,
                "updatedBy": r.updated_by_name,
                "updatedAt": _iso(r.created_at),
            }
            for r in order.design_revisions
        ]
        payload["designReferences"] = [
            {
                "id": ref.id,
                "title": ref.title,
                "referenceUrl": ref.reference_url,
                "type": ref.ref_type,
                "uploadedBy": ref.uploaded_by_name,
                "uploadedAt": _iso(ref.created_at),
            }
            for ref in order.design_references
        ]
    return payload


def list_assignable_staff(tenant_id: str) -> list[dict[str, str]]:
    rows = repository.list_assignable_staff(tenant_id)
    result: list[dict[str, str]] = []
    for membership, user in rows:
        initials = "".join(part[0].upper() for part in user.full_name.split()[:2]) or "ST"
        result.append(
            {
                "id": membership.id,
                "name": user.full_name,
                "role": membership.role,
                "title": membership.title,
                "initials": initials,
            }
        )
    return result


def list_orders_for_tenant(tenant_id: str, params: dict[str, Any]) -> dict[str, Any]:
    items, total = repository.list_orders(
        tenant_id,
        stage=params["stage"],
        priority=params["priority"],
        search=params["search"],
        customer_id=params["customer_id"],
        assigned_membership_id=params["assigned_membership_id"],
        limit=params["limit"],
        offset=params["offset"],
    )
    return {
        "orders": [serialize_order(o, include_detail=False) for o in items],
        "total": total,
        "limit": params["limit"],
        "offset": params["offset"],
    }


def get_order_detail(tenant_id: str, order_id: str) -> dict[str, Any]:
    order = repository.get_order_by_id(tenant_id, order_id)
    if order is None:
        raise NotFoundError("Order not found.")
    return serialize_order(order, include_detail=True)


def create_order(
    *,
    tenant_id: str,
    data: dict[str, Any],
    actor_user: User,
    actor_membership: TenantMembership,
) -> tuple[dict[str, Any], bool]:
    """Create a stitching order idempotently. Returns (order_dict, created)."""
    if data["idempotency_key"]:
        existing = repository.get_order_by_idempotency_key(tenant_id, data["idempotency_key"])
        if existing is not None:
            return serialize_order(existing, include_detail=True), False

    customer = customer_repo.get_customer_by_id(tenant_id, data["customer_id"])
    if customer is None:
        raise NotFoundError("Customer not found.")

    measurement_version_id: str | None = data["measurement_version_id"]
    measurement_version_label = "baseline"
    if measurement_version_id is not None:
        mv = customer_repo.get_measurement_by_id(tenant_id, customer.id, measurement_version_id)
        if mv is None:
            raise BadRequestError("Selected measurement version does not belong to this customer.")
        measurement_version_label = mv.version_label

    assigned_membership_id: str | None = data["assigned_membership_id"]
    if assigned_membership_id is not None:
        assignee = repository.get_active_membership(tenant_id, assigned_membership_id)
        if assignee is None:
            raise BadRequestError("Assigned staff member must be an active member of this shop.")

    order_number = repository.next_order_number(tenant_id)
    order = Order(
        tenant_id=tenant_id,
        order_number=order_number,
        customer_id=customer.id,
        measurement_version_id=measurement_version_id,
        measurement_version_label=measurement_version_label,
        garment_category=data["garment_category"],
        order_date=data["order_date"],
        promised_date=data["promised_date"],
        original_promised_date=data["promised_date"],
        promised_time_label=data["promised_time_label"],
        priority=data["priority"],
        stage="Measured",
        assigned_membership_id=assigned_membership_id,
        agreed_price=data["agreed_price"],
        design_notes_json=data["design_notes"],
        idempotency_key=data["idempotency_key"],
        created_by_user_id=actor_user.id,
    )
    db.session.add(order)
    db.session.flush()

    db.session.add(
        OrderStatusHistory(
            tenant_id=tenant_id,
            order_id=order.id,
            from_status="Created",
            to_status="Measured",
            actor_user_id=actor_user.id,
            actor_name=actor_user.full_name,
            note=f"Order created linked to measurement {measurement_version_label}.",
        )
    )

    if data["design_notes"]:
        db.session.add(
            OrderDesignRevision(
                tenant_id=tenant_id,
                order_id=order.id,
                revision_number=1,
                revision_label="Rev 1",
                instructions="\n".join(data["design_notes"]),
                updated_by_user_id=actor_user.id,
                updated_by_name=actor_user.full_name,
            )
        )

    record_audit_event(
        tenant_id=tenant_id,
        actor_user_id=actor_user.id,
        actor_name=actor_user.full_name,
        actor_role=actor_membership.role,
        action="Order Created",
        category="order",
        target=order.order_number,
        summary=(
            f"Created order for '{order.garment_category}' "
            f"(due {order.promised_date}, meas {measurement_version_label})."
        ),
    )
    db.session.commit()
    return serialize_order(order, include_detail=True), True


def update_order(
    *,
    tenant_id: str,
    order_id: str,
    updates: dict[str, Any],
    actor_user: User,
    actor_membership: TenantMembership,
) -> dict[str, Any]:
    order = repository.get_order_by_id(tenant_id, order_id)
    if order is None:
        raise NotFoundError("Order not found.")
    if order.stage in TERMINAL_STAGES:
        raise ConflictError(f"Cannot edit an order in terminal stage '{order.stage}'.")

    if "promised_date" in updates and updates["promised_date"] < order.order_date:
        raise BadRequestError("Promised delivery date cannot be earlier than the order date.")

    if "assigned_membership_id" in updates and updates["assigned_membership_id"] is not None:
        assignee = repository.get_active_membership(tenant_id, updates["assigned_membership_id"])
        if assignee is None:
            raise BadRequestError("Assigned staff member must be an active member of this shop.")

    # Never overwrite original_promised_date (PRD Section 11.9).
    for attr, value in updates.items():
        setattr(order, attr, value)

    record_audit_event(
        tenant_id=tenant_id,
        actor_user_id=actor_user.id,
        actor_name=actor_user.full_name,
        actor_role=actor_membership.role,
        action="Order Updated",
        category="order",
        target=order.order_number,
        summary=f"Updated order fields: {', '.join(sorted(updates.keys()))}.",
    )
    db.session.commit()
    return serialize_order(order, include_detail=True)


def transition_order_stage(
    *,
    tenant_id: str,
    order_id: str,
    to_stage: str,
    note: str,
    handover_notes: str,
    actor_user: User,
    actor_membership: TenantMembership,
) -> dict[str, Any]:
    order = repository.get_order_by_id(tenant_id, order_id)
    if order is None:
        raise NotFoundError("Order not found.")
    if order.stage in TERMINAL_STAGES:
        raise ConflictError(f"Order is already in terminal stage '{order.stage}'.")
    if order.stage == to_stage:
        return serialize_order(order, include_detail=True)

    current_idx = ORDER_STAGE_FLOW.index(order.stage)
    target_idx = ORDER_STAGE_FLOW.index(to_stage)
    # Allow moving forward one stage or back one stage for alteration/rework.
    if abs(target_idx - current_idx) != 1:
        raise ConflictError(
            f"Invalid stage transition from '{order.stage}' to '{to_stage}'. "
            "Orders can move one step forward or backward at a time."
        )

    from_stage = order.stage
    order.stage = to_stage
    if handover_notes:
        order.handover_notes = handover_notes
    if to_stage == "Delivered":
        order.delivered_at = datetime.now(UTC)
        order.delivered_by_name = actor_user.full_name

    db.session.add(
        OrderStatusHistory(
            tenant_id=tenant_id,
            order_id=order.id,
            from_status=from_stage,
            to_status=to_stage,
            actor_user_id=actor_user.id,
            actor_name=actor_user.full_name,
            note=note or f"Moved from {from_stage} to {to_stage}.",
        )
    )
    record_audit_event(
        tenant_id=tenant_id,
        actor_user_id=actor_user.id,
        actor_name=actor_user.full_name,
        actor_role=actor_membership.role,
        action="Order Stage Changed",
        category="order",
        target=order.order_number,
        summary=f"Stage {from_stage} -> {to_stage}.",
    )
    db.session.commit()
    return serialize_order(order, include_detail=True)


def cancel_order(
    *,
    tenant_id: str,
    order_id: str,
    reason: str,
    actor_user: User,
    actor_membership: TenantMembership,
) -> dict[str, Any]:
    order = repository.get_order_by_id(tenant_id, order_id)
    if order is None:
        raise NotFoundError("Order not found.")
    if order.stage == "Delivered":
        raise ConflictError("Delivered orders cannot be cancelled.")
    if order.stage == "Cancelled":
        raise ConflictError("Order is already cancelled.")

    from_stage = order.stage
    order.stage = "Cancelled"
    order.cancellation_reason = reason

    db.session.add(
        OrderStatusHistory(
            tenant_id=tenant_id,
            order_id=order.id,
            from_status=from_stage,
            to_status="Cancelled",
            actor_user_id=actor_user.id,
            actor_name=actor_user.full_name,
            note=f"Cancelled: {reason}",
        )
    )
    record_audit_event(
        tenant_id=tenant_id,
        actor_user_id=actor_user.id,
        actor_name=actor_user.full_name,
        actor_role=actor_membership.role,
        action="Order Cancelled",
        category="order",
        target=order.order_number,
        summary=f"Cancelled from {from_stage}. Reason: {reason}",
    )
    db.session.commit()
    return serialize_order(order, include_detail=True)


def add_design_revision(
    *,
    tenant_id: str,
    order_id: str,
    instructions: str,
    actor_user: User,
    actor_membership: TenantMembership,
) -> dict[str, Any]:
    order = repository.get_order_by_id(tenant_id, order_id)
    if order is None:
        raise NotFoundError("Order not found.")
    if order.stage in TERMINAL_STAGES:
        raise ConflictError(f"Cannot add design revisions to a {order.stage.lower()} order.")

    rev_num = repository.next_design_revision_number(tenant_id, order.id)
    rev_label = f"Rev {rev_num}"
    revision = OrderDesignRevision(
        tenant_id=tenant_id,
        order_id=order.id,
        revision_number=rev_num,
        revision_label=rev_label,
        instructions=instructions,
        updated_by_user_id=actor_user.id,
        updated_by_name=actor_user.full_name,
    )
    db.session.add(revision)
    order.updated_at = datetime.now(UTC)

    record_audit_event(
        tenant_id=tenant_id,
        actor_user_id=actor_user.id,
        actor_name=actor_user.full_name,
        actor_role=actor_membership.role,
        action="Design Revision Added",
        category="order",
        target=f"{order.order_number} {rev_label}",
        summary=f"Added approved design revision {rev_label}.",
    )
    db.session.commit()
    return serialize_order(order, include_detail=True)


def add_design_reference(
    *,
    tenant_id: str,
    order_id: str,
    data: dict[str, str],
    actor_user: User,
    actor_membership: TenantMembership,
) -> dict[str, Any]:
    order = repository.get_order_by_id(tenant_id, order_id)
    if order is None:
        raise NotFoundError("Order not found.")
    if order.stage in TERMINAL_STAGES:
        raise ConflictError(f"Cannot attach design references to a {order.stage.lower()} order.")

    ref = OrderDesignReference(
        tenant_id=tenant_id,
        order_id=order.id,
        title=data["title"],
        reference_url=data["reference_url"],
        ref_type=data["ref_type"],
        uploaded_by_user_id=actor_user.id,
        uploaded_by_name=actor_user.full_name,
    )
    db.session.add(ref)
    order.updated_at = datetime.now(UTC)

    record_audit_event(
        tenant_id=tenant_id,
        actor_user_id=actor_user.id,
        actor_name=actor_user.full_name,
        actor_role=actor_membership.role,
        action="Design Reference Attached",
        category="order",
        target=order.order_number,
        summary=f"Attached {data['ref_type']}: '{data['title']}'.",
    )
    db.session.commit()
    return serialize_order(order, include_detail=True)
