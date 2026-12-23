# PROJECT MEMORY

## Current State

- **Backend foundation status:** Complete (shared infrastructure verified; live PostgreSQL instance not yet installed locally)
- **Current implementation phase:** Backend Foundation complete — ready for module-by-module implementation
- **Selected backend stack:** Python 3.12 + Flask 3.1+ modular monolith + PostgreSQL (SQLAlchemy 2.x, Flask-Migrate/Alembic, `psycopg` v3)

## Completed

- Backend directory structure under `backend/` (`src/`, `migrations/`, `tests/`)
- Project metadata and dependency configuration (`pyproject.toml`, `requirements.txt`, `requirements-dev.txt`, `.venv/` on Python 3.12.6)
- Centralized environment configuration and validation (`src/config/settings.py`) plus `backend/.env.example`
- Flask application factory (`src/app.py`) separated from local server bootstrap and graceful shutdown (`src/server.py`)
- Shared database infrastructure (`src/database/db.py`) with pooling, `pool_pre_ping`, connectivity check, pool disposal, and Alembic/Flask-Migrate initialized (`backend/migrations/`, no business revisions)
- Shared error classes (`src/common/errors.py`), standard JSON response helpers (`src/common/responses.py`), and text/JSON configurable logging (`src/common/logging.py`)
- Request middleware (`src/middleware/request_context.py`) for `X-Request-ID` correlation, request timing logs, and CORS for local frontend origin (`http://localhost:3000`)
- Global error handlers (`src/middleware/error_handlers.py`) covering `AppError`, `HTTPException`, `OperationalError`, `SQLAlchemyError`, and unexpected exceptions
- Central route registration (`src/routes/__init__.py`) with `/api/v1` blueprint prefix and foundation endpoints `GET /health` and `GET /health/ready`
- Isolated foundation test suite (`backend/tests/foundation/`, 22 passing tests), verified `ruff` lint/format, `mypy` type checking, and live HTTP smoke test
- Backend documentation (`backend/README.md`) and foundation docs (`docs/DECISIONS.md`, `docs/TODO.md`, `docs/CHANGELOG.md`)

## In Progress

- None (foundation scope is complete and stopped per phase boundary)

## Important Decisions

- Followed `public/assets/aistudio/StitchEase_Production_Architecture__1__930a1f66.pdf` by implementing the backend as a **Python Flask modular monolith with PostgreSQL**, rather than the unused `express` package left by the AI Studio starter template in root `package.json`.
- Pinned the backend virtualenv to **Python 3.12.6** (avoiding Python 3.14 free-threaded `3.14t` ABI surprises on Windows).
- Preserved the existing **React 19 + Vite + TypeScript + Tailwind CSS** frontend untouched (`src/`), exposing CORS for `http://localhost:3000` / `http://127.0.0.1:3000`.
- Standardized API responses as `{ "success", "data" | "error", "meta": { "request_id" } }`, with future business modules mounted under `/api/v1`.
- Deferred Redis/Celery workers, object storage, and all business tables/modules until requested individually.

## Important Constraints

- Do not modify the frontend unless explicitly requested or strictly required for integration.
- Every future tenant-owned table must include `tenant_id` and enforce isolation in both the service layer and PostgreSQL Row-Level Security (RLS).
- Do not trust client-supplied tenant IDs as authorization proof.
- Avoid logging secrets, database credentials, passwords, or sensitive customer measurement data.
- On Windows PowerShell, use `npm.cmd` instead of `npm` (execution policy blocks `npm.ps1`), and invoke backend tools from `backend\.venv\Scripts\`.

## Known Issues

- **No local PostgreSQL server available:** Neither `psql`, a PostgreSQL service, nor Docker is installed in this environment. `/health` returns `200 OK`, while `/health/ready` returns `503 SERVICE_UNAVAILABLE` until a PostgreSQL instance is provisioned and `backend/.env` is configured with a reachable `DATABASE_URL`.
- **Missing pre-existing `/docs/` directory:** Source architecture and PRD documents were found only as PDFs under `public/assets/aistudio/`.

## Next Actions

- Provision or connect a PostgreSQL development instance, create `backend/.env` from `backend/.env.example`, and verify `GET /health/ready` returns `200 OK` and `flask db current` succeeds.
- Begin individual business module implementation only when explicitly requested. Per the Production Architecture PDF Section 13, recommended starting modules are: **tenant isolation & auth/RBAC foundation**, followed by **customers**, **measurements**, and **orders**.

## Important Files

- `backend/src/app.py` — Importable Flask app factory `create_app()`
- `backend/src/server.py` — Local server entry point with startup DB probe and shutdown hook
- `backend/src/config/settings.py` — Validated runtime `Settings` loader
- `backend/src/database/db.py` — Shared SQLAlchemy `db`, Flask-Migrate `migrate`, connectivity & disposal helpers
- `backend/src/common/errors.py` — Shared `AppError` hierarchy
- `backend/src/common/responses.py` — Standard `success_response` / `error_response` builders
- `backend/src/common/logging.py` — Configurable text/JSON logger with `request_id`
- `backend/src/middleware/request_context.py` — `X-Request-ID`, CORS, request timing logs
- `backend/src/middleware/error_handlers.py` — Centralized exception-to-JSON handlers
- `backend/src/routes/__init__.py` — Central route registration and `/api/v1` blueprint mount
- `backend/src/routes/health.py` — `GET /health` and `GET /health/ready`
- `backend/README.md` — Setup, configuration, database, testing, and module conventions
