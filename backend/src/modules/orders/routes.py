"""REST API routes for Module 3: Orders, Lifecycle Transitions, and Designer Studio."""

from __future__ import annotations

from flask import Blueprint, Response, g, request

from src.common.responses import success_response
from src.modules.auth.models import TenantMembership, User
from src.modules.auth.security import require_permission
from src.modules.orders import schemas, service

orders_bp = Blueprint("orders", __name__)


@orders_bp.get("/orders/assignable-staff")
@require_permission("view_orders")
def list_assignable_staff() -> tuple[Response, int]:
    """List active staff members within the tenant for order assignment filters."""
    tenant_id: str = g.tenant_id
    return success_response({"staff": service.list_assignable_staff(tenant_id)})


@orders_bp.get("/orders")
@require_permission("view_orders")
def list_orders() -> tuple[Response, int]:
    """List and filter orders scoped to the authenticated tenant."""
    tenant_id: str = g.tenant_id
    params = schemas.validate_list_orders_params(request.args)
    data = service.list_orders_for_tenant(tenant_id, params)
    return success_response(data)


@orders_bp.post("/orders")
@require_permission("edit_orders")
def create_order() -> tuple[Response, int]:
    """Create a stitching order (idempotent via Idempotency-Key header or body key)."""
    tenant_id: str = g.tenant_id
    user: User = g.current_user
    membership: TenantMembership = g.current_membership
    header_key = request.headers.get("Idempotency-Key", "")
    payload = schemas.validate_create_order_payload(request.get_json(silent=True), header_key)
    order, created = service.create_order(
        tenant_id=tenant_id,
        data=payload,
        actor_user=user,
        actor_membership=membership,
    )
    return success_response(order, status_code=201 if created else 200)


@orders_bp.get("/orders/<order_id>")
@require_permission("view_orders")
def get_order(order_id: str) -> tuple[Response, int]:
    """Fetch order detail with frozen measurement snapshot, history, and design studio items."""
    tenant_id: str = g.tenant_id
    return success_response(service.get_order_detail(tenant_id, order_id))


@orders_bp.patch("/orders/<order_id>")
@require_permission("edit_orders")
def update_order(order_id: str) -> tuple[Response, int]:
    """Update editable order fields while preserving originalPromisedDate and measurement link."""
    tenant_id: str = g.tenant_id
    user: User = g.current_user
    membership: TenantMembership = g.current_membership
    updates = schemas.validate_update_order_payload(request.get_json(silent=True))
    order = service.update_order(
        tenant_id=tenant_id,
        order_id=order_id,
        updates=updates,
        actor_user=user,
        actor_membership=membership,
    )
    return success_response(order)


@orders_bp.post("/orders/<order_id>/transition")
@require_permission("edit_orders")
def transition_order(order_id: str) -> tuple[Response, int]:
    """Advance or roll back an order one stage along the defined lifecycle."""
    tenant_id: str = g.tenant_id
    user: User = g.current_user
    membership: TenantMembership = g.current_membership
    payload = schemas.validate_transition_payload(request.get_json(silent=True))
    order = service.transition_order_stage(
        tenant_id=tenant_id,
        order_id=order_id,
        to_stage=payload["to_stage"],
        note=payload["note"],
        handover_notes=payload["handover_notes"],
        actor_user=user,
        actor_membership=membership,
    )
    return success_response(order)


@orders_bp.post("/orders/<order_id>/cancel")
@require_permission("edit_orders")
def cancel_order(order_id: str) -> tuple[Response, int]:
    """Cancel a non-terminal order with a mandatory reason."""
    tenant_id: str = g.tenant_id
    user: User = g.current_user
    membership: TenantMembership = g.current_membership
    reason = schemas.validate_cancel_payload(request.get_json(silent=True))
    order = service.cancel_order(
        tenant_id=tenant_id,
        order_id=order_id,
        reason=reason,
        actor_user=user,
        actor_membership=membership,
    )
    return success_response(order)


@orders_bp.post("/orders/<order_id>/design-revisions")
@require_permission("edit_orders")
def add_design_revision(order_id: str) -> tuple[Response, int]:
    """Record a new timestamped design instruction revision."""
    tenant_id: str = g.tenant_id
    user: User = g.current_user
    membership: TenantMembership = g.current_membership
    instructions = schemas.validate_design_revision_payload(request.get_json(silent=True))
    order = service.add_design_revision(
        tenant_id=tenant_id,
        order_id=order_id,
        instructions=instructions,
        actor_user=user,
        actor_membership=membership,
    )
    return success_response(order, status_code=201)


@orders_bp.post("/orders/<order_id>/design-references")
@require_permission("edit_orders")
def add_design_reference(order_id: str) -> tuple[Response, int]:
    """Attach a validated swatch/sketch/reference URL to an order."""
    tenant_id: str = g.tenant_id
    user: User = g.current_user
    membership: TenantMembership = g.current_membership
    data = schemas.validate_design_reference_payload(request.get_json(silent=True))
    order = service.add_design_reference(
        tenant_id=tenant_id,
        order_id=order_id,
        data=data,
        actor_user=user,
        actor_membership=membership,
    )
    return success_response(order, status_code=201)
