"""Tests for centralized runtime configuration loading and validation."""

from __future__ import annotations

import pytest

from src.config import ConfigError, load_settings


def _clean_env(monkeypatch: pytest.MonkeyPatch) -> None:
    keys = (
        "APP_ENV",
        "APP_DEBUG",
        "APP_HOST",
        "APP_PORT",
        "APP_VERSION",
        "API_PREFIX",
        "SECRET_KEY",
        "DATABASE_URL",
        "DB_POOL_SIZE",
        "DB_MAX_OVERFLOW",
        "DB_CONNECT_TIMEOUT_SECONDS",
        "LOG_LEVEL",
        "LOG_FORMAT",
        "CORS_ALLOWED_ORIGINS",
    )
    for key in keys:
        monkeypatch.delenv(key, raising=False)


def test_missing_database_url_raises(monkeypatch: pytest.MonkeyPatch) -> None:
    _clean_env(monkeypatch)
    with pytest.raises(ConfigError, match="DATABASE_URL is required"):
        load_settings(load_dotenv_file=False)


def test_postgresql_scheme_normalized_to_psycopg(monkeypatch: pytest.MonkeyPatch) -> None:
    _clean_env(monkeypatch)
    settings = load_settings(
        overrides={"DATABASE_URL": "postgresql://user:pass@localhost:5432/stitchease"},
        load_dotenv_file=False,
    )
    assert settings.database_url == "postgresql+psycopg://user:pass@localhost:5432/stitchease"
    assert settings.api_prefix == "/api/v1"
    assert settings.port == 5000


def test_unsupported_database_scheme_raises(monkeypatch: pytest.MonkeyPatch) -> None:
    _clean_env(monkeypatch)
    with pytest.raises(ConfigError, match="Unsupported DATABASE_URL scheme"):
        load_settings(
            overrides={"DATABASE_URL": "mysql://user:pass@localhost:3306/db"},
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
                "DATABASE_URL": "postgresql+psycopg://user:pass@db:5432/prod",
            },
            load_dotenv_file=False,
        )


def test_production_rejects_debug_and_sqlite(monkeypatch: pytest.MonkeyPatch) -> None:
    _clean_env(monkeypatch)
    with pytest.raises(ConfigError, match="APP_DEBUG"):
        load_settings(
            overrides={
                "APP_ENV": "production",
                "APP_DEBUG": "true",
                "SECRET_KEY": "a-very-strong-production-secret-value",
                "DATABASE_URL": "postgresql+psycopg://user:pass@db:5432/prod",
            },
            load_dotenv_file=False,
        )

    with pytest.raises(ConfigError, match="SQLite"):
        load_settings(
            overrides={
                "APP_ENV": "production",
                "APP_DEBUG": "false",
                "SECRET_KEY": "a-very-strong-production-secret-value",
                "DATABASE_URL": "sqlite:///:memory:",
            },
            load_dotenv_file=False,
        )


def test_production_defaults_to_json_logs(monkeypatch: pytest.MonkeyPatch) -> None:
    _clean_env(monkeypatch)
    settings = load_settings(
        overrides={
            "APP_ENV": "production",
            "SECRET_KEY": "a-very-strong-production-secret-value",
            "DATABASE_URL": "postgresql+psycopg://user:pass@db:5432/prod",
        },
        load_dotenv_file=False,
    )
    assert settings.debug is False
    assert settings.log_format == "json"


def test_invalid_port_prefix_and_log_level_raise(monkeypatch: pytest.MonkeyPatch) -> None:
    _clean_env(monkeypatch)
    base = {"DATABASE_URL": "sqlite:///:memory:"}

    with pytest.raises(ConfigError, match="APP_PORT"):
        load_settings(overrides={**base, "APP_PORT": "99999"}, load_dotenv_file=False)

    with pytest.raises(ConfigError, match="API_PREFIX"):
        load_settings(overrides={**base, "API_PREFIX": "api/v1/"}, load_dotenv_file=False)

    with pytest.raises(ConfigError, match="LOG_LEVEL"):
        load_settings(overrides={**base, "LOG_LEVEL": "VERBOSE"}, load_dotenv_file=False)
