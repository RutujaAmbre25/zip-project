"""Local development server bootstrap with startup checks and graceful shutdown."""

from __future__ import annotations

import signal
import sys
from types import FrameType

from src.app import create_app
from src.common.logging import get_logger
from src.config import ConfigError, Settings
from src.database import check_db_connection, close_db_connections


def main() -> int:
    """Initialize configuration, verify startup state, and run the Flask server."""
    try:
        app = create_app()
    except ConfigError as exc:
        print(f"Configuration error: {exc}", file=sys.stderr)
        return 1

    settings: Settings = app.config["SETTINGS"]
    logger = get_logger("server")

    def _handle_shutdown(signum: int, _frame: FrameType | None) -> None:
        logger.info("Shutdown signal received.", extra={"signal": signum})
        close_db_connections(app)
        raise SystemExit(0)

    signal.signal(signal.SIGINT, _handle_shutdown)
    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, _handle_shutdown)

    db_ok, db_error = check_db_connection(app)
    if db_ok:
        logger.info("Database connection verified on startup.")
    else:
        logger.warning(
            "Starting without an active database connection; /health/ready will report 503.",
            extra={"reason": db_error},
        )

    logger.info(
        "Starting StitchEase backend server on http://%s:%s (env=%s)",
        settings.host,
        settings.port,
        settings.app_env,
    )
    try:
        app.run(
            host=settings.host,
            port=settings.port,
            debug=settings.debug,
            use_reloader=settings.debug,
        )
    finally:
        close_db_connections(app)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
