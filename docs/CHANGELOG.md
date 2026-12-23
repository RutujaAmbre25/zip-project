# Changelog

## [Unreleased]

### Added — Backend Foundation (2026-12-19)

- Created `backend/` Python 3.12 + Flask 3.1+ modular monolith foundation aligned with the StitchEase Production Architecture PDF.
- Added validated environment configuration (`src/config/settings.py`) and `backend/.env.example`.
- Added Flask application factory (`src/app.py`) and local server entry point (`src/server.py`) with startup DB probe and graceful pool disposal.
- Added PostgreSQL database infrastructure (`src/database/db.py`) using SQLAlchemy 2.x, `psycopg` v3, and initialized Flask-Migrate/Alembic (`backend/migrations/`) with zero business schemas or migrations.
- Added shared `AppError` hierarchy, standardized JSON response envelopes, configurable text/JSON logging, `X-Request-ID` correlation, CORS middleware, and global error handlers.
- Added central route registration (`src/routes/__init__.py`) with `/api/v1` blueprint prefix and `GET /health` + `GET /health/ready` endpoints.
- Added 22 isolated foundation tests under `backend/tests/foundation/` with passing `pytest`, `ruff`, and `mypy` verification.
- Added `backend/README.md`, `docs/MEMORY.md`, `docs/DECISIONS.md`, `docs/TODO.md`, and `docs/CHANGELOG.md`.
