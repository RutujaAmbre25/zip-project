"""Tests for centralized error handling responses."""

from __future__ import annotations

from flask import Flask
from flask.testing import FlaskClient
from sqlalchemy.exc import OperationalError

from src.common.errors import BadRequestError, ConflictError


def test_unknown_route_returns_standard_404(client: FlaskClient) -> None:
    response = client.get("/api/v1/does-not-exist")
    assert response.status_code == 404

    body = response.get_json()
    assert body["success"] is False
    assert body["error"]["code"] == "NOT_FOUND"
    assert "request_id" in body["meta"]


def test_method_not_allowed_returns_standard_405(client: FlaskClient) -> None:
    response = client.post("/health")
    assert response.status_code == 405

    body = response.get_json()
    assert body["success"] is False
    assert body["error"]["code"] == "METHOD_NOT_ALLOWED"


def test_app_error_maps_to_expected_status_and_details(app: Flask) -> None:
    @app.get("/_test/bad-request")
    def _bad_request() -> str:
        raise BadRequestError("Invalid input.", details={"field": "phone"})

    @app.get("/_test/conflict")
    def _conflict() -> str:
        raise ConflictError("Duplicate entry.")

    client = app.test_client()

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


def test_operational_error_returns_503_without_leaking_credentials(app: Flask) -> None:
    @app.get("/_test/db-down")
    def _db_down() -> str:
        raise OperationalError(
            "SELECT 1",
            {},
            Exception("password=super-secret host=internal-db"),
        )

    client = app.test_client()
    response = client.get("/_test/db-down")
    assert response.status_code == 503

    text = response.get_data(as_text=True)
    assert "super-secret" not in text
    assert response.get_json()["error"]["code"] == "SERVICE_UNAVAILABLE"


def test_unexpected_exception_returns_500_without_traceback(app: Flask) -> None:
    @app.get("/_test/boom")
    def _boom() -> str:
        raise RuntimeError("sensitive internal detail")

    app.config["PROPAGATE_EXCEPTIONS"] = False
    client = app.test_client()
    response = client.get("/_test/boom")
    assert response.status_code == 500

    body = response.get_json()
    assert body["success"] is False
    assert body["error"]["code"] == "INTERNAL_SERVER_ERROR"
    assert "sensitive internal detail" not in response.get_data(as_text=True)
