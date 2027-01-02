"""Centralized runtime configuration and environment validation (MongoDB)."""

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
SUPPORTED_MONGO_SCHEMES = frozenset({"mongodb", "mongodb+srv"})
DEFAULT_DEV_SECRET = "dev-insecure-local-secret-do-not-use-in-prod"
DEFAULT_MONGODB_DB_NAME = "stitchease"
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
    """Validated runtime settings for the Flask + MongoDB application."""

    app_env: str
    debug: bool
    host: str
    port: int
    app_version: str
    api_prefix: str
    secret_key: str
    mongodb_uri: str
    mongodb_db_name: str
    mongodb_max_pool_size: int
    mongodb_min_pool_size: int
    db_connect_timeout_seconds: int
    mongodb_init_indexes: bool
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

    def to_flask_config(self) -> dict[str, object]:
        """Convert validated settings into Flask configuration keys."""
        return {
            "ENV": self.app_env,
            "DEBUG": self.debug,
            "TESTING": self.is_testing,
            "SECRET_KEY": self.secret_key,
            "MONGODB_URI": self.mongodb_uri,
            "MONGODB_DB_NAME": self.mongodb_db_name,
            "MONGODB_MAX_POOL_SIZE": self.mongodb_max_pool_size,
            "MONGODB_MIN_POOL_SIZE": self.mongodb_min_pool_size,
            "MONGODB_CONNECT_TIMEOUT_SECONDS": self.db_connect_timeout_seconds,
            "MONGODB_INIT_INDEXES": self.mongodb_init_indexes,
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


def _validate_mongodb_uri(raw_uri: str | None) -> tuple[str, str]:
    """Validate MongoDB URI and extract optional database name from URI path."""
    if raw_uri is None or raw_uri.strip() == "":
        raise ConfigError(
            "MONGODB_URI is required. Set it in backend/.env or the process environment "
            "(for example: mongodb://localhost:27017/stitchease)."
        )
    uri = raw_uri.strip()
    parsed = urlparse(uri)
    scheme = parsed.scheme.lower()
    if scheme not in SUPPORTED_MONGO_SCHEMES:
        supported = ", ".join(sorted(SUPPORTED_MONGO_SCHEMES))
        raise ConfigError(
            f"Unsupported MONGODB_URI scheme {scheme!r}. Supported schemes: {supported}."
        )
    path_db = parsed.path.lstrip("/").split("/")[0].strip() if parsed.path else ""
    return uri, path_db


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

    default_host = "0.0.0.0" if app_env in {"staging", "production"} else "127.0.0.1"
    host = env.get("APP_HOST", default_host).strip() or default_host
    port_env_name = "PORT" if env.get("PORT", "").strip() else "APP_PORT"
    port = _parse_int(env.get(port_env_name), 5000, port_env_name, minimum=1, maximum=65535)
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

    # Support canonical MONGODB_URI and legacy MONGO_URI alias.
    raw_mongo_uri = env.get("MONGODB_URI") or env.get("MONGO_URI")
    mongodb_uri, uri_db_name = _validate_mongodb_uri(raw_mongo_uri)
    mongodb_db_name = (
        env.get("MONGODB_DB_NAME", "").strip() or uri_db_name or DEFAULT_MONGODB_DB_NAME
    )
    mongodb_max_pool_size = _parse_int(
        env.get("MONGODB_MAX_POOL_SIZE"), 20, "MONGODB_MAX_POOL_SIZE", minimum=1, maximum=200
    )
    mongodb_min_pool_size = _parse_int(
        env.get("MONGODB_MIN_POOL_SIZE"), 1, "MONGODB_MIN_POOL_SIZE", minimum=0, maximum=100
    )
    if mongodb_min_pool_size > mongodb_max_pool_size:
        raise ConfigError("MONGODB_MIN_POOL_SIZE cannot exceed MONGODB_MAX_POOL_SIZE.")

    db_connect_timeout_seconds = _parse_int(
        env.get("MONGODB_CONNECT_TIMEOUT_SECONDS") or env.get("DB_CONNECT_TIMEOUT_SECONDS"),
        5,
        "MONGODB_CONNECT_TIMEOUT_SECONDS",
        minimum=1,
        maximum=60,
    )
    mongodb_init_indexes = _parse_bool(
        env.get("MONGODB_INIT_INDEXES"), True, "MONGODB_INIT_INDEXES"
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
        mongodb_uri=mongodb_uri,
        mongodb_db_name=mongodb_db_name,
        mongodb_max_pool_size=mongodb_max_pool_size,
        mongodb_min_pool_size=mongodb_min_pool_size,
        db_connect_timeout_seconds=db_connect_timeout_seconds,
        mongodb_init_indexes=mongodb_init_indexes,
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
