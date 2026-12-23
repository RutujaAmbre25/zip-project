"""Foundation health and readiness endpoints."""

from __future__ import annotations

from flask import Blueprint, Response, current_app

from src.common.responses import error_response, success_response
from src.config import Settings
from src.database import check_db_connection

health_bp = Blueprint("health", __name__)


@health_bp.get("/health")
def liveness() -> tuple[Response, int]:
    """Report application liveness without depending on external services."""
    settings: Settings = current_app.config["SETTINGS"]
    return success_response(
        {
            "status": "ok",
            "service": "stitchease-backend",
            "environment": settings.app_env,
            "version": settings.app_version,
        }
    )


@health_bp.get("/health/ready")
def readiness() -> tuple[Response, int]:
    """Report application readiness, including PostgreSQL connectivity."""
    settings: Settings = current_app.config["SETTINGS"]
    db_ok, db_error = check_db_connection()

    if db_ok:
        return success_response(
            {
                "status": "ready",
                "service": "stitchease-backend",
                "environment": settings.app_env,
                "version": settings.app_version,
                "checks": {"database": "connected"},
            }
        )

    return error_response(
        code="SERVICE_UNAVAILABLE",
        message="Application is not ready.",
        status_code=503,
        details={
            "status": "not_ready",
            "checks": {"database": "unavailable"},
            "reason": db_error,
        },
    )
