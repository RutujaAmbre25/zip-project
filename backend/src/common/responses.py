"""Consistent JSON API response builders."""

from __future__ import annotations

from typing import Any

from flask import Response, g, has_request_context, jsonify


def get_request_id() -> str | None:
    """Return the correlation ID attached to the active request, if any."""
    if has_request_context():
        request_id = getattr(g, "request_id", None)
        return str(request_id) if request_id else None
    return None


def _build_meta(extra_meta: dict[str, Any] | None = None) -> dict[str, Any]:
    meta: dict[str, Any] = {}
    request_id = get_request_id()
    if request_id is not None:
        meta["request_id"] = request_id
    if extra_meta:
        meta.update(extra_meta)
    return meta


def success_response(
    data: Any,
    *,
    status_code: int = 200,
    meta: dict[str, Any] | None = None,
) -> tuple[Response, int]:
    """Build a standard success JSON response."""
    payload: dict[str, Any] = {
        "success": True,
        "data": data,
        "meta": _build_meta(meta),
    }
    return jsonify(payload), status_code


def error_response(
    code: str,
    message: str,
    *,
    status_code: int = 500,
    details: Any = None,
    meta: dict[str, Any] | None = None,
) -> tuple[Response, int]:
    """Build a standard error JSON response."""
    payload: dict[str, Any] = {
        "success": False,
        "error": {
            "code": code,
            "message": message,
            "details": details,
        },
        "meta": _build_meta(meta),
    }
    return jsonify(payload), status_code
