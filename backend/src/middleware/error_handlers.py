"""Centralized Flask error handlers returning the standard error envelope."""

from __future__ import annotations

from flask import Flask, Response
from pymongo.errors import (
    ConnectionFailure,
    DuplicateKeyError,
    NetworkTimeout,
    PyMongoError,
    ServerSelectionTimeoutError,
)
from werkzeug.exceptions import HTTPException

from src.common.errors import AppError
from src.common.logging import get_logger
from src.common.responses import error_response

logger = get_logger("errors")

_HTTP_ERROR_CODES: dict[int, str] = {
    400: "BAD_REQUEST",
    401: "UNAUTHORIZED",
    403: "FORBIDDEN",
    404: "NOT_FOUND",
    405: "METHOD_NOT_ALLOWED",
    409: "CONFLICT",
    413: "PAYLOAD_TOO_LARGE",
    415: "UNSUPPORTED_MEDIA_TYPE",
    422: "UNPROCESSABLE_ENTITY",
    429: "TOO_MANY_REQUESTS",
    500: "INTERNAL_SERVER_ERROR",
    502: "BAD_GATEWAY",
    503: "SERVICE_UNAVAILABLE",
}


def register_error_handlers(app: Flask) -> None:
    """Attach global error handlers for application, HTTP, MongoDB, and unexpected errors."""

    @app.errorhandler(AppError)
    def _handle_app_error(exc: AppError) -> tuple[Response, int]:
        if exc.status_code >= 500:
            logger.error(
                "Application error: %s",
                exc.message,
                extra={"error_code": exc.code, "status_code": exc.status_code},
            )
        else:
            logger.warning(
                "Handled client error: %s",
                exc.message,
                extra={"error_code": exc.code, "status_code": exc.status_code},
            )
        return error_response(
            code=exc.code,
            message=exc.message,
            status_code=exc.status_code,
            details=exc.details,
        )

    @app.errorhandler(HTTPException)
    def _handle_http_exception(exc: HTTPException) -> tuple[Response, int]:
        status_code = exc.code or 500
        code = _HTTP_ERROR_CODES.get(status_code, "HTTP_ERROR")
        message = exc.description or exc.name
        return error_response(
            code=code,
            message=message,
            status_code=status_code,
        )

    @app.errorhandler(DuplicateKeyError)
    def _handle_duplicate_key_error(exc: DuplicateKeyError) -> tuple[Response, int]:
        logger.warning(
            "Database unique constraint violation.",
            extra={"error_type": type(exc).__name__},
        )
        return error_response(
            code="CONFLICT",
            message="A record with the same unique value already exists.",
            status_code=409,
        )

    @app.errorhandler(ServerSelectionTimeoutError)
    @app.errorhandler(ConnectionFailure)
    @app.errorhandler(NetworkTimeout)
    def _handle_db_operational_error(exc: PyMongoError) -> tuple[Response, int]:
        logger.error(
            "Database operational failure.",
            extra={"error_type": type(exc).__name__},
        )
        return error_response(
            code="SERVICE_UNAVAILABLE",
            message="Database service is currently unavailable.",
            status_code=503,
        )

    @app.errorhandler(PyMongoError)
    def _handle_pymongo_error(exc: PyMongoError) -> tuple[Response, int]:
        logger.error(
            "Database error encountered.",
            extra={"error_type": type(exc).__name__},
        )
        return error_response(
            code="INTERNAL_SERVER_ERROR",
            message="A database error occurred while processing the request.",
            status_code=500,
        )

    @app.errorhandler(Exception)
    def _handle_unexpected_error(exc: Exception) -> tuple[Response, int]:
        logger.exception(
            "Unhandled server exception.",
            extra={"error_type": type(exc).__name__},
        )
        return error_response(
            code="INTERNAL_SERVER_ERROR",
            message="An unexpected error occurred.",
            status_code=500,
        )
