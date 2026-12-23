"""Shared SQLAlchemy and Alembic/Flask-Migrate infrastructure."""

from __future__ import annotations

from flask import Flask
from flask_migrate import Migrate
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from src.common.logging import get_logger

logger = get_logger("database")

db = SQLAlchemy()
migrate = Migrate()


def init_db(app: Flask) -> None:
    """Bind SQLAlchemy and Flask-Migrate to the Flask application."""
    db.init_app(app)
    migrate.init_app(app, db, directory="migrations")


def check_db_connection(app: Flask | None = None) -> tuple[bool, str | None]:
    """Verify database connectivity with a lightweight SELECT 1 query.

    Returns (is_connected, safe_error_message). Never exposes connection credentials.
    """
    try:
        if app is not None:
            with app.app_context(), db.engine.connect() as connection:
                connection.execute(text("SELECT 1"))
        else:
            with db.engine.connect() as connection:
                connection.execute(text("SELECT 1"))
        return True, None
    except SQLAlchemyError as exc:
        logger.warning(
            "Database connectivity check failed.",
            extra={"error_type": type(exc).__name__},
        )
        return False, "Database connection failed."
    except Exception as exc:
        logger.error(
            "Unexpected error during database connectivity check.",
            extra={"error_type": type(exc).__name__},
        )
        return False, "Database connection check encountered an unexpected error."


def close_db_connections(app: Flask) -> None:
    """Dispose the SQLAlchemy engine pool during graceful shutdown."""
    try:
        with app.app_context():
            db.session.remove()
            db.engine.dispose()
        logger.info("Database connection pool disposed.")
    except Exception as exc:
        logger.warning(
            "Failed to dispose database connection pool cleanly.",
            extra={"error_type": type(exc).__name__},
        )
