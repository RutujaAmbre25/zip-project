"""Transactional business logic for Module 1: Auth, Onboarding, Staff, Tenant, Audit."""

from __future__ import annotations

import re
import secrets
from datetime import UTC, datetime, timedelta
from typing import Any

from flask import current_app, has_request_context, request
from sqlalchemy import func, or_

from src.common.errors import BadRequestError, ConflictError, NotFoundError, UnauthorizedError
from src.common.logging import get_logger
from src.common.responses import get_request_id
from src.config import Settings
from src.database import db, set_tenant_rls_context
from src.modules.auth.models import (
    AuditEvent,
    PasswordResetToken,
    StaffInvitation,
    Tenant,
    TenantMembership,
    User,
    UserSession,
)
from src.modules.auth.permissions import get_allowed_tabs_for_role, get_permissions_for_role
from src.modules.auth.security import (
    ensure_utc,
    generate_opaque_token,
    hash_password,
    hash_token,
    verify_password,
)

logger = get_logger("auth")

_SLUG_RE = re.compile(r"[^a-z0-9]+")


def _slugify(name: str) -> str:
    base = _SLUG_RE.sub("-", name.lower()).strip("-") or "atelier"
    return f"{base[:60]}-{secrets.token_hex(3)}"


def _client_ip() -> str | None:
    if not has_request_context():
        return None
    return request.remote_addr


def _client_ua() -> str | None:
    if not has_request_context():
        return None
    ua = request.headers.get("User-Agent", "").strip()
    return ua[:255] if ua else None


def _get_settings() -> Settings:
    settings: Settings = current_app.config["SETTINGS"]
    return settings


def serialize_tenant(tenant: Tenant) -> dict[str, Any]:
    return {
        "id": tenant.id,
        "shopName": tenant.name,
        "shopSubtitle": tenant.subtitle,
        "slug": tenant.slug,
        "phone": tenant.phone,
        "email": tenant.email,
        "address": tenant.address,
        "currency": tenant.currency,
        "timeZone": tenant.time_zone,
        "defaultUnit": tenant.default_unit,
        "language": tenant.language,
        "reminderLeadDays": tenant.reminder_lead_days,
        "allowOverpayment": tenant.allow_overpayment,
        "status": tenant.status,
        "createdAt": ensure_utc(tenant.created_at).isoformat(),
        "updatedAt": ensure_utc(tenant.updated_at).isoformat(),
    }


def serialize_user(user: User) -> dict[str, Any]:
    return {
        "id": user.id,
        "email": user.email,
        "fullName": user.full_name,
        "isActive": user.is_active,
        "createdAt": ensure_utc(user.created_at).isoformat(),
    }


def serialize_membership(membership: TenantMembership, user: User | None = None) -> dict[str, Any]:
    resolved_user = user or membership.user
    initials = "".join(part[0].upper() for part in resolved_user.full_name.split()[:2]) or "ST"
    return {
        "id": membership.id,
        "tenantId": membership.tenant_id,
        "userId": membership.user_id,
        "name": resolved_user.full_name,
        "email": resolved_user.email,
        "role": membership.role,
        "title": membership.title,
        "specialty": membership.specialty,
        "status": membership.status,
        "active": membership.status == "active" and resolved_user.is_active,
        "initials": initials,
        "createdAt": ensure_utc(membership.created_at).isoformat(),
        "updatedAt": ensure_utc(membership.updated_at).isoformat(),
    }


def serialize_invitation(inv: StaffInvitation) -> dict[str, Any]:
    now = datetime.now(UTC)
    if inv.accepted_at is not None:
        status = "accepted"
    elif inv.revoked_at is not None:
        status = "revoked"
    elif ensure_utc(inv.expires_at) <= now:
        status = "expired"
    else:
        status = "pending"

    return {
        "id": inv.id,
        "email": inv.email,
        "fullName": inv.full_name,
        "title": inv.title,
        "specialty": inv.specialty,
        "role": inv.role,
        "status": status,
        "expiresAt": ensure_utc(inv.expires_at).isoformat(),
        "acceptedAt": ensure_utc(inv.accepted_at).isoformat() if inv.accepted_at else None,
        "revokedAt": ensure_utc(inv.revoked_at).isoformat() if inv.revoked_at else None,
        "createdAt": ensure_utc(inv.created_at).isoformat(),
    }


def serialize_audit_event(event: AuditEvent) -> dict[str, Any]:
    return {
        "id": event.id,
        "actor": event.actor_name,
        "actorRole": event.actor_role,
        "action": event.action,
        "category": event.category,
        "target": event.target,
        "summary": event.summary,
        "metadata": event.metadata_json,
        "timestamp": ensure_utc(event.created_at).isoformat(),
    }


def serialize_auth_bundle(
    user: User, membership: TenantMembership, tenant: Tenant, token: str | None = None
) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "user": serialize_user(user),
        "membership": serialize_membership(membership, user),
        "tenant": serialize_tenant(tenant),
        "permissions": get_permissions_for_role(membership.role),
        "allowedTabs": get_allowed_tabs_for_role(membership.role),
    }
    if token is not None:
        payload["token"] = token
    return payload


def record_audit_event(
    *,
    tenant_id: str,
    actor_user_id: str | None,
    actor_name: str,
    actor_role: str,
    action: str,
    category: str,
    target: str,
    summary: str,
    metadata: dict[str, Any] | None = None,
) -> AuditEvent:
    event = AuditEvent(
        tenant_id=tenant_id,
        actor_user_id=actor_user_id,
        actor_name=actor_name,
        actor_role=actor_role,
        action=action,
        category=category,
        target=target,
        summary=summary,
        metadata_json=metadata,
        ip_address=_client_ip(),
        request_id=get_request_id(),
    )
    db.session.add(event)
    return event


def _create_session(user: User, membership: TenantMembership, tenant: Tenant) -> str:
    settings = _get_settings()
    raw_token, token_digest = generate_opaque_token()
    expires_at = datetime.now(UTC) + timedelta(hours=settings.session_ttl_hours)
    session = UserSession(
        token_hash=token_digest,
        user_id=user.id,
        tenant_id=tenant.id,
        membership_id=membership.id,
        expires_at=expires_at,
        ip_address=_client_ip(),
        user_agent=_client_ua(),
    )
    db.session.add(session)
    return raw_token


def register_shop_and_owner(data: dict[str, Any]) -> dict[str, Any]:
    """Create a tailoring tenant, owner user, Owner membership, session, and audit event."""
    existing_user = db.session.query(User).filter_by(email=data["email"]).first()
    if existing_user is not None:
        raise ConflictError("An account with this email address already exists.")

    tenant = Tenant(
        name=data["shop_name"],
        subtitle=data["subtitle"],
        slug=_slugify(data["shop_name"]),
        phone=data["phone"],
        email=data["email"],
        address=data["address"],
        currency=data["currency"],
        time_zone=data["time_zone"],
        default_unit=data["default_unit"],
        language=data["language"],
    )
    db.session.add(tenant)
    db.session.flush()

    set_tenant_rls_context(tenant.id)

    user = User(
        email=data["email"],
        full_name=data["owner_name"],
        password_hash=hash_password(data["password"]),
        is_active=True,
    )
    db.session.add(user)
    db.session.flush()

    membership = TenantMembership(
        tenant_id=tenant.id,
        user_id=user.id,
        role="Owner",
        title="Shop Owner",
        specialty="Atelier Management",
        status="active",
    )
    db.session.add(membership)
    db.session.flush()

    raw_token = _create_session(user, membership, tenant)
    record_audit_event(
        tenant_id=tenant.id,
        actor_user_id=user.id,
        actor_name=user.full_name,
        actor_role=membership.role,
        action="Shop Onboarded",
        category="admin",
        target=tenant.slug,
        summary=f"Created shop '{tenant.name}' and owner account.",
    )
    db.session.commit()
    logger.info("Shop onboarded.", extra={"tenant_id": tenant.id})
    return serialize_auth_bundle(user, membership, tenant, token=raw_token)


def authenticate_user(email: str, password: str) -> dict[str, Any]:
    """Authenticate credentials without disclosing whether an account exists."""
    generic_error = UnauthorizedError("Invalid email or password.")
    user = db.session.query(User).filter_by(email=email).first()

    if user is None or not user.is_active:
        logger.warning("Failed sign-in attempt (unknown or inactive account).")
        raise generic_error

    if not verify_password(user.password_hash, password):
        membership = (
            db.session.query(TenantMembership).filter_by(user_id=user.id, status="active").first()
        )
        if membership is not None:
            set_tenant_rls_context(membership.tenant_id)
            record_audit_event(
                tenant_id=membership.tenant_id,
                actor_user_id=user.id,
                actor_name=user.full_name,
                actor_role=membership.role,
                action="Sign-In Failed",
                category="admin",
                target=user.email,
                summary="Failed sign-in attempt with invalid credentials.",
            )
            db.session.commit()
        logger.warning("Failed sign-in attempt (invalid password).", extra={"user_id": user.id})
        raise generic_error

    membership = (
        db.session.query(TenantMembership)
        .filter_by(user_id=user.id, status="active")
        .order_by(TenantMembership.created_at.asc())
        .first()
    )
    if membership is None:
        raise UnauthorizedError("Your staff access has been deactivated. Contact your shop owner.")

    tenant = db.session.get(Tenant, membership.tenant_id)
    if tenant is None or tenant.status != "active":
        raise UnauthorizedError("This shop workspace is currently inactive.")

    set_tenant_rls_context(tenant.id)
    raw_token = _create_session(user, membership, tenant)
    record_audit_event(
        tenant_id=tenant.id,
        actor_user_id=user.id,
        actor_name=user.full_name,
        actor_role=membership.role,
        action="Sign-In",
        category="admin",
        target=user.email,
        summary=f"{user.full_name} signed in.",
    )
    db.session.commit()
    return serialize_auth_bundle(user, membership, tenant, token=raw_token)


def logout_session(session: UserSession, user: User, membership: TenantMembership) -> None:
    """Revoke the active server-side session."""
    session.revoked_at = datetime.now(UTC)
    record_audit_event(
        tenant_id=membership.tenant_id,
        actor_user_id=user.id,
        actor_name=user.full_name,
        actor_role=membership.role,
        action="Sign-Out",
        category="admin",
        target=user.email,
        summary=f"{user.full_name} signed out.",
    )
    db.session.commit()


def update_own_profile(
    user: User,
    membership: TenantMembership,
    updates: dict[str, str],
) -> dict[str, Any]:
    """Allow the signed-in user to update their display name or password."""
    changed: list[str] = []
    if "full_name" in updates:
        user.full_name = updates["full_name"]
        changed.append("name")

    if "new_password" in updates:
        if not verify_password(user.password_hash, updates["current_password"]):
            raise UnauthorizedError("Current password is incorrect.")
        user.password_hash = hash_password(updates["new_password"])
        changed.append("password")

    record_audit_event(
        tenant_id=membership.tenant_id,
        actor_user_id=user.id,
        actor_name=user.full_name,
        actor_role=membership.role,
        action="Account Updated",
        category="admin",
        target=user.email,
        summary=f"Updated own account fields: {', '.join(changed)}.",
    )
    db.session.commit()
    return serialize_user(user)


def update_tenant_profile(
    tenant: Tenant,
    actor_user: User,
    actor_membership: TenantMembership,
    updates: dict[str, Any],
) -> dict[str, Any]:
    """Update shop profile and preferences (Owner only)."""
    for attr, value in updates.items():
        setattr(tenant, attr, value)

    record_audit_event(
        tenant_id=tenant.id,
        actor_user_id=actor_user.id,
        actor_name=actor_user.full_name,
        actor_role=actor_membership.role,
        action="Shop Profile Updated",
        category="admin",
        target=tenant.slug,
        summary=f"Updated shop settings: {', '.join(sorted(updates.keys()))}.",
    )
    db.session.commit()
    return serialize_tenant(tenant)


def list_staff_members(tenant_id: str) -> list[dict[str, Any]]:
    rows = (
        db.session.query(TenantMembership, User)
        .join(User, User.id == TenantMembership.user_id)
        .filter(TenantMembership.tenant_id == tenant_id)
        .order_by(TenantMembership.created_at.asc())
        .all()
    )
    return [serialize_membership(membership, user) for membership, user in rows]


def update_staff_member(
    *,
    tenant_id: str,
    membership_id: str,
    updates: dict[str, str],
    actor_user: User,
    actor_membership: TenantMembership,
) -> dict[str, Any]:
    """Update a staff member's role, status, title, or specialty within the same tenant."""
    target = (
        db.session.query(TenantMembership).filter_by(id=membership_id, tenant_id=tenant_id).first()
    )
    if target is None:
        raise NotFoundError("Staff member not found.")

    target_user = db.session.get(User, target.user_id)
    if target_user is None:
        raise NotFoundError("Staff member not found.")

    new_role = updates.get("role", target.role)
    new_status = updates.get("status", target.status)

    if target.id == actor_membership.id and new_status == "deactivated":
        raise BadRequestError("You cannot deactivate your own active session account.")

    # Never leave a tenant without at least one active Owner.
    is_losing_owner = (
        target.role == "Owner"
        and target.status == "active"
        and (new_role != "Owner" or new_status != "active")
    )
    if is_losing_owner:
        active_owner_count = (
            db.session.query(func.count(TenantMembership.id))
            .filter_by(tenant_id=tenant_id, role="Owner", status="active")
            .scalar()
        )
        if active_owner_count <= 1:
            raise ConflictError("At least one active Owner must remain in the shop.")

    old_role = target.role
    old_status = target.status

    for attr, value in updates.items():
        setattr(target, attr, value)

    # Revoke active sessions immediately on deactivation.
    if new_status == "deactivated" and old_status != "deactivated":
        now = datetime.now(UTC)
        (
            db.session.query(UserSession)
            .filter(
                UserSession.tenant_id == tenant_id,
                UserSession.membership_id == target.id,
                UserSession.revoked_at.is_(None),
            )
            .update({"revoked_at": now})
        )

    changes: list[str] = []
    if old_role != target.role:
        changes.append(f"role {old_role} -> {target.role}")
    if old_status != target.status:
        changes.append(f"status {old_status} -> {target.status}")
    if "title" in updates:
        changes.append(f"title -> {target.title}")
    if "specialty" in updates:
        changes.append("specialty updated")

    record_audit_event(
        tenant_id=tenant_id,
        actor_user_id=actor_user.id,
        actor_name=actor_user.full_name,
        actor_role=actor_membership.role,
        action="Staff Updated",
        category="admin",
        target=target_user.email,
        summary=f"Updated {target_user.full_name}: {', '.join(changes)}.",
        metadata={"oldRole": old_role, "newRole": target.role, "status": target.status},
    )
    db.session.commit()
    return serialize_membership(target, target_user)


def create_staff_invitation(
    *,
    tenant_id: str,
    data: dict[str, str],
    actor_user: User,
    actor_membership: TenantMembership,
) -> dict[str, Any]:
    """Create a single-use staff invitation and return its metadata + one-time token."""
    existing_user = db.session.query(User).filter_by(email=data["email"]).first()
    if existing_user is not None:
        existing_membership = (
            db.session.query(TenantMembership)
            .filter_by(tenant_id=tenant_id, user_id=existing_user.id)
            .first()
        )
        if existing_membership is not None:
            raise ConflictError("A staff member with this email already belongs to your shop.")

    now = datetime.now(UTC)
    active_invite = (
        db.session.query(StaffInvitation)
        .filter(
            StaffInvitation.tenant_id == tenant_id,
            StaffInvitation.email == data["email"],
            StaffInvitation.accepted_at.is_(None),
            StaffInvitation.revoked_at.is_(None),
            StaffInvitation.expires_at > now,
        )
        .first()
    )
    if active_invite is not None:
        raise ConflictError("A pending invitation already exists for this email address.")

    settings = _get_settings()
    raw_token, token_digest = generate_opaque_token()
    invitation = StaffInvitation(
        tenant_id=tenant_id,
        email=data["email"],
        full_name=data["full_name"],
        title=data["title"],
        specialty=data["specialty"],
        role=data["role"],
        token_hash=token_digest,
        invited_by_user_id=actor_user.id,
        expires_at=now + timedelta(hours=settings.invite_ttl_hours),
    )
    db.session.add(invitation)
    db.session.flush()

    record_audit_event(
        tenant_id=tenant_id,
        actor_user_id=actor_user.id,
        actor_name=actor_user.full_name,
        actor_role=actor_membership.role,
        action="Staff Invited",
        category="admin",
        target=invitation.email,
        summary=f"Invited {invitation.full_name} as {invitation.role}.",
    )
    db.session.commit()

    result = serialize_invitation(invitation)
    # Return the one-time invite token to the authorized owner so they can share it.
    # Only the SHA-256 hash is persisted in the database.
    result["inviteToken"] = raw_token
    return result


def list_staff_invitations(tenant_id: str) -> list[dict[str, Any]]:
    invitations = (
        db.session.query(StaffInvitation)
        .filter_by(tenant_id=tenant_id)
        .order_by(StaffInvitation.created_at.desc())
        .all()
    )
    return [serialize_invitation(inv) for inv in invitations]


def revoke_staff_invitation(
    *,
    tenant_id: str,
    invitation_id: str,
    actor_user: User,
    actor_membership: TenantMembership,
) -> dict[str, Any]:
    invitation = (
        db.session.query(StaffInvitation).filter_by(id=invitation_id, tenant_id=tenant_id).first()
    )
    if invitation is None:
        raise NotFoundError("Invitation not found.")
    if invitation.accepted_at is not None:
        raise ConflictError("Accepted invitations cannot be revoked.")
    if invitation.revoked_at is not None:
        raise ConflictError("Invitation has already been revoked.")

    invitation.revoked_at = datetime.now(UTC)
    record_audit_event(
        tenant_id=tenant_id,
        actor_user_id=actor_user.id,
        actor_name=actor_user.full_name,
        actor_role=actor_membership.role,
        action="Invitation Revoked",
        category="admin",
        target=invitation.email,
        summary=f"Revoked pending invitation for {invitation.full_name}.",
    )
    db.session.commit()
    return serialize_invitation(invitation)


def accept_staff_invitation(data: dict[str, str]) -> dict[str, Any]:
    """Validate and accept a single-use staff invitation, creating a session."""
    token_digest = hash_token(data["token"])
    invitation = db.session.query(StaffInvitation).filter_by(token_hash=token_digest).first()
    if invitation is None:
        raise BadRequestError("Invitation link is invalid.")
    if invitation.accepted_at is not None:
        raise ConflictError("This invitation has already been used.")
    if invitation.revoked_at is not None:
        raise BadRequestError("This invitation has been revoked.")

    now = datetime.now(UTC)
    if ensure_utc(invitation.expires_at) <= now:
        raise BadRequestError("This invitation has expired. Ask your shop owner for a new invite.")

    tenant = db.session.get(Tenant, invitation.tenant_id)
    if tenant is None or tenant.status != "active":
        raise BadRequestError("This shop workspace is no longer active.")

    existing_user = db.session.query(User).filter_by(email=invitation.email).first()
    if existing_user is not None:
        raise ConflictError("An account with this email already exists.")

    set_tenant_rls_context(tenant.id)
    full_name = data["full_name"] or invitation.full_name
    user = User(
        email=invitation.email,
        full_name=full_name,
        password_hash=hash_password(data["password"]),
        is_active=True,
    )
    db.session.add(user)
    db.session.flush()

    membership = TenantMembership(
        tenant_id=tenant.id,
        user_id=user.id,
        role=invitation.role,
        title=invitation.title,
        specialty=invitation.specialty,
        status="active",
    )
    db.session.add(membership)
    db.session.flush()

    invitation.accepted_at = now
    raw_token = _create_session(user, membership, tenant)
    record_audit_event(
        tenant_id=tenant.id,
        actor_user_id=user.id,
        actor_name=user.full_name,
        actor_role=membership.role,
        action="Invitation Accepted",
        category="admin",
        target=user.email,
        summary=f"{user.full_name} activated their account as {membership.role}.",
    )
    db.session.commit()
    return serialize_auth_bundle(user, membership, tenant, token=raw_token)


def request_password_recovery(email: str) -> str | None:
    """Create a password reset token when the user exists.

    Never expose whether the account exists to the caller.
    Returns the raw token solely for internal/non-production testing hooks.
    """
    user = db.session.query(User).filter_by(email=email, is_active=True).first()
    if user is None:
        return None

    settings = _get_settings()
    raw_token, token_digest = generate_opaque_token()
    reset_token = PasswordResetToken(
        user_id=user.id,
        token_hash=token_digest,
        expires_at=datetime.now(UTC) + timedelta(minutes=settings.reset_ttl_minutes),
    )
    db.session.add(reset_token)

    membership = (
        db.session.query(TenantMembership).filter_by(user_id=user.id, status="active").first()
    )
    if membership is not None:
        set_tenant_rls_context(membership.tenant_id)
        record_audit_event(
            tenant_id=membership.tenant_id,
            actor_user_id=user.id,
            actor_name=user.full_name,
            actor_role=membership.role,
            action="Password Reset Requested",
            category="admin",
            target=user.email,
            summary="A password recovery token was generated.",
        )

    db.session.commit()
    logger.info("Password reset token generated.", extra={"user_id": user.id})
    return raw_token


def reset_password_with_token(token: str, new_password: str) -> None:
    """Reset password using a valid single-use recovery token and revoke active sessions."""
    token_digest = hash_token(token)
    reset_record = db.session.query(PasswordResetToken).filter_by(token_hash=token_digest).first()
    if reset_record is None or reset_record.used_at is not None:
        raise BadRequestError("Password reset token is invalid or has already been used.")

    now = datetime.now(UTC)
    if ensure_utc(reset_record.expires_at) <= now:
        raise BadRequestError("Password reset token has expired.")

    user = db.session.get(User, reset_record.user_id)
    if user is None or not user.is_active:
        raise BadRequestError("Account is unavailable for password reset.")

    user.password_hash = hash_password(new_password)
    reset_record.used_at = now

    # Revoke all existing sessions for security.
    (
        db.session.query(UserSession)
        .filter(UserSession.user_id == user.id, UserSession.revoked_at.is_(None))
        .update({"revoked_at": now})
    )

    membership = (
        db.session.query(TenantMembership).filter_by(user_id=user.id, status="active").first()
    )
    if membership is not None:
        set_tenant_rls_context(membership.tenant_id)
        record_audit_event(
            tenant_id=membership.tenant_id,
            actor_user_id=user.id,
            actor_name=user.full_name,
            actor_role=membership.role,
            action="Password Reset Completed",
            category="admin",
            target=user.email,
            summary="Password was reset and active sessions were revoked.",
        )

    db.session.commit()


def list_audit_events(
    tenant_id: str,
    *,
    search: str = "",
    limit: int = 50,
    offset: int = 0,
) -> dict[str, Any]:
    """List tenant-scoped audit events newest first."""
    safe_limit = max(1, min(limit, 200))
    safe_offset = max(0, offset)

    query = db.session.query(AuditEvent).filter(AuditEvent.tenant_id == tenant_id)
    trimmed = search.strip()
    if trimmed:
        pattern = f"%{trimmed}%"
        query = query.filter(
            or_(
                AuditEvent.action.ilike(pattern),
                AuditEvent.actor_name.ilike(pattern),
                AuditEvent.target.ilike(pattern),
                AuditEvent.summary.ilike(pattern),
            )
        )

    total = query.count()
    events = (
        query.order_by(AuditEvent.created_at.desc()).offset(safe_offset).limit(safe_limit).all()
    )
    return {
        "events": [serialize_audit_event(ev) for ev in events],
        "total": total,
        "limit": safe_limit,
        "offset": safe_offset,
    }
