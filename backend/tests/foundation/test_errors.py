"""Tests for centralized error handling responses (MongoDB)."""

from __future__ import annotations

import pytest
from flask import Flask
from pymongo.errors import DuplicateKeyError, ServerSelectionTimeoutError

from src.app import create_app
from src.common.errors import BadRequestError, ConflictError
from src.database import close_db_connections


@pytest.fixture()
def error_app() -> Flask:
    """Create a fresh Flask app per test so tests can safely register /_test/* routes."""
    fresh_app = create_app(
        config_overrides={
            "APP_ENV": "testing",
            "APP_DEBUG": "false",
            "MONGODB_URI": "mongodb://localhost:27017/stitchease_unused",
            "MONGODB_INIT_INDEXES": "false",
            "LOG_LEVEL": "WARNING",
            "LOG_FORMAT": "text",
        },
        load_dotenv_file=False,
    )
    yield fresh_app
    close_db_connections(fresh_app)


def test_unknown_route_returns_standard_404(error_app: Flask) -> None:
    response = error_app.test_client().get("/api/v1/does-not-exist")
    assert response.status_code == 404

    body = response.get_json()
    assert body["success"] is False
    assert body["error"]["code"] == "NOT_FOUND"
    assert "request_id" in body["meta"]


def test_method_not_allowed_returns_standard_405(error_app: Flask) -> None:
    response = error_app.test_client().post("/health")
    assert response.status_code == 405

    body = response.get_json()
    assert body["success"] is False
    assert body["error"]["code"] == "METHOD_NOT_ALLOWED"


def test_app_error_maps_to_expected_status_and_details(error_app: Flask) -> None:
    @error_app.get("/_test/bad-request")
    def _bad_request() -> str:
        raise BadRequestError("Invalid input.", details={"field": "phone"})

    @error_app.get("/_test/conflict")
    def _conflict() -> str:
        raise ConflictError("Duplicate entry.")

    client = error_app.test_client()

    bad = client.get("/_test/bad-request")
    assert bad.status_code == 400
    assert bad.get_json()["error"] == {
        "code": "BAD_REQUEST",
        "message": "Invalid input.",
        "details": {"field": "phone"},
    }

    conflict = client.get("/_test/conflict")
    assert conflict.status_code == 409
    assert conflict.get_json()["error"]["code"] == "CONFLICT"


def test_duplicate_key_error_returns_409(error_app: Flask) -> None:
    @error_app.get("/_test/dup-key")
    def _dup() -> str:
        raise DuplicateKeyError("E11000 duplicate key error")

    client = error_app.test_client()
    response = client.get("/_test/dup-key")
    assert response.status_code == 409
    assert response.get_json()["error"]["code"] == "CONFLICT"


def test_operational_error_returns_503_without_leaking_credentials(error_app: Flask) -> None:
    @error_app.get("/_test/db-down")
    def _db_down() -> str:
        raise ServerSelectionTimeoutError("password=super-secret host=internal-db")

    client = error_app.test_client()
    response = client.get("/_test/db-down")
    assert response.status_code == 503

    text = response.get_data(as_text=True)
    assert "super-secret" not in text
    assert response.get_json()["error"]["code"] == "SERVICE_UNAVAILABLE"


def test_unexpected_exception_returns_500_without_traceback(error_app: Flask) -> None:
    @error_app.get("/_test/boom")
    def _boom() -> str:
        raise RuntimeError("sensitive internal detail")

    error_app.config["PROPAGATE_EXCEPTIONS"] = False
    client = error_app.test_client()
    response = client.get("/_test/boom")
    assert response.status_code == 500

    body = response.get_json()
    assert body["success"] is False
    assert body["error"]["code"] == "INTERNAL_SERVER_ERROR"
    assert "sensitive internal detail" not in response.get_data(as_text=True)
