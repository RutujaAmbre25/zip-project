"""Tests for database initialization and connectivity helpers."""

from __future__ import annotations

import pytest
from flask import Flask
from sqlalchemy.exc import OperationalError

from src.config import load_settings
from src.database import check_db_connection, db


def test_postgresql_engine_options_configure_pool_and_timeout() -> None:
    settings = load_settings(
        overrides={
            "DATABASE_URL": "postgresql+psycopg://postgres:postgres@localhost:5432/stitchease_dev",
            "DB_POOL_SIZE": "8",
            "DB_MAX_OVERFLOW": "12",
            "DB_CONNECT_TIMEOUT_SECONDS": "3",
        },
        load_dotenv_file=False,
    )
    flask_config = settings.to_flask_config()
    engine_options = flask_config["SQLALCHEMY_ENGINE_OPTIONS"]
    assert isinstance(engine_options, dict)
    assert engine_options["pool_pre_ping"] is True
    assert engine_options["pool_size"] == 8
    assert engine_options["max_overflow"] == 12
    assert engine_options["connect_args"] == {"connect_timeout": 3}


def test_check_db_connection_succeeds_for_sqlite_test_db(app: Flask) -> None:
    ok, error = check_db_connection(app)
    assert ok is True
    assert error is None


def test_check_db_connection_hides_credentials_on_failure(
    app: Flask,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def _fail_connect() -> None:
        raise OperationalError("SELECT 1", {}, Exception("password=topsecret"))

    with app.app_context():
        monkeypatch.setattr(db.engine, "connect", _fail_connect)
        ok, error = check_db_connection()

    assert ok is False
    assert error == "Database connection failed."
    assert "topsecret" not in (error or "")
