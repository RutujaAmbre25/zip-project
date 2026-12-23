"""Tests for health and readiness endpoints."""

from __future__ import annotations

import pytest
from flask.testing import FlaskClient

from src.routes import health as health_routes


def test_liveness_endpoint_returns_ok_envelope(client: FlaskClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200

    body = response.get_json()
    assert body["success"] is True
    assert body["data"]["status"] == "ok"
    assert body["data"]["service"] == "stitchease-backend"
    assert body["data"]["environment"] == "testing"
    assert "request_id" in body["meta"]
    assert response.headers["X-Request-ID"] == body["meta"]["request_id"]


def test_readiness_endpoint_reports_connected_when_db_available(client: FlaskClient) -> None:
    response = client.get("/health/ready")
    assert response.status_code == 200

    body = response.get_json()
    assert body["success"] is True
    assert body["data"]["status"] == "ready"
    assert body["data"]["checks"]["database"] == "connected"


def test_readiness_endpoint_returns_503_when_db_unavailable(
    client: FlaskClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        health_routes,
        "check_db_connection",
        lambda: (False, "Database connection failed."),
    )
    response = client.get("/health/ready")
    assert response.status_code == 503

    body = response.get_json()
    assert body["success"] is False
    assert body["error"]["code"] == "SERVICE_UNAVAILABLE"
    assert body["error"]["details"]["checks"]["database"] == "unavailable"
    assert body["error"]["details"]["reason"] == "Database connection failed."
