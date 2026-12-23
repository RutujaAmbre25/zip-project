"""Central route registration for foundation and future business modules."""

from __future__ import annotations

from flask import Blueprint, Flask

from src.config import Settings
from src.routes.health import health_bp


def register_routes(app: Flask, settings: Settings) -> None:
    """Register foundation endpoints and mount the API blueprint prefix.

    Future business modules should expose a Flask Blueprint from
    `src/modules/<module_name>/routes.py` and be registered on `api_bp` below.
    """
    app.register_blueprint(health_bp)

    api_bp = Blueprint("api", __name__, url_prefix=settings.api_prefix)
    # Example for future modules:
    # from src.modules.customers.routes import customers_bp
    # api_bp.register_blueprint(customers_bp)
    app.register_blueprint(api_bp)
