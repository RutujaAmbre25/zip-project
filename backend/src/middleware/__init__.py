"""Middleware registration helper."""

from flask import Flask

from src.config import Settings
from src.middleware.error_handlers import register_error_handlers
from src.middleware.request_context import register_request_middleware


def register_middleware(app: Flask, settings: Settings) -> None:
    """Register request lifecycle middleware and global error handlers."""
    register_request_middleware(app, settings)
    register_error_handlers(app)


__all__ = ["register_middleware", "register_error_handlers", "register_request_middleware"]
