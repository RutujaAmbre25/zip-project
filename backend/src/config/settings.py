"""Centralized runtime configuration and environment validation."""

from __future__ import annotations

import os
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlparse

from dotenv import load_dotenv

VALID_ENVIRONMENTS = frozenset({"development", "testing", "staging", "production"})
VALID_LOG_LEVELS = frozenset({"DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"})
VALID_LOG_FORMATS = frozenset({"text", "json"})
SUPPORTED_DB_SCHEMES = frozenset({"postgresql", "postgresql+psycopg", "sqlite"})
DEFAULT_DEV_SECRET = "dev-insecure-local-secret-do-not-use-in-prod"
PLACEHOLDER_SECRETS = frozenset(
    {
        "change-me",
        "dev-insecure-change-me-before-production",
        "your-secret-key",
        "secret",
    }
)
BACKEND_ROOT = Path(__file__).resolve().parents[2]


class ConfigError(ValueError):
    """Raised when required backend configuration is missing or invalid."""


@dataclass(frozen=True, slots=True)
class Settings:
    """Validated runtime settings for the Flask application."""

    app_env: str
    debug: bool
    host: str
    port: int
    app_version: str
    api_prefix: str
    secret_key: str
    database_url: str
    db_pool_size: int
    db_max_overflow: int
    db_connect_timeout_seconds: int
    log_level: str
    log_format: str
    cors_allowed_origins: tuple[str, ...]
    session_ttl_hours: int
    session_cookie_name: str
    session_cookie_secure: bool
    invite_ttl_hours: int
    reset_ttl_minutes: int
    auth_rate_limit_max: int
    auth_rate_limit_window_seconds: int

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"

    @property
    def is_testing(self) -> bool:
        return self.app_env == "testing"

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite:")

    def to_flask_config(self) -> dict[str, object]:
        """Convert validated settings into Flask configuration keys."""
        engine_options: dict[str, object] = {"pool_pre_ping": True}
        if not self.is_sqlite:
            engine_options.update(
                {
                    "pool_size": self.db_pool_size,
                    "max_overflow": self.db_max_overflow,
                    "connect_args": {"connect_timeout": self.db_connect_timeout_seconds},
                }
            )
        return {
            "ENV": self.app_env,
            "DEBUG": self.debug,
            "TESTING": self.is_testing,
            "SECRET_KEY": self.secret_key,
            "SQLALCHEMY_DATABASE_URI": self.database_url,
            "SQLALCHEMY_TRACK_MODIFICATIONS": False,
            "SQLALCHEMY_ENGINE_OPTIONS": engine_options,
        }


def _parse_bool(value: str | None, default: bool, name: str) -> bool:
    if value is None or value.strip() == "":
        return default
    normalized = value.strip().lower()
    if normalized in {"1", "true", "yes", "on"}:
        return True
    if normalized in {"0", "false", "no", "off"}:
        return False
    raise ConfigError(f"Invalid boolean value for {name}: {value!r}.")


def _parse_int(value: str | None, default: int, name: str, *, minimum: int, maximum: int) -> int:
    if value is None or value.strip() == "":
        return default
    try:
        parsed = int(value.strip())
    except ValueError as exc:
        raise ConfigError(f"Invalid integer value for {name}: {value!r}.") from exc
    if parsed < minimum or parsed > maximum:
        raise ConfigError(f"{name} must be between {minimum} and {maximum}; got {parsed}.")
    return parsed


def _parse_origins(value: str | None) -> tuple[str, ...]:
    if value is None or value.strip() == "":
        return ("http://localhost:3000", "http://127.0.0.1:3000")
    origins = tuple(origin.strip().rstrip("/") for origin in value.split(",") if origin.strip())
    return origins


def _normalize_and_validate_db_url(raw_url: str | None, app_env: str) -> str:
    if raw_url is None or raw_url.strip() == "":
        raise ConfigError(
            "DATABASE_URL is required. Set it in backend/.env or the process environment "
            "(for example: postgresql+psycopg://postgres:postgres@localhost:5432/stitchease_dev)."
        )
    url = raw_url.strip()
    parsed = urlparse(url)
    scheme = parsed.scheme.lower()
    if scheme not in SUPPORTED_DB_SCHEMES:
        supported = ", ".join(sorted(SUPPORTED_DB_SCHEMES))
        raise ConfigError(
            f"Unsupported DATABASE_URL scheme {scheme!r}. Supported schemes: {supported}."
        )
    if scheme == "postgresql":
        url = "postgresql+psycopg://" + url.removeprefix("postgresql://")
    if app_env == "production" and scheme == "sqlite":
        raise ConfigError("SQLite DATABASE_URL is not allowed when APP_ENV=production.")
    return url


def load_settings(
    overrides: Mapping[str, str] | None = None,
    *,
    env_file: Path | None = None,
    load_dotenv_file: bool = True,
) -> Settings:
    """Load and validate backend configuration from environment variables."""
    if load_dotenv_file:
        dotenv_path = env_file if env_file is not None else BACKEND_ROOT / ".env"
        if dotenv_path.is_file():
            load_dotenv(dotenv_path=dotenv_path, override=False)

    env: dict[str, str] = dict(os.environ)
    if overrides:
        env.update(overrides)

    app_env = env.get("APP_ENV", "development").strip().lower()
    if app_env not in VALID_ENVIRONMENTS:
        allowed = ", ".join(sorted(VALID_ENVIRONMENTS))
        raise ConfigError(f"Invalid APP_ENV {app_env!r}. Must be one of: {allowed}.")

    default_debug = app_env == "development"
    debug = _parse_bool(env.get("APP_DEBUG"), default_debug, "APP_DEBUG")
    if app_env == "production" and debug:
        raise ConfigError("APP_DEBUG must be false when APP_ENV=production.")

    host = env.get("APP_HOST", "127.0.0.1").strip() or "127.0.0.1"
    port = _parse_int(env.get("APP_PORT"), 5000, "APP_PORT", minimum=1, maximum=65535)
    app_version = env.get("APP_VERSION", "0.1.0").strip() or "0.1.0"

    api_prefix = env.get("API_PREFIX", "/api/v1").strip()
    if not api_prefix.startswith("/") or api_prefix == "/" or api_prefix.endswith("/"):
        raise ConfigError(
            f"API_PREFIX must start with '/' and must not end with '/'; got {api_prefix!r}."
        )

    raw_secret = env.get("SECRET_KEY", "").strip()
    if app_env in {"staging", "production"}:
        if not raw_secret or raw_secret.lower() in PLACEHOLDER_SECRETS:
            raise ConfigError(
                f"A strong non-placeholder SECRET_KEY is required when APP_ENV={app_env}."
            )
        secret_key = raw_secret
    else:
        secret_key = raw_secret or DEFAULT_DEV_SECRET

    database_url = _normalize_and_validate_db_url(env.get("DATABASE_URL"), app_env)
    db_pool_size = _parse_int(env.get("DB_POOL_SIZE"), 5, "DB_POOL_SIZE", minimum=1, maximum=100)
    db_max_overflow = _parse_int(
        env.get("DB_MAX_OVERFLOW"), 10, "DB_MAX_OVERFLOW", minimum=0, maximum=200
    )
    db_connect_timeout_seconds = _parse_int(
        env.get("DB_CONNECT_TIMEOUT_SECONDS"),
        5,
        "DB_CONNECT_TIMEOUT_SECONDS",
        minimum=1,
        maximum=60,
    )

    log_level = env.get("LOG_LEVEL", "INFO").strip().upper()
    if log_level not in VALID_LOG_LEVELS:
        allowed_levels = ", ".join(sorted(VALID_LOG_LEVELS))
        raise ConfigError(f"Invalid LOG_LEVEL {log_level!r}. Must be one of: {allowed_levels}.")

    default_format = "json" if app_env in {"staging", "production"} else "text"
    log_format = env.get("LOG_FORMAT", default_format).strip().lower()
    if log_format not in VALID_LOG_FORMATS:
        allowed_formats = ", ".join(sorted(VALID_LOG_FORMATS))
        raise ConfigError(f"Invalid LOG_FORMAT {log_format!r}. Must be one of: {allowed_formats}.")

    cors_allowed_origins = _parse_origins(env.get("CORS_ALLOWED_ORIGINS"))

    session_ttl_hours = _parse_int(
        env.get("SESSION_TTL_HOURS"), 24, "SESSION_TTL_HOURS", minimum=1, maximum=720
    )
    session_cookie_name = env.get("SESSION_COOKIE_NAME", "stitchease_session").strip()
    if not session_cookie_name:
        session_cookie_name = "stitchease_session"
    session_cookie_secure = _parse_bool(
        env.get("SESSION_COOKIE_SECURE"),
        app_env in {"staging", "production"},
        "SESSION_COOKIE_SECURE",
    )
    invite_ttl_hours = _parse_int(
        env.get("INVITE_TTL_HOURS"), 72, "INVITE_TTL_HOURS", minimum=1, maximum=720
    )
    reset_ttl_minutes = _parse_int(
        env.get("RESET_TTL_MINUTES"), 30, "RESET_TTL_MINUTES", minimum=5, maximum=240
    )
    auth_rate_limit_max = _parse_int(
        env.get("AUTH_RATE_LIMIT_MAX"), 10, "AUTH_RATE_LIMIT_MAX", minimum=1, maximum=1000
    )
    auth_rate_limit_window_seconds = _parse_int(
        env.get("AUTH_RATE_LIMIT_WINDOW_SECONDS"),
        60,
        "AUTH_RATE_LIMIT_WINDOW_SECONDS",
        minimum=1,
        maximum=3600,
    )

    return Settings(
        app_env=app_env,
        debug=debug,
        host=host,
        port=port,
        app_version=app_version,
        api_prefix=api_prefix,
        secret_key=secret_key,
        database_url=database_url,
        db_pool_size=db_pool_size,
        db_max_overflow=db_max_overflow,
        db_connect_timeout_seconds=db_connect_timeout_seconds,
        log_level=log_level,
        log_format=log_format,
        cors_allowed_origins=cors_allowed_origins,
        session_ttl_hours=session_ttl_hours,
        session_cookie_name=session_cookie_name,
        session_cookie_secure=session_cookie_secure,
        invite_ttl_hours=invite_ttl_hours,
        reset_ttl_minutes=reset_ttl_minutes,
        auth_rate_limit_max=auth_rate_limit_max,
        auth_rate_limit_window_seconds=auth_rate_limit_window_seconds,
    )
