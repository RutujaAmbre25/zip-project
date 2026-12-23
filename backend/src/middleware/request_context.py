"""Request lifecycle middleware: correlation ID, request logging, and CORS."""

from __future__ import annotations

import time
import uuid

from flask import Flask, Response, g, request

from src.common.logging import get_logger
from src.config import Settings

logger = get_logger("http")

REQUEST_ID_HEADER = "X-Request-ID"
CORS_ALLOW_METHODS = "GET, POST, PUT, PATCH, DELETE, OPTIONS"
CORS_ALLOW_HEADERS = "Content-Type, Authorization, X-Request-ID, Idempotency-Key"


def _apply_cors_headers(response: Response, allowed_origins: tuple[str, ...]) -> None:
    origin = request.headers.get("Origin")
    if not origin:
        return
    normalized_origin = origin.rstrip("/")
    if "*" in allowed_origins or normalized_origin in allowed_origins:
        response.headers["Access-Control-Allow-Origin"] = normalized_origin
        response.headers["Vary"] = "Origin"
        response.headers["Access-Control-Allow-Methods"] = CORS_ALLOW_METHODS
        response.headers["Access-Control-Allow-Headers"] = CORS_ALLOW_HEADERS
        response.headers["Access-Control-Expose-Headers"] = REQUEST_ID_HEADER
        response.headers["Access-Control-Allow-Credentials"] = "true"


def register_request_middleware(app: Flask, settings: Settings) -> None:
    """Register request correlation ID, timing logs, and CORS handling."""

    @app.before_request
    def _before_request() -> Response | None:
        incoming_id = request.headers.get(REQUEST_ID_HEADER, "").strip()
        g.request_id = incoming_id[:64] if incoming_id else uuid.uuid4().hex
        g.request_started_at = time.perf_counter()

        if request.method == "OPTIONS":
            preflight = app.make_default_options_response()
            _apply_cors_headers(preflight, settings.cors_allowed_origins)
            preflight.headers[REQUEST_ID_HEADER] = g.request_id
            return preflight
        return None

    @app.after_request
    def _after_request(response: Response) -> Response:
        request_id = getattr(g, "request_id", None)
        if request_id:
            response.headers[REQUEST_ID_HEADER] = request_id

        _apply_cors_headers(response, settings.cors_allowed_origins)

        started_at = getattr(g, "request_started_at", None)
        duration_ms = round((time.perf_counter() - started_at) * 1000, 2) if started_at else None
        logger.info(
            "%s %s -> %s",
            request.method,
            request.path,
            response.status_code,
            extra={
                "method": request.method,
                "path": request.path,
                "status_code": response.status_code,
                "duration_ms": duration_ms,
            },
        )
        return response
