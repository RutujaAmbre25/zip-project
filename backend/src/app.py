"""Flask application factory for the StitchEase backend."""

from __future__ import annotations

from collections.abc import Mapping

from flask import Flask
from werkzeug.middleware.proxy_fix import ProxyFix

from src.common.logging import configure_logging, get_logger
from src.config import Settings, load_settings
from src.database import init_db
from src.middleware import register_middleware
from src.routes import register_routes


def create_app(
    config_overrides: Mapping[str, str] | None = None,
    *,
    settings: Settings | None = None,
    load_dotenv_file: bool = True,
) -> Flask:
    """Construct and configure the Flask application instance.

    Safe to import and call inside automated tests without starting a server.
    """
    resolved_settings = settings or load_settings(
        overrides=config_overrides,
        load_dotenv_file=load_dotenv_file,
    )

    configure_logging(
        level=resolved_settings.log_level,
        log_format=resolved_settings.log_format,
    )
    logger = get_logger("app")

    app = Flask(__name__)
    if resolved_settings.app_env in {"staging", "production"}:
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)  # type: ignore[method-assign]
    app.config.from_mapping(resolved_settings.to_flask_config())
    app.config["SETTINGS"] = resolved_settings

    init_db(app)
    register_middleware(app, resolved_settings)
    register_routes(app, resolved_settings)

    logger.info(
        "StitchEase backend application initialized.",
        extra={
            "environment": resolved_settings.app_env,
            "api_prefix": resolved_settings.api_prefix,
            "version": resolved_settings.app_version,
        },
    )
    return app
