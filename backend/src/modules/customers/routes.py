"""REST API routes for Module 2: Customers and Versioned Measurements."""

from __future__ import annotations

from flask import Blueprint, Response, g, request

from src.common.responses import success_response
from src.modules.auth.models import TenantMembership, User
from src.modules.auth.security import require_permission
from src.modules.customers import schemas, service

customers_bp = Blueprint("customers", __name__)


@customers_bp.get("/customers")
@require_permission("view_customers")
def list_customers() -> tuple[Response, int]:
    """List and search customers scoped to the authenticated tenant."""
    tenant_id: str = g.tenant_id
    params = schemas.validate_list_customers_params(request.args)
    data = service.list_customers_for_tenant(tenant_id, params)
    return success_response(data)


@customers_bp.post("/customers")
@require_permission("manage_customers")
def create_customer() -> tuple[Response, int]:
    """Create a customer profile with duplicate detection warning."""
    tenant_id: str = g.tenant_id
    user: User = g.current_user
    membership: TenantMembership = g.current_membership
    payload = schemas.validate_create_customer_payload(request.get_json(silent=True))
    customer = service.create_customer(
        tenant_id=tenant_id,
        data=payload,
        actor_user=user,
        actor_membership=membership,
    )
    return success_response(customer, status_code=201)


@customers_bp.get("/customers/<customer_id>")
@require_permission("view_customers")
def get_customer(customer_id: str) -> tuple[Response, int]:
    """Fetch a single customer profile with newest-first measurement history."""
    tenant_id: str = g.tenant_id
    customer = service.get_customer_detail(tenant_id, customer_id)
    return success_response(customer)


@customers_bp.patch("/customers/<customer_id>")
@require_permission("manage_customers")
def update_customer(customer_id: str) -> tuple[Response, int]:
    """Update customer profile fields without modifying historical measurements."""
    tenant_id: str = g.tenant_id
    user: User = g.current_user
    membership: TenantMembership = g.current_membership
    updates = schemas.validate_update_customer_payload(request.get_json(silent=True))
    customer = service.update_customer(
        tenant_id=tenant_id,
        customer_id=customer_id,
        updates=updates,
        actor_user=user,
        actor_membership=membership,
    )
    return success_response(customer)


@customers_bp.post("/customers/<customer_id>/archive")
@require_permission("manage_customers")
def archive_customer(customer_id: str) -> tuple[Response, int]:
    """Archive a customer without deleting history."""
    tenant_id: str = g.tenant_id
    user: User = g.current_user
    membership: TenantMembership = g.current_membership
    customer = service.set_customer_archived(
        tenant_id=tenant_id,
        customer_id=customer_id,
        archived=True,
        actor_user=user,
        actor_membership=membership,
    )
    return success_response(customer)


@customers_bp.post("/customers/<customer_id>/restore")
@require_permission("manage_customers")
def restore_customer(customer_id: str) -> tuple[Response, int]:
    """Restore an archived customer to active status."""
    tenant_id: str = g.tenant_id
    user: User = g.current_user
    membership: TenantMembership = g.current_membership
    customer = service.set_customer_archived(
        tenant_id=tenant_id,
        customer_id=customer_id,
        archived=False,
        actor_user=user,
        actor_membership=membership,
    )
    return success_response(customer)


@customers_bp.get("/customers/<customer_id>/measurements")
@require_permission("view_customers")
def list_measurements(customer_id: str) -> tuple[Response, int]:
    """List immutable measurement versions for a customer (newest first)."""
    tenant_id: str = g.tenant_id
    versions = service.list_measurements(tenant_id, customer_id)
    return success_response({"measurements": versions})


@customers_bp.post("/customers/<customer_id>/measurements")
@require_permission("manage_customers")
def create_measurement(customer_id: str) -> tuple[Response, int]:
    """Record a new immutable dated measurement version for a customer."""
    tenant_id: str = g.tenant_id
    user: User = g.current_user
    membership: TenantMembership = g.current_membership
    payload = schemas.validate_create_measurement_payload(request.get_json(silent=True))
    version = service.record_measurement_version(
        tenant_id=tenant_id,
        customer_id=customer_id,
        data=payload,
        actor_user=user,
        actor_membership=membership,
    )
    return success_response(version, status_code=201)


@customers_bp.get("/customers/<customer_id>/measurements/<measurement_id>")
@require_permission("view_customers")
def get_measurement(customer_id: str, measurement_id: str) -> tuple[Response, int]:
    """Fetch a specific immutable measurement version (used by Orders linkage)."""
    tenant_id: str = g.tenant_id
    version = service.get_measurement(tenant_id, customer_id, measurement_id)
    return success_response(version)
