"""Module 1: Multi-tenant authentication, onboarding, staff RBAC, and audit logging."""

from src.modules.auth.routes import auth_bp

__all__ = ["auth_bp"]
