"""Shared pytest fixtures for StitchEase backend tests."""

from __future__ import annotations

from collections.abc import Generator

import pytest
from flask import Flask
from flask.testing import FlaskClient

from src.app import create_app
from src.database import close_db_connections


@pytest.fixture()
def app() -> Generator[Flask, None, None]:
    """Create an isolated Flask application backed by an in-memory SQLite database."""
    test_app = create_app(
        config_overrides={
            "APP_ENV": "testing",
            "APP_DEBUG": "false",
            "DATABASE_URL": "sqlite:///:memory:",
            "LOG_LEVEL": "WARNING",
            "LOG_FORMAT": "text",
            "CORS_ALLOWED_ORIGINS": "http://localhost:3000,http://127.0.0.1:3000",
        },
        load_dotenv_file=False,
    )
    yield test_app
    close_db_connections(test_app)


@pytest.fixture()
def client(app: Flask) -> FlaskClient:
    """Return a Flask test client bound to the isolated test application."""
    return app.test_client()
