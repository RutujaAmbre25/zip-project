"""Input validation helpers for Module 1 authentication, tenant, and staff APIs."""

from __future__ import annotations

import re
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from src.common.errors import BadRequestError
from src.modules.auth.permissions import VALID_ROLES

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
VALID_CURRENCIES = frozenset({"INR", "USD", "EUR", "GBP"})
VALID_UNITS = frozenset({"in", "cm"})
VALID_LANGUAGES = frozenset({"en", "es", "fr", "hi", "mr"})
VALID_MEMBER_STATUSES = frozenset({"active", "deactivated"})


def require_json_object(payload: Any) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise BadRequestError("Request body must be a JSON object.")
    return payload


def _clean_str(
    data: dict[str, Any],
    field: str,
    *,
    required: bool = True,
    max_len: int = 120,
    min_len: int = 1,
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
    value = raw.strip()
    if not value:
        if required:
            errors[field] = f"{field} is required."
        return ""
    if len(value) < min_len:
        errors[field] = f"{field} must be at least {min_len} characters."
    elif len(value) > max_len:
        errors[field] = f"{field} must be at most {max_len} characters."
    return value


def _validate_email(value: str, errors: dict[str, str], field: str = "email") -> str:
    normalized = value.strip().lower()
    if not normalized:
        errors[field] = f"{field} is required."
    elif len(normalized) > 255 or not EMAIL_RE.match(normalized):
        errors[field] = "Please provide a valid email address."
    return normalized


def _validate_password(value: str, errors: dict[str, str], field: str = "password") -> str:
    if len(value) < 8:
        errors[field] = "Password must be at least 8 characters long."
    elif len(value) > 128:
        errors[field] = "Password must be at most 128 characters long."
    elif value.isalpha() or value.isdigit():
        errors[field] = "Password must include both letters and numbers."
    return value


def _validate_choice(
    value: str, allowed: frozenset[str] | tuple[str, ...], field: str, errors: dict[str, str]
) -> str:
    if value not in allowed:
        opts = ", ".join(sorted(allowed))
        errors[field] = f"Invalid {field}. Allowed values: {opts}."
    return value


def _raise_if_errors(errors: dict[str, str]) -> None:
    if errors:
        raise BadRequestError("Validation failed.", details={"fields": errors})


def validate_register_payload(payload: Any) -> dict[str, Any]:
    data = require_json_object(payload)
    errors: dict[str, str] = {}

    shop_name = _clean_str(data, "shopName", max_len=120, min_len=2, errors=errors)
    owner_name = _clean_str(data, "ownerName", max_len=120, min_len=2, errors=errors)
    email = _validate_email(_clean_str(data, "email", max_len=255, errors=errors), errors)
    phone = _clean_str(data, "phone", max_len=40, min_len=5, errors=errors)
    raw_password = data.get("password")
    password = raw_password if isinstance(raw_password, str) else ""
    _validate_password(password, errors)

    subtitle = _clean_str(data, "shopSubtitle", required=False, max_len=160, errors=errors)
    address = _clean_str(data, "address", required=False, max_len=300, errors=errors)
    currency = (str(data.get("currency", "INR")).strip().upper()) or "INR"
    default_unit = (str(data.get("defaultUnit", "in")).strip().lower()) or "in"
    language = (str(data.get("language", "en")).strip().lower()) or "en"
    time_zone = (str(data.get("timeZone", "Asia/Kolkata")).strip()) or "Asia/Kolkata"

    _validate_choice(currency, VALID_CURRENCIES, "currency", errors)
    _validate_choice(default_unit, VALID_UNITS, "defaultUnit", errors)
    _validate_choice(language, VALID_LANGUAGES, "language", errors)
    try:
        ZoneInfo(time_zone)
    except ZoneInfoNotFoundError:
        errors["timeZone"] = f"Unknown time zone: {time_zone!r}."

    _raise_if_errors(errors)
    return {
        "shop_name": shop_name,
        "owner_name": owner_name,
        "email": email,
        "phone": phone,
        "password": password,
        "subtitle": subtitle or "Bespoke Atelier",
        "address": address,
        "currency": currency,
        "default_unit": default_unit,
        "language": language,
        "time_zone": time_zone,
    }


def validate_login_payload(payload: Any) -> dict[str, str]:
    data = require_json_object(payload)
    errors: dict[str, str] = {}
    email = _validate_email(_clean_str(data, "email", max_len=255, errors=errors), errors)
    raw_password = data.get("password")
    password = raw_password if isinstance(raw_password, str) else ""
    if not password:
        errors["password"] = "password is required."
    _raise_if_errors(errors)
    return {"email": email, "password": password}


def validate_invite_payload(payload: Any) -> dict[str, str]:
    data = require_json_object(payload)
    errors: dict[str, str] = {}
    email = _validate_email(_clean_str(data, "email", max_len=255, errors=errors), errors)
    full_name = _clean_str(data, "fullName", max_len=120, min_len=2, errors=errors)
    role = _clean_str(data, "role", max_len=24, errors=errors)
    title = _clean_str(data, "title", required=False, max_len=120, errors=errors)
    specialty = _clean_str(data, "specialty", required=False, max_len=160, errors=errors)

    if role:
        _validate_choice(role, VALID_ROLES, "role", errors)

    _raise_if_errors(errors)
    return {
        "email": email,
        "full_name": full_name,
        "role": role,
        "title": title or role,
        "specialty": specialty,
    }


def validate_accept_invite_payload(payload: Any) -> dict[str, str]:
    data = require_json_object(payload)
    errors: dict[str, str] = {}
    token = _clean_str(data, "token", max_len=256, min_len=10, errors=errors)
    raw_password = data.get("password")
    password = raw_password if isinstance(raw_password, str) else ""
    _validate_password(password, errors)
    full_name = _clean_str(data, "fullName", required=False, max_len=120, errors=errors)
    _raise_if_errors(errors)
    return {"token": token, "password": password, "full_name": full_name}


def validate_update_staff_payload(payload: Any) -> dict[str, str]:
    data = require_json_object(payload)
    errors: dict[str, str] = {}
    updates: dict[str, str] = {}

    if "role" in data:
        role = _clean_str(data, "role", max_len=24, errors=errors)
        if role:
            _validate_choice(role, VALID_ROLES, "role", errors)
            updates["role"] = role
    if "status" in data:
        status = _clean_str(data, "status", max_len=20, errors=errors).lower()
        if status:
            _validate_choice(status, VALID_MEMBER_STATUSES, "status", errors)
            updates["status"] = status
    if "title" in data:
        title = _clean_str(data, "title", required=True, max_len=120, errors=errors)
        if title:
            updates["title"] = title
    if "specialty" in data:
        updates["specialty"] = _clean_str(
            data, "specialty", required=False, max_len=160, errors=errors
        )

    if not updates and not errors:
        errors["body"] = "Provide at least one field to update."
    _raise_if_errors(errors)
    return updates


def validate_update_tenant_payload(payload: Any) -> dict[str, Any]:
    data = require_json_object(payload)
    errors: dict[str, str] = {}
    updates: dict[str, Any] = {}

    mapping = {
        "shopName": ("name", True, 120, 2),
        "shopSubtitle": ("subtitle", False, 160, 0),
        "phone": ("phone", True, 40, 5),
        "address": ("address", False, 300, 0),
    }
    for api_key, (model_key, req, max_len, min_len) in mapping.items():
        if api_key in data:
            val = _clean_str(
                data, api_key, required=req, max_len=max_len, min_len=min_len, errors=errors
            )
            updates[model_key] = val

    if "email" in data:
        raw_email = _clean_str(data, "email", required=False, max_len=255, errors=errors)
        if raw_email:
            updates["email"] = _validate_email(raw_email, errors)
        else:
            updates["email"] = ""

    if "currency" in data:
        currency = str(data["currency"]).strip().upper()
        _validate_choice(currency, VALID_CURRENCIES, "currency", errors)
        updates["currency"] = currency

    if "defaultUnit" in data:
        unit = str(data["defaultUnit"]).strip().lower()
        _validate_choice(unit, VALID_UNITS, "defaultUnit", errors)
        updates["default_unit"] = unit

    if "language" in data:
        lang = str(data["language"]).strip().lower()
        _validate_choice(lang, VALID_LANGUAGES, "language", errors)
        updates["language"] = lang

    if "timeZone" in data:
        tz = str(data["timeZone"]).strip()
        try:
            ZoneInfo(tz)
            updates["time_zone"] = tz
        except ZoneInfoNotFoundError:
            errors["timeZone"] = f"Unknown time zone: {tz!r}."

    if "reminderLeadDays" in data:
        lead = data["reminderLeadDays"]
        if isinstance(lead, bool) or not isinstance(lead, int) or not (0 <= lead <= 30):
            errors["reminderLeadDays"] = "reminderLeadDays must be an integer between 0 and 30."
        else:
            updates["reminder_lead_days"] = lead

    if "allowOverpayment" in data:
        allow = data["allowOverpayment"]
        if not isinstance(allow, bool):
            errors["allowOverpayment"] = "allowOverpayment must be a boolean."
        else:
            updates["allow_overpayment"] = allow

    if not updates and not errors:
        errors["body"] = "Provide at least one field to update."
    _raise_if_errors(errors)
    return updates


def validate_recovery_request_payload(payload: Any) -> str:
    data = require_json_object(payload)
    errors: dict[str, str] = {}
    email = _validate_email(_clean_str(data, "email", max_len=255, errors=errors), errors)
    _raise_if_errors(errors)
    return email


def validate_recovery_reset_payload(payload: Any) -> dict[str, str]:
    data = require_json_object(payload)
    errors: dict[str, str] = {}
    token = _clean_str(data, "token", max_len=256, min_len=10, errors=errors)
    raw_password = data.get("newPassword")
    new_password = raw_password if isinstance(raw_password, str) else ""
    _validate_password(new_password, errors, field="newPassword")
    _raise_if_errors(errors)
    return {"token": token, "new_password": new_password}


def validate_update_profile_payload(payload: Any) -> dict[str, str]:
    data = require_json_object(payload)
    errors: dict[str, str] = {}
    updates: dict[str, str] = {}

    if "fullName" in data:
        full_name = _clean_str(data, "fullName", max_len=120, min_len=2, errors=errors)
        if full_name:
            updates["full_name"] = full_name

    if "newPassword" in data:
        current_raw = data.get("currentPassword")
        current_pw = current_raw if isinstance(current_raw, str) else ""
        if not current_pw:
            errors["currentPassword"] = "currentPassword is required to change your password."
        new_raw = data.get("newPassword")
        new_pw = new_raw if isinstance(new_raw, str) else ""
        _validate_password(new_pw, errors, field="newPassword")
        updates["current_password"] = current_pw
        updates["new_password"] = new_pw

    if not updates and not errors:
        errors["body"] = "Provide fullName or newPassword to update."
    _raise_if_errors(errors)
    return updates
