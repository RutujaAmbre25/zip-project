"""Input validation and lifecycle constants for Module 3 Orders & Designer Studio."""

from __future__ import annotations

import re
from datetime import UTC, datetime
from decimal import Decimal, InvalidOperation
from typing import Any
from urllib.parse import urlparse

from src.common.errors import BadRequestError

ORDER_STAGE_FLOW: tuple[str, ...] = (
    "Measured",
    "Cutting",
    "Stitching",
    "Fitting & Alteration",
    "Quality Check",
    "Ready",
    "Delivered",
)
VALID_STAGES = frozenset((*ORDER_STAGE_FLOW, "Cancelled"))
TERMINAL_STAGES = frozenset({"Delivered", "Cancelled"})
VALID_PRIORITIES = frozenset({"Urgent", "Normal", "Low"})
VALID_REF_TYPES = frozenset({"Swatch", "Sketch", "Reference"})
_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def _today_iso() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%d")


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
    max_len: int = 160,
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


def _validate_date(value: str, field: str, errors: dict[str, str]) -> str:
    if not _DATE_RE.match(value):
        errors[field] = f"{field} must be formatted as YYYY-MM-DD."
        return value
    try:
        datetime.strptime(value, "%Y-%m-%d")
    except ValueError:
        errors[field] = f"{field} is not a valid calendar date."
    return value


def _validate_price(raw: Any, errors: dict[str, str]) -> Decimal | None:
    if raw is None or isinstance(raw, bool):
        errors["agreedPrice"] = "agreedPrice is required and must be a number."
        return None
    try:
        dec = Decimal(str(raw))
    except (InvalidOperation, ValueError):
        errors["agreedPrice"] = "agreedPrice must be a valid numeric amount."
        return None
    if not dec.is_finite() or dec <= 0 or dec > Decimal("99999999.99"):
        errors["agreedPrice"] = "agreedPrice must be greater than 0."
        return None
    return dec.quantize(Decimal("0.01"))


def _validate_notes_list(raw: Any, errors: dict[str, str]) -> list[str]:
    if raw is None:
        return []
    if not isinstance(raw, list):
        errors["designNotes"] = "designNotes must be an array of strings."
        return []
    notes: list[str] = []
    for item in raw[:30]:
        if not isinstance(item, str):
            errors["designNotes"] = "Each design note must be a string."
            return []
        cleaned = item.strip()
        if cleaned:
            notes.append(cleaned[:500])
    return notes


def _validate_safe_url(raw: str, field: str, errors: dict[str, str]) -> str:
    parsed = urlparse(raw)
    if parsed.scheme.lower() not in {"http", "https"} or not parsed.netloc:
        errors[field] = "Reference URL must start with http:// or https://."
    elif len(raw) > 500:
        errors[field] = "Reference URL must be at most 500 characters."
    return raw


def _raise_if_errors(errors: dict[str, str]) -> None:
    if errors:
        raise BadRequestError("Validation failed.", details={"fields": errors})


def validate_create_order_payload(payload: Any, header_idemp_key: str = "") -> dict[str, Any]:
    data = _require_json_object(payload)
    errors: dict[str, str] = {}

    customer_id = _clean_str(data, "customerId", max_len=36, errors=errors)
    garment_category = _clean_str(data, "garmentCategory", min_len=2, max_len=160, errors=errors)
    measurement_version_id = _clean_str(
        data, "measurementVersionId", required=False, max_len=36, errors=errors
    )
    assigned_membership_id = _clean_str(
        data, "assignedMembershipId", required=False, max_len=36, errors=errors
    )

    order_date = _clean_str(data, "orderDate", required=False, max_len=10, errors=errors)
    order_date = order_date or _today_iso()
    _validate_date(order_date, "orderDate", errors)

    promised_date = _clean_str(data, "promisedDate", max_len=10, errors=errors)
    if promised_date:
        _validate_date(promised_date, "promisedDate", errors)
    if (
        "orderDate" not in errors
        and "promisedDate" not in errors
        and promised_date
        and promised_date < order_date
    ):
        errors["promisedDate"] = "Promised delivery date cannot be earlier than the order date."

    promised_time_label = _clean_str(
        data, "promisedTimeLabel", required=False, max_len=32, errors=errors
    )
    raw_priority = data.get("priority", "Normal")
    priority = raw_priority.strip() if isinstance(raw_priority, str) else ""
    if priority not in VALID_PRIORITIES:
        errors["priority"] = "priority must be 'Urgent', 'Normal', or 'Low'."

    agreed_price = _validate_price(data.get("agreedPrice"), errors)
    design_notes = _validate_notes_list(data.get("designNotes"), errors)

    raw_idemp = data.get("idempotencyKey")
    body_idemp = raw_idemp.strip() if isinstance(raw_idemp, str) else ""
    idempotency_key = (header_idemp_key.strip() or body_idemp)[:128] or None

    _raise_if_errors(errors)
    return {
        "customer_id": customer_id,
        "measurement_version_id": measurement_version_id or None,
        "garment_category": garment_category,
        "order_date": order_date,
        "promised_date": promised_date,
        "promised_time_label": promised_time_label,
        "priority": priority,
        "assigned_membership_id": assigned_membership_id or None,
        "agreed_price": agreed_price,
        "design_notes": design_notes,
        "idempotency_key": idempotency_key,
    }


def validate_update_order_payload(payload: Any) -> dict[str, Any]:
    data = _require_json_object(payload)
    errors: dict[str, str] = {}
    updates: dict[str, Any] = {}

    if "garmentCategory" in data:
        val = _clean_str(data, "garmentCategory", min_len=2, max_len=160, errors=errors)
        if val:
            updates["garment_category"] = val

    if "promisedDate" in data:
        pd = _clean_str(data, "promisedDate", max_len=10, errors=errors)
        if pd:
            _validate_date(pd, "promisedDate", errors)
            updates["promised_date"] = pd

    if "promisedTimeLabel" in data:
        updates["promised_time_label"] = _clean_str(
            data, "promisedTimeLabel", required=False, max_len=32, errors=errors
        )

    if "priority" in data:
        raw_p = data.get("priority")
        p = raw_p.strip() if isinstance(raw_p, str) else ""
        if p not in VALID_PRIORITIES:
            errors["priority"] = "priority must be 'Urgent', 'Normal', or 'Low'."
        else:
            updates["priority"] = p

    if "assignedMembershipId" in data:
        raw_assignee = data.get("assignedMembershipId")
        if raw_assignee is None or (isinstance(raw_assignee, str) and raw_assignee.strip() == ""):
            updates["assigned_membership_id"] = None
        elif isinstance(raw_assignee, str):
            updates["assigned_membership_id"] = raw_assignee.strip()
        else:
            errors["assignedMembershipId"] = "assignedMembershipId must be a string or null."

    if "designNotes" in data:
        updates["design_notes_json"] = _validate_notes_list(data.get("designNotes"), errors)

    if "handoverNotes" in data:
        updates["handover_notes"] = _clean_str(
            data, "handoverNotes", required=False, max_len=1000, errors=errors
        )

    if not updates and not errors:
        errors["body"] = "Provide at least one field to update."
    _raise_if_errors(errors)
    return updates


def validate_transition_payload(payload: Any) -> dict[str, str]:
    data = _require_json_object(payload)
    errors: dict[str, str] = {}
    to_stage = _clean_str(data, "toStage", max_len=32, errors=errors)
    if to_stage and to_stage not in ORDER_STAGE_FLOW:
        errors["toStage"] = (
            f"Invalid stage. Use /cancel to cancel an order. Allowed: {', '.join(ORDER_STAGE_FLOW)}."
        )
    note = _clean_str(data, "note", required=False, max_len=500, errors=errors)
    handover_notes = _clean_str(data, "handoverNotes", required=False, max_len=1000, errors=errors)
    _raise_if_errors(errors)
    return {"to_stage": to_stage, "note": note, "handover_notes": handover_notes}


def validate_cancel_payload(payload: Any) -> str:
    data = _require_json_object(payload)
    errors: dict[str, str] = {}
    reason = _clean_str(data, "reason", min_len=3, max_len=500, errors=errors)
    _raise_if_errors(errors)
    return reason


def validate_design_revision_payload(payload: Any) -> str:
    data = _require_json_object(payload)
    errors: dict[str, str] = {}
    instructions = _clean_str(data, "instructions", min_len=3, max_len=2000, errors=errors)
    _raise_if_errors(errors)
    return instructions


def validate_design_reference_payload(payload: Any) -> dict[str, str]:
    data = _require_json_object(payload)
    errors: dict[str, str] = {}
    title = _clean_str(data, "title", min_len=2, max_len=160, errors=errors)
    raw_url = _clean_str(data, "referenceUrl", max_len=500, errors=errors)
    if raw_url:
        _validate_safe_url(raw_url, "referenceUrl", errors)
    raw_type = data.get("type", "Reference")
    ref_type = raw_type.strip() if isinstance(raw_type, str) else ""
    if ref_type not in VALID_REF_TYPES:
        errors["type"] = "type must be 'Swatch', 'Sketch', or 'Reference'."
    _raise_if_errors(errors)
    return {"title": title, "reference_url": raw_url, "ref_type": ref_type}


def validate_list_orders_params(args: Any) -> dict[str, Any]:
    stage = str(args.get("stage", "")).strip()
    if stage and stage not in VALID_STAGES:
        raise BadRequestError(f"Invalid stage filter {stage!r}.")
    priority = str(args.get("priority", "")).strip()
    if priority and priority not in VALID_PRIORITIES:
        raise BadRequestError("priority must be 'Urgent', 'Normal', or 'Low'.")
    search = str(args.get("search", "")).strip()
    customer_id = str(args.get("customerId", "")).strip()
    assigned_id = str(args.get("assignedMembershipId", "")).strip()
    try:
        limit = int(args.get("limit", "100"))
        offset = int(args.get("offset", "0"))
    except ValueError as exc:
        raise BadRequestError("limit and offset must be valid integers.") from exc

    return {
        "stage": stage,
        "priority": priority,
        "search": search,
        "customer_id": customer_id,
        "assigned_membership_id": assigned_id,
        "limit": max(1, min(limit, 200)),
        "offset": max(0, offset),
    }
