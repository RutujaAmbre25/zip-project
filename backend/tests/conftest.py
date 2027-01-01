"""Shared pytest fixtures for StitchEase backend tests (MongoDB)."""

from __future__ import annotations

import os
from collections.abc import Generator
from pathlib import Path

import pytest
from dotenv import load_dotenv
from flask import Flask
from flask.testing import FlaskClient

from src.app import create_app
from src.database import (
    ALL_COLLECTIONS,
    close_db_connections,
    ensure_indexes_and_validators,
    get_db,
    get_mongo_client,
)

BACKEND_ROOT = Path(__file__).resolve().parents[1]
TEST_DB_NAME = "stitchease_test_runner"


def _resolve_test_mongo_uri() -> str:
    load_dotenv(BACKEND_ROOT / ".env", override=False)
    uri = (os.environ.get("MONGODB_URI") or os.environ.get("MONGO_URI") or "").strip()
    if not uri:
        pytest.skip("MONGODB_URI / MONGO_URI is not configured for MongoDB integration tests.")
    return uri


def _clear_all_collections(app: Flask) -> None:
    mdb = get_db(app)
    for col_name in ALL_COLLECTIONS:
        mdb[col_name].delete_many({})


@pytest.fixture(scope="session")
def mongo_test_uri() -> str:
    return _resolve_test_mongo_uri()


@pytest.fixture(scope="session")
def mongo_app(mongo_test_uri: str) -> Generator[Flask, None, None]:
    """Create a session-scoped Flask app targeting an isolated ephemeral MongoDB test DB."""
    test_app = create_app(
        config_overrides={
            "APP_ENV": "testing",
            "APP_DEBUG": "false",
            "MONGODB_URI": mongo_test_uri,
            "MONGODB_DB_NAME": TEST_DB_NAME,
            "MONGODB_CONNECT_TIMEOUT_SECONDS": "15",
            "MONGODB_INIT_INDEXES": "false",
            "LOG_LEVEL": "WARNING",
            "LOG_FORMAT": "text",
            "AUTH_RATE_LIMIT_MAX": "100",
            "CORS_ALLOWED_ORIGINS": "http://localhost:3000,http://127.0.0.1:3000",
        },
        load_dotenv_file=False,
    )
    ensure_indexes_and_validators(get_db(test_app))
    yield test_app
    # Drop the ephemeral test database completely so Atlas stays clean.
    try:
        get_mongo_client(test_app).drop_database(TEST_DB_NAME)
    finally:
        close_db_connections(test_app)


@pytest.fixture()
def app(mongo_app: Flask) -> Generator[Flask, None, None]:
    """Yield the shared MongoDB test app with clean collections for every test."""
    _clear_all_collections(mongo_app)
    yield mongo_app


@pytest.fixture()
def client(app: Flask) -> FlaskClient:
    """Return a Flask test client bound to the isolated MongoDB test application."""
    return app.test_client()
