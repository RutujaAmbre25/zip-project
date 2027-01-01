"""Role-based access control (RBAC) matrix matching PRD Section 15 and UI gates."""

from __future__ import annotations

VALID_ROLES: tuple[str, ...] = ("Owner", "Manager", "Designer", "Worker", "Cashier")

ROLE_PERMISSIONS: dict[str, frozenset[str]] = {
    "Owner": frozenset(
        {
            "manage_shop",
            "manage_staff",
            "view_staff",
            "view_audit",
            "view_customers",
            "manage_customers",
            "view_orders",
            "edit_orders",
            "assign_tasks",
            "manage_inventory",
            "record_payment",
            "void_payment",
            "manage_deliveries",
            "view_reports",
        }
    ),
    "Manager": frozenset(
        {
            "view_staff",
            "view_audit",
            "view_customers",
            "manage_customers",
            "view_orders",
            "edit_orders",
            "assign_tasks",
            "manage_inventory",
            "record_payment",
            "void_payment",
            "manage_deliveries",
            "view_reports",
        }
    ),
    "Designer": frozenset(
        {
            "view_customers",
            "manage_customers",
            "view_orders",
            "edit_orders",
        }
    ),
    "Worker": frozenset(),
    "Cashier": frozenset(
        {
            "view_orders",
            "record_payment",
            "manage_deliveries",
            "view_reports",
        }
    ),
}

ROLE_ALLOWED_TABS: dict[str, tuple[str, ...]] = {
    "Owner": (
        "dashboard",
        "customers",
        "orders",
        "workboard",
        "inventory",
        "payments",
        "deliveries",
        "reports",
        "settings",
    ),
    "Manager": (
        "dashboard",
        "customers",
        "orders",
        "workboard",
        "inventory",
        "payments",
        "deliveries",
        "reports",
        "settings",
    ),
    "Designer": ("dashboard", "customers", "orders", "workboard", "inventory", "settings"),
    "Worker": ("workboard", "settings"),
    "Cashier": ("dashboard", "orders", "payments", "deliveries", "reports", "settings"),
}


def get_permissions_for_role(role: str) -> list[str]:
    """Return sorted list of permissions granted to a role."""
    return sorted(ROLE_PERMISSIONS.get(role, frozenset()))


def role_has_permission(role: str, permission: str) -> bool:
    """Return True when the given role includes the named permission."""
    return permission in ROLE_PERMISSIONS.get(role, frozenset())


def get_allowed_tabs_for_role(role: str) -> list[str]:
    """Return workspace tabs accessible to the given role."""
    return list(ROLE_ALLOWED_TABS.get(role, ("settings",)))
