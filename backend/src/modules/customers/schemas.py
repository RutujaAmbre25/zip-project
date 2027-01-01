"""Input validation helpers for Module 2 customers and versioned measurements."""

from __future__ import annotations

import re
from decimal import Decimal, InvalidOperation
from typing import Any

from src.common.errors import BadRequestError

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
VALID_TIERS = frozenset({"Standard", "VIP"})
VALID_UNITS = frozenset({"in", "cm"})
VALID_STATUS_FILTERS = frozenset({"active", "archived", "all"})

# Plausible physical bounds per unit (FR-MEAS-01 / Edge Case bounds validation).
_MEASUREMENT_BOUNDS: dict[str, dict[str, tuple[Decimal, Decimal]]] = {
    "in": {
        "chestBust": (Decimal("10"), Decimal("100")),
        "waist": (Decimal("10"), Decimal("90")),
        "length": (Decimal("5"), Decimal("90")),
        "shoulder": (Decimal("5"), Decimal("40")),
        "sleeve": (Decimal("3"), Decimal("50")),
        "hip": (Decimal("12"), Decimal("100")),
    },
    "cm": {
        "chestBust": (Decimal("25"), Decimal("250")),
        "waist": (Decimal("25"), Decimal("230")),
        "length": (Decimal("12"), Decimal("230")),
        "shoulder": (Decimal("12"), Decimal("100")),
        "sleeve": (Decimal("8"), Decimal("130")),
        "hip": (Decimal("30"), Decimal("250")),
    },
}


def normalize_phone(phone: str) -> str:
    """Keep digits only for reliable duplicate phone matching."""
    return "".join(ch for ch in phone if ch.isdigit())


def _require_json_object(payload: Any) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise BadRequestError("Request body must be a JSON object.")
    return payload


def _clean_str(
    data: dict[str, Any],
    field: str,
    *,
    required: bool = True,
    min_len: int = 1,
    max_len: int = 120,
    errors: dict[str, str],
) -> str:
    raw = data.get(field)
    if raw is None:
        if required:
            errors[field] = f"{field} is required."
        return ""
    if not isinstance(raw, str):
        errors[field] = f"{field} must be a string."
        return ""
    val = raw.strip()
    if not val:
        if required:
            errors[field] = f"{field} is required."
        return ""
    if len(val) < min_len:
        errors[field] = f"{field} must be at least {min_len} characters."
    elif len(val) > max_len:
        errors[field] = f"{field} must be at most {max_len} characters."
    return val


def _validate_email_optional(value: str, errors: dict[str, str]) -> str:
    if not value:
        return ""
    normalized = value.strip().lower()
    if len(normalized) > 255 or not EMAIL_RE.match(normalized):
        errors["email"] = "Please provide a valid email address."
    return normalized


def _parse_decimal(
    data: dict[str, Any],
    field: str,
    *,
    unit: str,
    required: bool,
    errors: dict[str, str],
) -> Decimal | None:
    raw = data.get(field)
    if raw is None or (isinstance(raw, str) and raw.strip() == ""):
        if required:
            errors[field] = f"{field} is required."
        return None
    if isinstance(raw, bool):
        errors[field] = f"{field} must be a numeric value."
        return None
    try:
        dec = Decimal(str(raw))
    except (InvalidOperation, ValueError):
        errors[field] = f"{field} must be a valid number."
        return None
    if not dec.is_finite():
        errors[field] = f"{field} must be a finite number."
        return None

    low, high = _MEASUREMENT_BOUNDS[unit][field]
    if dec < low or dec > high:
        errors[field] = f"{field} must be between {low} and {high} {unit}."
        return None
    # Preserve exact precision rounded only to 2 decimal places if finer digits supplied.
    return dec.quantize(Decimal("0.01"))


def _raise_if_errors(errors: dict[str, str]) -> None:
    if errors:
        raise BadRequestError("Validation failed.", details={"fields": errors})


def validate_create_customer_payload(payload: Any) -> dict[str, Any]:
    data = _require_json_object(payload)
    errors: dict[str, str] = {}

    name = _clean_str(data, "name", min_len=2, max_len=120, errors=errors)
    phone = _clean_str(data, "phone", min_len=5, max_len=40, errors=errors)
    phone_norm = normalize_phone(phone)
    if phone and len(phone_norm) < 5:
        errors["phone"] = "Phone number must contain at least 5 digits."

    email = _validate_email_optional(
        _clean_str(data, "email", required=False, max_len=255, errors=errors), errors
    )
    address = _clean_str(data, "address", required=False, max_len=300, errors=errors)
    notes = _clean_str(data, "notes", required=False, max_len=1000, errors=errors)

    raw_tier = data.get("tier", "Standard")
    tier = raw_tier.strip() if isinstance(raw_tier, str) else ""
    if tier not in VALID_TIERS:
        errors["tier"] = "Tier must be either 'Standard' or 'VIP'."

    force_raw = data.get("forceDuplicate", False)
    if not isinstance(force_raw, bool):
        errors["forceDuplicate"] = "forceDuplicate must be a boolean."

    _raise_if_errors(errors)
    return {
        "name": name,
        "phone": phone,
        "phone_normalized": phone_norm,
        "email": email,
        "address": address,
        "tier": tier,
        "notes": notes,
        "force_duplicate": bool(force_raw),
    }


def validate_update_customer_payload(payload: Any) -> dict[str, Any]:
    data = _require_json_object(payload)
    errors: dict[str, str] = {}
    updates: dict[str, Any] = {}

    if "name" in data:
        val = _clean_str(data, "name", required=True, min_len=2, max_len=120, errors=errors)
        if val:
            updates["name"] = val

    if "phone" in data:
        phone = _clean_str(data, "phone", required=True, min_len=5, max_len=40, errors=errors)
        phone_norm = normalize_phone(phone)
        if phone and len(phone_norm) < 5:
            errors["phone"] = "Phone number must contain at least 5 digits."
        else:
            updates["phone"] = phone
            updates["phone_normalized"] = phone_norm

    if "email" in data:
        raw_email = _clean_str(data, "email", required=False, max_len=255, errors=errors)
        updates["email"] = _validate_email_optional(raw_email, errors)

    if "address" in data:
        updates["address"] = _clean_str(data, "address", required=False, max_len=300, errors=errors)

    if "notes" in data:
        updates["notes"] = _clean_str(data, "notes", required=False, max_len=1000, errors=errors)

    if "tier" in data:
        raw_tier = data.get("tier")
        tier = raw_tier.strip() if isinstance(raw_tier, str) else ""
        if tier not in VALID_TIERS:
            errors["tier"] = "Tier must be either 'Standard' or 'VIP'."
        else:
            updates["tier"] = tier

    if not updates and not errors:
        errors["body"] = "Provide at least one field to update."
    _raise_if_errors(errors)
    return updates


def validate_create_measurement_payload(payload: Any) -> dict[str, Any]:
    data = _require_json_object(payload)
    errors: dict[str, str] = {}

    garment_category = _clean_str(data, "garmentCategory", min_len=2, max_len=120, errors=errors)
    session_label = _clean_str(data, "sessionLabel", required=False, max_len=120, errors=errors)
    fit_notes = _clean_str(data, "fitNotes", required=False, max_len=1000, errors=errors)

    raw_unit = data.get("unit")
    unit = raw_unit.strip().lower() if isinstance(raw_unit, str) else ""
    if unit not in VALID_UNITS:
        errors["unit"] = "unit is required and must be either 'in' or 'cm'."
        _raise_if_errors(errors)

    chest_bust = _parse_decimal(data, "chestBust", unit=unit, required=True, errors=errors)
    waist = _parse_decimal(data, "waist", unit=unit, required=True, errors=errors)
    length = _parse_decimal(data, "length", unit=unit, required=True, errors=errors)
    shoulder = _parse_decimal(data, "shoulder", unit=unit, required=False, errors=errors)
    sleeve = _parse_decimal(data, "sleeve", unit=unit, required=False, errors=errors)
    hip = _parse_decimal(data, "hip", unit=unit, required=False, errors=errors)

    _raise_if_errors(errors)
    return {
        "garment_category": garment_category,
        "session_label": session_label or "Fit Session",
        "unit": unit,
        "chest_bust": chest_bust,
        "waist": waist,
        "length": length,
        "shoulder": shoulder,
        "sleeve": sleeve,
        "hip": hip,
        "fit_notes": fit_notes,
    }


def validate_list_customers_params(args: Any) -> dict[str, Any]:
    status = str(args.get("status", "active")).strip().lower()
    if status not in VALID_STATUS_FILTERS:
        raise BadRequestError("status must be 'active', 'archived', or 'all'.")

    tier = str(args.get("tier", "")).strip()
    if tier and tier not in VALID_TIERS:
        raise BadRequestError("tier must be 'VIP' or 'Standard'.")

    search = str(args.get("search", "")).strip()

    try:
        limit = int(args.get("limit", "100"))
        offset = int(args.get("offset", "0"))
    except ValueError as exc:
        raise BadRequestError("limit and offset must be valid integers.") from exc

    return {
        "status": status,
        "tier": tier,
        "search": search,
        "limit": max(1, min(limit, 200)),
        "offset": max(0, offset),
    }
