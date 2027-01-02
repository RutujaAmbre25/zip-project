"""Tests for centralized runtime configuration loading and validation (MongoDB)."""

from __future__ import annotations

import pytest

from src.config import ConfigError, load_settings


def _clean_env(monkeypatch: pytest.MonkeyPatch) -> None:
    keys = (
        "APP_ENV",
        "APP_DEBUG",
        "APP_HOST",
        "PORT",
        "APP_PORT",
        "APP_VERSION",
        "API_PREFIX",
        "SECRET_KEY",
        "MONGODB_URI",
        "MONGO_URI",
        "MONGODB_DB_NAME",
        "MONGODB_MAX_POOL_SIZE",
        "MONGODB_MIN_POOL_SIZE",
        "MONGODB_CONNECT_TIMEOUT_SECONDS",
        "MONGODB_INIT_INDEXES",
        "DB_CONNECT_TIMEOUT_SECONDS",
        "LOG_LEVEL",
        "LOG_FORMAT",
        "CORS_ALLOWED_ORIGINS",
    )
    for key in keys:
        monkeypatch.delenv(key, raising=False)


def test_missing_mongodb_uri_raises(monkeypatch: pytest.MonkeyPatch) -> None:
    _clean_env(monkeypatch)
    with pytest.raises(ConfigError, match="MONGODB_URI is required"):
        load_settings(load_dotenv_file=False)


def test_mongodb_uri_and_legacy_alias_supported(monkeypatch: pytest.MonkeyPatch) -> None:
    _clean_env(monkeypatch)
    settings = load_settings(
        overrides={"MONGODB_URI": "mongodb://localhost:27017/my_atelier"},
        load_dotenv_file=False,
    )
    assert settings.mongodb_uri == "mongodb://localhost:27017/my_atelier"
    assert settings.mongodb_db_name == "my_atelier"
    assert settings.api_prefix == "/api/v1"
    assert settings.port == 5000

    alias_settings = load_settings(
        overrides={"MONGO_URI": "mongodb+srv://user:pass@cluster.mongodb.net/"},
        load_dotenv_file=False,
    )
    assert alias_settings.mongodb_uri == "mongodb+srv://user:pass@cluster.mongodb.net/"
    assert alias_settings.mongodb_db_name == "stitchease"


def test_unsupported_mongodb_scheme_raises(monkeypatch: pytest.MonkeyPatch) -> None:
    _clean_env(monkeypatch)
    with pytest.raises(ConfigError, match="Unsupported MONGODB_URI scheme"):
        load_settings(
            overrides={"MONGODB_URI": "postgresql://user:pass@localhost:5432/db"},
            load_dotenv_file=False,
        )


def test_production_rejects_placeholder_secret(monkeypatch: pytest.MonkeyPatch) -> None:
    _clean_env(monkeypatch)
    with pytest.raises(ConfigError, match="SECRET_KEY"):
        load_settings(
            overrides={
                "APP_ENV": "production",
                "APP_DEBUG": "false",
                "SECRET_KEY": "change-me",
                "MONGODB_URI": "mongodb+srv://user:pass@cluster.mongodb.net/prod",
            },
            load_dotenv_file=False,
        )


def test_production_rejects_debug_enabled(monkeypatch: pytest.MonkeyPatch) -> None:
    _clean_env(monkeypatch)
    with pytest.raises(ConfigError, match="APP_DEBUG"):
        load_settings(
            overrides={
                "APP_ENV": "production",
                "APP_DEBUG": "true",
                "SECRET_KEY": "a-very-strong-production-secret-value",
                "MONGODB_URI": "mongodb+srv://user:pass@cluster.mongodb.net/prod",
            },
            load_dotenv_file=False,
        )


def test_production_defaults_to_json_logs(monkeypatch: pytest.MonkeyPatch) -> None:
    _clean_env(monkeypatch)
    settings = load_settings(
        overrides={
            "APP_ENV": "production",
            "SECRET_KEY": "a-very-strong-production-secret-value",
            "MONGODB_URI": "mongodb+srv://user:pass@cluster.mongodb.net/prod",
        },
        load_dotenv_file=False,
    )
    assert settings.debug is False
    assert settings.log_format == "json"


def test_invalid_port_prefix_pool_and_log_level_raise(monkeypatch: pytest.MonkeyPatch) -> None:
    _clean_env(monkeypatch)
    base = {"MONGODB_URI": "mongodb://localhost:27017/stitchease"}

    with pytest.raises(ConfigError, match="APP_PORT"):
        load_settings(overrides={**base, "APP_PORT": "99999"}, load_dotenv_file=False)

    with pytest.raises(ConfigError, match="API_PREFIX"):
        load_settings(overrides={**base, "API_PREFIX": "api/v1/"}, load_dotenv_file=False)

    with pytest.raises(ConfigError, match="LOG_LEVEL"):
        load_settings(overrides={**base, "LOG_LEVEL": "VERBOSE"}, load_dotenv_file=False)

    with pytest.raises(ConfigError, match="MONGODB_MIN_POOL_SIZE"):
        load_settings(
            overrides={**base, "MONGODB_MIN_POOL_SIZE": "10", "MONGODB_MAX_POOL_SIZE": "5"},
            load_dotenv_file=False,
        )


def test_render_port_precedence_and_production_default_host(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _clean_env(monkeypatch)
    settings = load_settings(
        overrides={
            "APP_ENV": "production",
            "SECRET_KEY": "a-very-strong-production-secret-value",
            "MONGODB_URI": "mongodb+srv://user:pass@cluster.mongodb.net/prod",
            "APP_PORT": "5000",
            "PORT": "10000",
        },
        load_dotenv_file=False,
    )
    assert settings.host == "0.0.0.0"
    assert settings.port == 10000

    with pytest.raises(ConfigError, match="PORT"):
        load_settings(
            overrides={
                "MONGODB_URI": "mongodb://localhost:27017/stitchease",
                "PORT": "not-a-number",
            },
            load_dotenv_file=False,
        )
