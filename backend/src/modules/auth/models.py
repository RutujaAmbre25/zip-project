"""MongoDB document models (dataclasses) for Module 1: Auth, Tenant, Staff, and Audit."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from typing import Any

from src.database.mongo import ensure_utc, new_id, utcnow


@dataclass(slots=True)
class Tenant:
    """Tailoring business / boutique tenant boundary."""

    name: str
    slug: str
    phone: str
    id: str = field(default_factory=new_id)
    subtitle: str = "Bespoke Atelier"
    email: str = ""
    address: str = ""
    currency: str = "INR"
    time_zone: str = "Asia/Kolkata"
    default_unit: str = "in"
    language: str = "en"
    reminder_lead_days: int = 2
    allow_overpayment: bool = False
    status: str = "active"
    created_at: datetime = field(default_factory=utcnow)
    updated_at: datetime = field(default_factory=utcnow)

    @classmethod
    def from_doc(cls, doc: dict[str, Any]) -> Tenant:
        return cls(
            id=str(doc["_id"]),
            name=str(doc["name"]),
            subtitle=str(doc.get("subtitle", "Bespoke Atelier")),
            slug=str(doc["slug"]),
            phone=str(doc["phone"]),
            email=str(doc.get("email", "")),
            address=str(doc.get("address", "")),
            currency=str(doc.get("currency", "INR")),
            time_zone=str(doc.get("time_zone", "Asia/Kolkata")),
            default_unit=str(doc.get("default_unit", "in")),
            language=str(doc.get("language", "en")),
            reminder_lead_days=int(doc.get("reminder_lead_days", 2)),
            allow_overpayment=bool(doc.get("allow_overpayment", False)),
            status=str(doc.get("status", "active")),
            created_at=ensure_utc(doc["created_at"]),
            updated_at=ensure_utc(doc["updated_at"]),
        )

    def to_doc(self) -> dict[str, Any]:
        return {
            "_id": self.id,
            "name": self.name,
            "subtitle": self.subtitle,
            "slug": self.slug,
            "phone": self.phone,
            "email": self.email,
            "address": self.address,
            "currency": self.currency,
            "time_zone": self.time_zone,
            "default_unit": self.default_unit,
            "language": self.language,
            "reminder_lead_days": int(self.reminder_lead_days),
            "allow_overpayment": bool(self.allow_overpayment),
            "status": self.status,
            "created_at": ensure_utc(self.created_at),
            "updated_at": ensure_utc(self.updated_at),
        }


@dataclass(slots=True)
class User:
    """Authenticated user account."""

    email: str
    full_name: str
    password_hash: str
    id: str = field(default_factory=new_id)
    is_active: bool = True
    created_at: datetime = field(default_factory=utcnow)
    updated_at: datetime = field(default_factory=utcnow)

    @classmethod
    def from_doc(cls, doc: dict[str, Any]) -> User:
        return cls(
            id=str(doc["_id"]),
            email=str(doc["email"]),
            full_name=str(doc["full_name"]),
            password_hash=str(doc["password_hash"]),
            is_active=bool(doc.get("is_active", True)),
            created_at=ensure_utc(doc["created_at"]),
            updated_at=ensure_utc(doc["updated_at"]),
        )

    def to_doc(self) -> dict[str, Any]:
        return {
            "_id": self.id,
            "email": self.email,
            "full_name": self.full_name,
            "password_hash": self.password_hash,
            "is_active": bool(self.is_active),
            "created_at": ensure_utc(self.created_at),
            "updated_at": ensure_utc(self.updated_at),
        }


@dataclass(slots=True)
class TenantMembership:
    """Associates a user with a tailoring tenant and assigns their role."""

    tenant_id: str
    user_id: str
    role: str
    id: str = field(default_factory=new_id)
    title: str = "Staff Member"
    specialty: str = ""
    status: str = "active"
    created_at: datetime = field(default_factory=utcnow)
    updated_at: datetime = field(default_factory=utcnow)

    @classmethod
    def from_doc(cls, doc: dict[str, Any]) -> TenantMembership:
        return cls(
            id=str(doc["_id"]),
            tenant_id=str(doc["tenant_id"]),
            user_id=str(doc["user_id"]),
            role=str(doc["role"]),
            title=str(doc.get("title", "Staff Member")),
            specialty=str(doc.get("specialty", "")),
            status=str(doc.get("status", "active")),
            created_at=ensure_utc(doc["created_at"]),
            updated_at=ensure_utc(doc["updated_at"]),
        )

    def to_doc(self) -> dict[str, Any]:
        return {
            "_id": self.id,
            "tenant_id": self.tenant_id,
            "user_id": self.user_id,
            "role": self.role,
            "title": self.title,
            "specialty": self.specialty,
            "status": self.status,
            "created_at": ensure_utc(self.created_at),
            "updated_at": ensure_utc(self.updated_at),
        }


@dataclass(slots=True)
class UserSession:
    """Server-side session record storing only the SHA-256 hash of the session token."""

    token_hash: str
    user_id: str
    tenant_id: str
    membership_id: str
    expires_at: datetime
    id: str = field(default_factory=new_id)
    revoked_at: datetime | None = None
    ip_address: str | None = None
    user_agent: str | None = None
    created_at: datetime = field(default_factory=utcnow)
    last_seen_at: datetime = field(default_factory=utcnow)

    @classmethod
    def from_doc(cls, doc: dict[str, Any]) -> UserSession:
        revoked = doc.get("revoked_at")
        return cls(
            id=str(doc["_id"]),
            token_hash=str(doc["token_hash"]),
            user_id=str(doc["user_id"]),
            tenant_id=str(doc["tenant_id"]),
            membership_id=str(doc["membership_id"]),
            expires_at=ensure_utc(doc["expires_at"]),
            revoked_at=ensure_utc(revoked) if revoked is not None else None,
            ip_address=doc.get("ip_address"),
            user_agent=doc.get("user_agent"),
            created_at=ensure_utc(doc["created_at"]),
            last_seen_at=ensure_utc(doc["last_seen_at"]),
        )

    def to_doc(self) -> dict[str, Any]:
        return {
            "_id": self.id,
            "token_hash": self.token_hash,
            "user_id": self.user_id,
            "tenant_id": self.tenant_id,
            "membership_id": self.membership_id,
            "expires_at": ensure_utc(self.expires_at),
            "revoked_at": ensure_utc(self.revoked_at) if self.revoked_at is not None else None,
            "ip_address": self.ip_address,
            "user_agent": self.user_agent,
            "created_at": ensure_utc(self.created_at),
            "last_seen_at": ensure_utc(self.last_seen_at),
        }


@dataclass(slots=True)
class StaffInvitation:
    """Single-use staff invitation storing only the SHA-256 hash of the invitation token."""

    tenant_id: str
    email: str
    full_name: str
    role: str
    token_hash: str
    expires_at: datetime
    id: str = field(default_factory=new_id)
    title: str = "Staff Member"
    specialty: str = ""
    invited_by_user_id: str | None = None
    accepted_at: datetime | None = None
    revoked_at: datetime | None = None
    created_at: datetime = field(default_factory=utcnow)

    @classmethod
    def from_doc(cls, doc: dict[str, Any]) -> StaffInvitation:
        accepted = doc.get("accepted_at")
        revoked = doc.get("revoked_at")
        return cls(
            id=str(doc["_id"]),
            tenant_id=str(doc["tenant_id"]),
            email=str(doc["email"]),
            full_name=str(doc["full_name"]),
            title=str(doc.get("title", "Staff Member")),
            specialty=str(doc.get("specialty", "")),
            role=str(doc["role"]),
            token_hash=str(doc["token_hash"]),
            invited_by_user_id=doc.get("invited_by_user_id"),
            expires_at=ensure_utc(doc["expires_at"]),
            accepted_at=ensure_utc(accepted) if accepted is not None else None,
            revoked_at=ensure_utc(revoked) if revoked is not None else None,
            created_at=ensure_utc(doc["created_at"]),
        )

    def to_doc(self) -> dict[str, Any]:
        return {
            "_id": self.id,
            "tenant_id": self.tenant_id,
            "email": self.email,
            "full_name": self.full_name,
            "title": self.title,
            "specialty": self.specialty,
            "role": self.role,
            "token_hash": self.token_hash,
            "invited_by_user_id": self.invited_by_user_id,
            "expires_at": ensure_utc(self.expires_at),
            "accepted_at": ensure_utc(self.accepted_at) if self.accepted_at is not None else None,
            "revoked_at": ensure_utc(self.revoked_at) if self.revoked_at is not None else None,
            "created_at": ensure_utc(self.created_at),
        }


@dataclass(slots=True)
class PasswordResetToken:
    """Single-use password recovery token storing only its SHA-256 hash."""

    user_id: str
    token_hash: str
    expires_at: datetime
    id: str = field(default_factory=new_id)
    used_at: datetime | None = None
    created_at: datetime = field(default_factory=utcnow)

    @classmethod
    def from_doc(cls, doc: dict[str, Any]) -> PasswordResetToken:
        used = doc.get("used_at")
        return cls(
            id=str(doc["_id"]),
            user_id=str(doc["user_id"]),
            token_hash=str(doc["token_hash"]),
            expires_at=ensure_utc(doc["expires_at"]),
            used_at=ensure_utc(used) if used is not None else None,
            created_at=ensure_utc(doc["created_at"]),
        )

    def to_doc(self) -> dict[str, Any]:
        return {
            "_id": self.id,
            "user_id": self.user_id,
            "token_hash": self.token_hash,
            "expires_at": ensure_utc(self.expires_at),
            "used_at": ensure_utc(self.used_at) if self.used_at is not None else None,
            "created_at": ensure_utc(self.created_at),
        }


@dataclass(slots=True)
class AuditEvent:
    """Tenant-scoped immutable audit trail for security and operational events."""

    tenant_id: str
    actor_name: str
    actor_role: str
    action: str
    target: str
    summary: str
    id: str = field(default_factory=new_id)
    actor_user_id: str | None = None
    category: str = "admin"
    metadata_json: dict[str, Any] | None = None
    ip_address: str | None = None
    request_id: str | None = None
    created_at: datetime = field(default_factory=utcnow)

    @classmethod
    def from_doc(cls, doc: dict[str, Any]) -> AuditEvent:
        meta = doc.get("metadata")
        return cls(
            id=str(doc["_id"]),
            tenant_id=str(doc["tenant_id"]),
            actor_user_id=doc.get("actor_user_id"),
            actor_name=str(doc["actor_name"]),
            actor_role=str(doc["actor_role"]),
            action=str(doc["action"]),
            category=str(doc.get("category", "admin")),
            target=str(doc["target"]),
            summary=str(doc["summary"]),
            metadata_json=meta if isinstance(meta, dict) else None,
            ip_address=doc.get("ip_address"),
            request_id=doc.get("request_id"),
            created_at=ensure_utc(doc["created_at"]),
        )

    def to_doc(self) -> dict[str, Any]:
        return {
            "_id": self.id,
            "tenant_id": self.tenant_id,
            "actor_user_id": self.actor_user_id,
            "actor_name": self.actor_name,
            "actor_role": self.actor_role,
            "action": self.action,
            "category": self.category,
            "target": self.target,
            "summary": self.summary,
            "metadata": self.metadata_json,
            "ip_address": self.ip_address,
            "request_id": self.request_id,
            "created_at": ensure_utc(self.created_at),
        }
