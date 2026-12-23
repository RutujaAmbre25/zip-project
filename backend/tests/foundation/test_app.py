"""Tests for application bootstrap, middleware, CORS, and JSON logging."""

from __future__ import annotations

import json
import logging

import pytest
from flask import Flask
from flask.testing import FlaskClient

from src.common.logging import _JsonLogFormatter
from src.config import Settings


def test_request_id_is_propagated_from_incoming_header(client: FlaskClient) -> None:
    response = client.get("/health", headers={"X-Request-ID": "req-abc-123"})
    assert response.status_code == 200
    assert response.headers["X-Request-ID"] == "req-abc-123"
    assert response.get_json()["meta"]["request_id"] == "req-abc-123"


def test_cors_headers_applied_only_for_allowed_origins(client: FlaskClient) -> None:
    allowed = client.get("/health", headers={"Origin": "http://localhost:3000"})
    assert allowed.headers.get("Access-Control-Allow-Origin") == "http://localhost:3000"

    preflight = client.options("/health", headers={"Origin": "http://localhost:3000"})
    assert preflight.status_code == 200
    assert preflight.headers.get("Access-Control-Allow-Origin") == "http://localhost:3000"

    disallowed = client.get("/health", headers={"Origin": "https://evil.example.com"})
    assert "Access-Control-Allow-Origin" not in disallowed.headers


def test_app_settings_registered_on_flask_app(app: Flask) -> None:
    settings = app.config["SETTINGS"]
    assert isinstance(settings, Settings)
    assert settings.api_prefix == "/api/v1"


def test_json_log_formatter_emits_valid_json(monkeypatch: pytest.MonkeyPatch) -> None:
    formatter = _JsonLogFormatter()
    record = logging.LogRecord(
        name="stitchease.test",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg="hello %s",
        args=("world",),
        exc_info=None,
    )
    record.request_id = "req-1"
    parsed = json.loads(formatter.format(record))
    assert parsed["level"] == "INFO"
    assert parsed["message"] == "hello world"
    assert parsed["request_id"] == "req-1"
    assert "timestamp" in parsed
