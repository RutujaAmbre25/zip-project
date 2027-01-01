"""Password hashing, opaque session tokens, rate limiting, and auth/RBAC decorators (MongoDB)."""

from __future__ import annotations

import hashlib
import secrets
import threading
import time
from collections import deque
from collections.abc import Callable
from datetime import UTC, datetime
from functools import wraps
from typing import Any, TypeVar

from flask import current_app, g, request
from werkzeug.security import check_password_hash, generate_password_hash

from src.common.errors import AppError, ForbiddenError, UnauthorizedError
from src.config import Settings
from src.database.mongo import (
    COL_TENANT_MEMBERSHIPS,
    COL_TENANTS,
    COL_USER_SESSIONS,
    COL_USERS,
    ensure_utc,
    get_collection,
)
from src.modules.auth.models import Tenant, TenantMembership, User, UserSession
from src.modules.auth.permissions import role_has_permission

F = TypeVar("F", bound=Callable[..., Any])


def hash_password(password: str) -> str:
    """Hash a plaintext password using Werkzeug's modern salted scrypt hash."""
    return generate_password_hash(password, method="scrypt")


def verify_password(password_hash: str, password: str) -> bool:
    """Verify a plaintext password against a stored hash in constant time."""
    return check_password_hash(password_hash, password)


def generate_opaque_token() -> tuple[str, str]:
    """Generate a URL-safe opaque token and its SHA-256 hex digest."""
    raw_token = secrets.token_urlsafe(32)
    return raw_token, hash_token(raw_token)


def hash_token(raw_token: str) -> str:
    """Return the SHA-256 hex digest of an opaque token."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


class _RateLimiter:
    """Thread-safe in-memory sliding-window rate limiter for auth endpoints."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._buckets: dict[str, deque[float]] = {}

    def check(self, key: str, *, max_attempts: int, window_seconds: int) -> None:
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            bucket = self._buckets.setdefault(key, deque())
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= max_attempts:
                raise AppError(
                    "Too many requests. Please wait a moment and try again.",
                    code="TOO_MANY_REQUESTS",
                    status_code=429,
                )
            bucket.append(now)

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()


rate_limiter = _RateLimiter()


def enforce_rate_limit(scope: str, identifier: str = "") -> None:
    """Enforce configured auth rate limit per client IP + optional identifier."""
    settings: Settings = current_app.config["SETTINGS"]
    client_ip = (request.remote_addr or "unknown").strip()
    key = f"{scope}:{client_ip}:{identifier.lower().strip()}"
    rate_limiter.check(
        key,
        max_attempts=settings.auth_rate_limit_max,
        window_seconds=settings.auth_rate_limit_window_seconds,
    )


def extract_session_token() -> str | None:
    """Extract session token from Authorization Bearer header or HttpOnly cookie."""
    auth_header = request.headers.get("Authorization", "").strip()
    if auth_header.lower().startswith("bearer "):
        token = auth_header[7:].strip()
        if token:
            return token
    settings: Settings = current_app.config["SETTINGS"]
    cookie_token = request.cookies.get(settings.session_cookie_name, "").strip()
    return cookie_token or None


def resolve_authenticated_session() -> tuple[UserSession, User, TenantMembership, Tenant]:
    """Validate the incoming session token against MongoDB and return trusted auth context."""
    raw_token = extract_session_token()
    if not raw_token:
        raise UnauthorizedError("Authentication required.")

    token_digest = hash_token(raw_token)
    sessions_col = get_collection(COL_USER_SESSIONS)
    session_doc = sessions_col.find_one({"token_hash": token_digest})
    if session_doc is None or session_doc.get("revoked_at") is not None:
        raise UnauthorizedError("Session is invalid or has expired.")

    session = UserSession.from_doc(session_doc)
    now = datetime.now(UTC)
    if ensure_utc(session.expires_at) <= now:
        sessions_col.update_one({"_id": session.id}, {"$set": {"revoked_at": now}})
        raise UnauthorizedError("Session has expired. Please sign in again.")

    user_doc = get_collection(COL_USERS).find_one({"_id": session.user_id})
    membership_doc = get_collection(COL_TENANT_MEMBERSHIPS).find_one(
        {"_id": session.membership_id, "tenant_id": session.tenant_id}
    )
    tenant_doc = get_collection(COL_TENANTS).find_one({"_id": session.tenant_id})

    user = User.from_doc(user_doc) if user_doc else None
    membership = TenantMembership.from_doc(membership_doc) if membership_doc else None
    tenant = Tenant.from_doc(tenant_doc) if tenant_doc else None

    if (
        user is None
        or not user.is_active
        or membership is None
        or membership.status != "active"
        or membership.tenant_id != session.tenant_id
        or membership.user_id != user.id
        or tenant is None
        or tenant.status != "active"
    ):
        sessions_col.update_one({"_id": session.id}, {"$set": {"revoked_at": now}})
        raise UnauthorizedError("Account or shop membership is inactive.")

    session.last_seen_at = now
    sessions_col.update_one({"_id": session.id}, {"$set": {"last_seen_at": now}})
    return session, user, membership, tenant


def require_auth[Fn: Callable[..., Any]](fn: Fn) -> Fn:
    """Require a valid active session and populate Flask `g` with trusted context."""

    @wraps(fn)
    def wrapper(*args: Any, **kwargs: Any) -> Any:
        session, user, membership, tenant = resolve_authenticated_session()
        g.auth_session = session
        g.current_user = user
        g.current_membership = membership
        g.current_tenant = tenant
        g.tenant_id = tenant.id
        return fn(*args, **kwargs)

    return wrapper  # type: ignore[return-value]


def require_permission(permission: str) -> Callable[[Callable[..., Any]], Callable[..., Any]]:
    """Require an authenticated session whose role grants the named permission."""

    def decorator[Fn: Callable[..., Any]](fn: Fn) -> Fn:
        @wraps(fn)
        @require_auth
        def wrapper(*args: Any, **kwargs: Any) -> Any:
            membership: TenantMembership = g.current_membership
            if not role_has_permission(membership.role, permission):
                raise ForbiddenError("You do not have permission to perform this action.")
            return fn(*args, **kwargs)

        return wrapper  # type: ignore[return-value]

    return decorator


__all__ = [
    "ensure_utc",
    "enforce_rate_limit",
    "extract_session_token",
    "generate_opaque_token",
    "hash_password",
    "hash_token",
    "rate_limiter",
    "require_auth",
    "require_permission",
    "resolve_authenticated_session",
    "verify_password",
]
