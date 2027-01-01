"""Business logic for Module 2: Customer profiles and immutable versioned measurements (MongoDB)."""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

from src.common.errors import ConflictError, NotFoundError
from src.database.mongo import (
    COL_CUSTOMERS,
    COL_MEASUREMENT_VERSIONS,
    ensure_utc,
    get_collection,
    today_iso,
    utcnow,
)
from src.modules.auth.models import TenantMembership, User
from src.modules.auth.service import record_audit_event
from src.modules.customers import repository
from src.modules.customers.models import Customer, MeasurementVersion


def _dec_to_float(val: Decimal | None) -> float | None:
    return float(val) if val is not None else None


def _ensure_utc_iso(dt: datetime) -> str:
    return ensure_utc(dt).isoformat()


def serialize_measurement(m: MeasurementVersion) -> dict[str, Any]:
    return {
        "id": m.id,
        "customerId": m.customer_id,
        "versionNumber": m.version_number,
        "versionLabel": m.version_label,
        "date": m.recorded_date,
        "sessionLabel": m.session_label,
        "garmentCategory": m.garment_category,
        "unit": m.unit,
        "chestBust": float(m.chest_bust),
        "waist": float(m.waist),
        "length": float(m.length),
        "shoulder": _dec_to_float(m.shoulder),
        "sleeve": _dec_to_float(m.sleeve),
        "hip": _dec_to_float(m.hip),
        "fitNotes": m.fit_notes,
        "recordedBy": m.recorded_by_name,
        "createdAt": _ensure_utc_iso(m.created_at),
    }


def serialize_customer(
    customer: Customer,
    *,
    measurements: list[MeasurementVersion] | None = None,
    include_measurements: bool = False,
) -> dict[str, Any]:
    resolved_measurements = measurements if measurements is not None else []
    initials = "".join(part[0].upper() for part in customer.name.split()[:2]) or "CL"
    payload: dict[str, Any] = {
        "id": customer.id,
        "customerCode": customer.customer_code,
        "name": customer.name,
        "phone": customer.phone,
        "email": customer.email,
        "address": customer.address,
        "tier": customer.tier,
        "notes": customer.notes,
        "archived": customer.is_archived,
        "lastVisit": customer.last_visit_date,
        "initials": initials,
        "measurementCount": len(resolved_measurements),
        "createdAt": _ensure_utc_iso(customer.created_at),
        "updatedAt": _ensure_utc_iso(customer.updated_at),
    }
    if include_measurements:
        payload["measurements"] = [
            serialize_measurement(m)
            for m in sorted(
                resolved_measurements, key=lambda item: item.version_number, reverse=True
            )
        ]
    return payload


def list_customers_for_tenant(tenant_id: str, params: dict[str, Any]) -> dict[str, Any]:
    items, total = repository.list_customers(
        tenant_id,
        status=params["status"],
        tier=params["tier"],
        search=params["search"],
        limit=params["limit"],
        offset=params["offset"],
    )
    measurements_map = repository.get_measurements_map_for_customers(
        tenant_id, [c.id for c in items]
    )
    return {
        "customers": [
            serialize_customer(
                c,
                measurements=measurements_map.get(c.id, []),
                include_measurements=True,
            )
            for c in items
        ],
        "total": total,
        "limit": params["limit"],
        "offset": params["offset"],
    }


def get_customer_detail(tenant_id: str, customer_id: str) -> dict[str, Any]:
    customer = repository.get_customer_by_id(tenant_id, customer_id)
    if customer is None:
        raise NotFoundError("Customer not found.")
    versions = repository.list_measurements_for_customer(tenant_id, customer_id)
    return serialize_customer(customer, measurements=versions, include_measurements=True)


def create_customer(
    *,
    tenant_id: str,
    data: dict[str, Any],
    actor_user: User,
    actor_membership: TenantMembership,
) -> dict[str, Any]:
    if not data["force_duplicate"]:
        duplicates = repository.find_duplicate_candidates(
            tenant_id,
            phone_normalized=data["phone_normalized"],
            email=data["email"],
            name=data["name"],
        )
        if duplicates:
            matches = [
                {
                    "id": d.id,
                    "customerCode": d.customer_code,
                    "name": d.name,
                    "phone": d.phone,
                    "email": d.email,
                    "archived": d.is_archived,
                }
                for d in duplicates
            ]
            names = ", ".join(f"{m['name']} ({m['customerCode']})" for m in matches)
            raise ConflictError(
                f"Possible duplicate customer found: {names}. Review before creating.",
                details={"code": "DUPLICATE_CUSTOMER_WARNING", "duplicates": matches},
            )

    code = repository.next_customer_code(tenant_id)
    now = utcnow()
    customer = Customer(
        tenant_id=tenant_id,
        customer_code=code,
        name=data["name"],
        phone=data["phone"],
        phone_normalized=data["phone_normalized"],
        email=data["email"],
        address=data["address"],
        tier=data["tier"],
        notes=data["notes"],
        last_visit_date=today_iso(),
        created_by_user_id=actor_user.id,
        created_at=now,
        updated_at=now,
    )
    get_collection(COL_CUSTOMERS).insert_one(customer.to_doc())

    record_audit_event(
        tenant_id=tenant_id,
        actor_user_id=actor_user.id,
        actor_name=actor_user.full_name,
        actor_role=actor_membership.role,
        action="Customer Created",
        category="customer",
        target=customer.customer_code,
        summary=f"Created customer profile '{customer.name}' ({customer.tier}).",
    )
    return serialize_customer(customer, measurements=[], include_measurements=True)


def update_customer(
    *,
    tenant_id: str,
    customer_id: str,
    updates: dict[str, Any],
    actor_user: User,
    actor_membership: TenantMembership,
) -> dict[str, Any]:
    customer = repository.get_customer_by_id(tenant_id, customer_id)
    if customer is None:
        raise NotFoundError("Customer not found.")

    now = datetime.now(UTC)
    today = today_iso()
    set_fields: dict[str, Any] = dict(updates)
    set_fields["last_visit_date"] = today
    set_fields["updated_at"] = now

    for attr, value in updates.items():
        setattr(customer, attr, value)
    customer.last_visit_date = today
    customer.updated_at = now

    get_collection(COL_CUSTOMERS).update_one(
        {"_id": customer.id, "tenant_id": tenant_id},
        {"$set": set_fields},
    )

    # Do not log raw personal contact details beyond safe field names.
    changed_fields = sorted(k for k in updates if k != "phone_normalized")
    record_audit_event(
        tenant_id=tenant_id,
        actor_user_id=actor_user.id,
        actor_name=actor_user.full_name,
        actor_role=actor_membership.role,
        action="Customer Updated",
        category="customer",
        target=customer.customer_code,
        summary=f"Updated customer fields: {', '.join(changed_fields)}.",
    )
    versions = repository.list_measurements_for_customer(tenant_id, customer.id)
    return serialize_customer(customer, measurements=versions, include_measurements=True)


def set_customer_archived(
    *,
    tenant_id: str,
    customer_id: str,
    archived: bool,
    actor_user: User,
    actor_membership: TenantMembership,
) -> dict[str, Any]:
    customer = repository.get_customer_by_id(tenant_id, customer_id)
    if customer is None:
        raise NotFoundError("Customer not found.")

    now = utcnow()
    customer.is_archived = archived
    customer.updated_at = now
    get_collection(COL_CUSTOMERS).update_one(
        {"_id": customer.id, "tenant_id": tenant_id},
        {"$set": {"is_archived": archived, "updated_at": now}},
    )

    action = "Customer Archived" if archived else "Customer Restored"
    record_audit_event(
        tenant_id=tenant_id,
        actor_user_id=actor_user.id,
        actor_name=actor_user.full_name,
        actor_role=actor_membership.role,
        action=action,
        category="customer",
        target=customer.customer_code,
        summary=f"{action}: '{customer.name}'.",
    )
    versions = repository.list_measurements_for_customer(tenant_id, customer.id)
    return serialize_customer(customer, measurements=versions, include_measurements=True)


def list_measurements(tenant_id: str, customer_id: str) -> list[dict[str, Any]]:
    customer = repository.get_customer_by_id(tenant_id, customer_id)
    if customer is None:
        raise NotFoundError("Customer not found.")
    versions = repository.list_measurements_for_customer(tenant_id, customer_id)
    return [serialize_measurement(m) for m in versions]


def get_measurement(tenant_id: str, customer_id: str, measurement_id: str) -> dict[str, Any]:
    measurement = repository.get_measurement_by_id(tenant_id, customer_id, measurement_id)
    if measurement is None:
        raise NotFoundError("Measurement version not found.")
    return serialize_measurement(measurement)


def record_measurement_version(
    *,
    tenant_id: str,
    customer_id: str,
    data: dict[str, Any],
    actor_user: User,
    actor_membership: TenantMembership,
) -> dict[str, Any]:
    """Append an immutable dated measurement version — never overwrites prior versions."""
    customer = repository.get_customer_by_id(tenant_id, customer_id)
    if customer is None:
        raise NotFoundError("Customer not found.")

    next_num = repository.next_measurement_version_number(tenant_id, customer_id)
    label = f"v{next_num}"
    today = today_iso()
    now = utcnow()

    version = MeasurementVersion(
        tenant_id=tenant_id,
        customer_id=customer.id,
        version_number=next_num,
        version_label=label,
        recorded_date=today,
        session_label=data["session_label"],
        garment_category=data["garment_category"],
        unit=data["unit"],
        chest_bust=data["chest_bust"],
        waist=data["waist"],
        length=data["length"],
        shoulder=data["shoulder"],
        sleeve=data["sleeve"],
        hip=data["hip"],
        fit_notes=data["fit_notes"],
        recorded_by_user_id=actor_user.id,
        recorded_by_name=actor_user.full_name,
        created_at=now,
    )
    get_collection(COL_MEASUREMENT_VERSIONS).insert_one(version.to_doc())
    get_collection(COL_CUSTOMERS).update_one(
        {"_id": customer.id, "tenant_id": tenant_id},
        {"$set": {"last_visit_date": today, "updated_at": now}},
    )

    # PRD Section 18.1: Do not duplicate sensitive measurement values in general logs/audit.
    record_audit_event(
        tenant_id=tenant_id,
        actor_user_id=actor_user.id,
        actor_name=actor_user.full_name,
        actor_role=actor_membership.role,
        action="Measurement Recorded",
        category="measurement",
        target=f"{customer.customer_code} {label}",
        summary=f"Recorded measurement {label} ({data['garment_category']}, unit: {data['unit']}).",
    )
    return serialize_measurement(version)
