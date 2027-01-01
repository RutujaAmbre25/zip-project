"""REST API routes for Module 1: Auth, Onboarding, Tenant Settings, Staff, and Audit."""

from __future__ import annotations

from flask import Blueprint, Response, current_app, g, request

from src.common.errors import BadRequestError
from src.common.responses import success_response
from src.config import Settings
from src.modules.auth import schemas, service
from src.modules.auth.models import Tenant, TenantMembership, User, UserSession
from src.modules.auth.security import enforce_rate_limit, require_auth, require_permission

auth_bp = Blueprint("auth", __name__)


def _attach_session_cookie(response: Response, token: str) -> None:
    settings: Settings = current_app.config["SETTINGS"]
    response.set_cookie(
        key=settings.session_cookie_name,
        value=token,
        max_age=settings.session_ttl_hours * 3600,
        httponly=True,
        samesite="Lax",
        secure=settings.session_cookie_secure,
        path="/",
    )


def _clear_session_cookie(response: Response) -> None:
    settings: Settings = current_app.config["SETTINGS"]
    response.delete_cookie(
        key=settings.session_cookie_name,
        path="/",
        samesite="Lax",
    )


@auth_bp.post("/auth/register")
def register() -> tuple[Response, int]:
    """Onboard a new tailoring shop tenant and its Owner account."""
    payload = schemas.validate_register_payload(request.get_json(silent=True))
    enforce_rate_limit("register", payload["email"])
    bundle = service.register_shop_and_owner(payload)
    response, status = success_response(bundle, status_code=201)
    _attach_session_cookie(response, bundle["token"])
    return response, status


@auth_bp.post("/auth/login")
def login() -> tuple[Response, int]:
    """Authenticate an existing staff user and start a server-side session."""
    payload = schemas.validate_login_payload(request.get_json(silent=True))
    enforce_rate_limit("login", payload["email"])
    bundle = service.authenticate_user(payload["email"], payload["password"])
    response, status = success_response(bundle, status_code=200)
    _attach_session_cookie(response, bundle["token"])
    return response, status


@auth_bp.post("/auth/logout")
@require_auth
def logout() -> tuple[Response, int]:
    """Revoke the current session and clear the session cookie."""
    session: UserSession = g.auth_session
    user: User = g.current_user
    membership: TenantMembership = g.current_membership
    service.logout_session(session, user, membership)
    response, status = success_response({"loggedOut": True})
    _clear_session_cookie(response)
    return response, status


@auth_bp.get("/auth/me")
@require_auth
def get_me() -> tuple[Response, int]:
    """Return the authenticated user, membership, permissions, and shop profile."""
    user: User = g.current_user
    membership: TenantMembership = g.current_membership
    tenant: Tenant = g.current_tenant
    return success_response(service.serialize_auth_bundle(user, membership, tenant))


@auth_bp.patch("/auth/me")
@require_auth
def update_me() -> tuple[Response, int]:
    """Update the signed-in user's own name or password."""
    user: User = g.current_user
    membership: TenantMembership = g.current_membership
    updates = schemas.validate_update_profile_payload(request.get_json(silent=True))
    updated_user = service.update_own_profile(user, membership, updates)
    return success_response({"user": updated_user})


@auth_bp.post("/auth/invitations/accept")
def accept_invitation() -> tuple[Response, int]:
    """Accept a single-use staff invitation and start an authenticated session."""
    payload = schemas.validate_accept_invite_payload(request.get_json(silent=True))
    enforce_rate_limit("accept_invite")
    bundle = service.accept_staff_invitation(payload)
    response, status = success_response(bundle, status_code=201)
    _attach_session_cookie(response, bundle["token"])
    return response, status


@auth_bp.post("/auth/recovery/request")
def request_recovery() -> tuple[Response, int]:
    """Request a password reset token without revealing whether the account exists."""
    email = schemas.validate_recovery_request_payload(request.get_json(silent=True))
    enforce_rate_limit("recovery_request", email)
    service.request_password_recovery(email)
    return success_response(
        {
            "message": (
                "If an active account matches that email, a password reset instruction "
                "has been generated."
            )
        }
    )


@auth_bp.post("/auth/recovery/reset")
def reset_recovery() -> tuple[Response, int]:
    """Reset password using a valid single-use recovery token."""
    payload = schemas.validate_recovery_reset_payload(request.get_json(silent=True))
    enforce_rate_limit("recovery_reset")
    service.reset_password_with_token(payload["token"], payload["new_password"])
    return success_response({"reset": True, "message": "Password updated. Please sign in again."})


@auth_bp.get("/tenant")
@require_auth
def get_tenant() -> tuple[Response, int]:
    """Return the active shop profile and settings for the authenticated tenant."""
    tenant: Tenant = g.current_tenant
    return success_response(service.serialize_tenant(tenant))


@auth_bp.patch("/tenant")
@require_permission("manage_shop")
def update_tenant() -> tuple[Response, int]:
    """Update shop profile and preferences (Owner only)."""
    tenant: Tenant = g.current_tenant
    user: User = g.current_user
    membership: TenantMembership = g.current_membership
    updates = schemas.validate_update_tenant_payload(request.get_json(silent=True))
    updated = service.update_tenant_profile(tenant, user, membership, updates)
    return success_response(updated)


@auth_bp.get("/staff")
@require_permission("view_staff")
def list_staff() -> tuple[Response, int]:
    """List staff members belonging to the authenticated tenant."""
    tenant_id: str = g.tenant_id
    return success_response({"staff": service.list_staff_members(tenant_id)})


@auth_bp.patch("/staff/<membership_id>")
@require_permission("manage_staff")
def update_staff(membership_id: str) -> tuple[Response, int]:
    """Update a staff member's role, status, title, or specialty (Owner only)."""
    tenant_id: str = g.tenant_id
    user: User = g.current_user
    membership: TenantMembership = g.current_membership
    updates = schemas.validate_update_staff_payload(request.get_json(silent=True))
    updated = service.update_staff_member(
        tenant_id=tenant_id,
        membership_id=membership_id,
        updates=updates,
        actor_user=user,
        actor_membership=membership,
    )
    return success_response(updated)


@auth_bp.get("/staff/invitations")
@require_permission("manage_staff")
def list_invitations() -> tuple[Response, int]:
    """List staff invitations for the authenticated tenant (Owner only)."""
    tenant_id: str = g.tenant_id
    return success_response({"invitations": service.list_staff_invitations(tenant_id)})


@auth_bp.post("/staff/invitations")
@require_permission("manage_staff")
def create_invitation() -> tuple[Response, int]:
    """Create a single-use staff invitation (Owner only)."""
    tenant_id: str = g.tenant_id
    user: User = g.current_user
    membership: TenantMembership = g.current_membership
    payload = schemas.validate_invite_payload(request.get_json(silent=True))
    created = service.create_staff_invitation(
        tenant_id=tenant_id,
        data=payload,
        actor_user=user,
        actor_membership=membership,
    )
    return success_response(created, status_code=201)


@auth_bp.post("/staff/invitations/<invitation_id>/revoke")
@require_permission("manage_staff")
def revoke_invitation(invitation_id: str) -> tuple[Response, int]:
    """Revoke a pending staff invitation (Owner only)."""
    tenant_id: str = g.tenant_id
    user: User = g.current_user
    membership: TenantMembership = g.current_membership
    revoked = service.revoke_staff_invitation(
        tenant_id=tenant_id,
        invitation_id=invitation_id,
        actor_user=user,
        actor_membership=membership,
    )
    return success_response(revoked)


@auth_bp.get("/audit-events")
@require_permission("view_audit")
def list_audit() -> tuple[Response, int]:
    """List and search tenant-scoped audit events (Owner/Manager only)."""
    tenant_id: str = g.tenant_id
    search = request.args.get("search", "")
    try:
        limit = int(request.args.get("limit", "50"))
        offset = int(request.args.get("offset", "0"))
    except ValueError as exc:
        raise BadRequestError("limit and offset must be valid integers.") from exc
    data = service.list_audit_events(tenant_id, search=search, limit=limit, offset=offset)
    return success_response(data)
