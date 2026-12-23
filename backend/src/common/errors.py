"""Shared foundation error classes mapped to consistent HTTP responses."""

from __future__ import annotations

from typing import Any


class AppError(Exception):
    """Base application error for controlled HTTP error responses."""

    def __init__(
        self,
        message: str,
        *,
        code: str = "INTERNAL_SERVER_ERROR",
        status_code: int = 500,
        details: Any = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code
        self.details = details


class BadRequestError(AppError):
    """Raised when a client request is malformed or invalid."""

    def __init__(self, message: str = "Bad request.", *, details: Any = None) -> None:
        super().__init__(message, code="BAD_REQUEST", status_code=400, details=details)


class UnauthorizedError(AppError):
    """Raised when authentication is required or invalid."""

    def __init__(self, message: str = "Authentication required.", *, details: Any = None) -> None:
        super().__init__(message, code="UNAUTHORIZED", status_code=401, details=details)


class ForbiddenError(AppError):
    """Raised when an authenticated actor lacks permission."""

    def __init__(self, message: str = "Access denied.", *, details: Any = None) -> None:
        super().__init__(message, code="FORBIDDEN", status_code=403, details=details)


class NotFoundError(AppError):
    """Raised when a requested resource does not exist."""

    def __init__(self, message: str = "Resource not found.", *, details: Any = None) -> None:
        super().__init__(message, code="NOT_FOUND", status_code=404, details=details)


class ConflictError(AppError):
    """Raised when a request conflicts with current resource state."""

    def __init__(self, message: str = "Resource conflict.", *, details: Any = None) -> None:
        super().__init__(message, code="CONFLICT", status_code=409, details=details)


class ServiceUnavailableError(AppError):
    """Raised when a required infrastructure dependency is unavailable."""

    def __init__(
        self, message: str = "Service temporarily unavailable.", *, details: Any = None
    ) -> None:
        super().__init__(message, code="SERVICE_UNAVAILABLE", status_code=503, details=details)
