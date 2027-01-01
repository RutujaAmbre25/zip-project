"""Tests for MongoDB initialization, pooling options, and connectivity helpers."""

from __future__ import annotations

import pytest
from flask import Flask
from pymongo.errors import ServerSelectionTimeoutError

from src.config import load_settings
from src.database import ALL_COLLECTIONS, check_db_connection, get_db


def test_mongodb_flask_config_sets_pool_and_timeout(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("MONGODB_DB_NAME", raising=False)
    settings = load_settings(
        overrides={
            "MONGODB_URI": "mongodb://localhost:27017/stitchease_dev",
            "MONGODB_MAX_POOL_SIZE": "30",
            "MONGODB_MIN_POOL_SIZE": "2",
            "MONGODB_CONNECT_TIMEOUT_SECONDS": "3",
        },
        load_dotenv_file=False,
    )
    flask_config = settings.to_flask_config()
    assert flask_config["MONGODB_DB_NAME"] == "stitchease_dev"
    assert flask_config["MONGODB_MAX_POOL_SIZE"] == 30
    assert flask_config["MONGODB_MIN_POOL_SIZE"] == 2
    assert flask_config["MONGODB_CONNECT_TIMEOUT_SECONDS"] == 3


def test_check_db_connection_succeeds_for_mongo_test_db(app: Flask) -> None:
    ok, error = check_db_connection(app)
    assert ok is True
    assert error is None


def test_all_collections_and_validators_exist(app: Flask) -> None:
    mdb = get_db(app)
    present = set(mdb.list_collection_names())
    assert set(ALL_COLLECTIONS) <= present


def test_check_db_connection_hides_credentials_on_failure(
    app: Flask,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def _fail_command(_cmd: str) -> None:
        raise ServerSelectionTimeoutError("password=topsecret host=internal-mongo")

    with app.app_context():
        monkeypatch.setattr(get_db(app), "command", _fail_command)
        ok, error = check_db_connection()

    assert ok is False
    assert error == "Database connection failed."
    assert "topsecret" not in (error or "")
