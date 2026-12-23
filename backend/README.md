# StitchEase Backend Foundation

Modular monolith backend foundation for **StitchEase**, built with Python, Flask, and PostgreSQL (SQLAlchemy + Flask-Migrate/Alembic).

> **Scope notice:** This phase implements only shared backend infrastructure. Business modules (authentication, tenants, customers, measurements, orders, employees, inventory, payments, deliveries, notifications, and reports) are intentionally deferred and will be added module by module.

## Technology Stack

- **Language & Runtime:** Python 3.12+
- **Web Framework:** Flask 3.1+ (application factory pattern)
- **Database / ORM:** PostgreSQL with SQLAlchemy 2.x, `psycopg` v3, and Flask-Migrate (Alembic)
- **Configuration:** `python-dotenv` + validated typed dataclass (`Settings`)
- **Testing:** `pytest` (isolated in-memory SQLite for foundation tests)
- **Lint / Format / Type Check:** `ruff` and `mypy`

## Directory Structure

```text
backend/
  src/
    config/          # Centralized environment loading and validation
    database/        # Shared SQLAlchemy engine, connectivity check, migration hook
    common/          # AppError hierarchy, response envelopes, logging setup
    middleware/      # Request ID correlation, CORS, timing logs, error handlers
    routes/          # Central route registration + /health and /health/ready
    modules/         # Convention target for future business modules (empty)
    app.py           # Importable Flask application factory: create_app()
    server.py        # Local server bootstrap with startup checks and graceful shutdown
  migrations/        # Alembic/Flask-Migrate infrastructure (no business revisions yet)
  tests/
    conftest.py      # Shared isolated pytest fixtures
    foundation/      # Foundation test suite
  .env.example       # Example local environment variables
  pyproject.toml     # Project metadata, pytest, ruff, and mypy configuration
  requirements.txt   # Runtime dependencies
  requirements-dev.txt # Runtime + development/test dependencies
```

## Prerequisites

- Python **3.12+**
- PostgreSQL **14+** (required for live database connectivity, `/health/ready`, and migrations)

> **Current local environment note:** PostgreSQL is not currently installed in this development workspace. The backend boots and serves `/health` cleanly, while `/health/ready` reports `503 SERVICE_UNAVAILABLE` until a running PostgreSQL instance is configured in `DATABASE_URL`.

## Installation

From the `backend/` directory on Windows PowerShell:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
```

On macOS / Linux:

```bash
python3.12 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -r requirements-dev.txt
```

## Configuration

Copy `.env.example` to `.env` and fill in your local values:

```powershell
Copy-Item .env.example .env
```

Required settings:

- `DATABASE_URL`: PostgreSQL connection string (`postgresql+psycopg://<user>:<password>@<host>:<port>/<dbname>`). Plain `postgresql://` URLs are normalized automatically to `postgresql+psycopg://`. SQLite is rejected when `APP_ENV=production`.
- `SECRET_KEY`: Required non-placeholder value when `APP_ENV` is `staging` or `production`.

Key optional settings:

- `APP_ENV` (`development` | `testing` | `staging` | `production`, default `development`)
- `APP_DEBUG` (defaults to `true` in development, disallowed in production)
- `APP_HOST` (default `127.0.0.1`), `APP_PORT` (default `5000`)
- `API_PREFIX` (default `/api/v1`)
- `LOG_LEVEL` (default `INFO`), `LOG_FORMAT` (`text` or `json`)
- `CORS_ALLOWED_ORIGINS` (comma-separated, default `http://localhost:3000,http://127.0.0.1:3000`)

Missing or invalid settings fail fast during startup with a descriptive `ConfigError`.

## Running Locally

Start the development server (from `backend/`):

```powershell
.\.venv\Scripts\python.exe -m src.server
```

Or via Flask CLI:

```powershell
.\.venv\Scripts\flask.exe --app src.app:create_app run --host 127.0.0.1 --port 5000
```

Foundation endpoints:

- `GET /health` — liveness probe (`200 OK`, does not require DB connectivity)
- `GET /health/ready` — readiness probe (`200 OK` when PostgreSQL responds to `SELECT 1`, `503 Service Unavailable` otherwise)

### API Response Conventions

Success responses:

```json
{
  "success": true,
  "data": { "status": "ok" },
  "meta": { "request_id": "..." }
}
```

Error responses:

```json
{
  "success": false,
  "error": {
    "code": "NOT_FOUND",
    "message": "The requested URL was not found on the server.",
    "details": null
  },
  "meta": { "request_id": "..." }
}
```

Every response includes the `X-Request-ID` correlation header (propagated from the incoming request if provided, or generated automatically).

## Database & Migrations

SQLAlchemy and Flask-Migrate (Alembic) are initialized without any business tables or speculative revisions.

Once a PostgreSQL instance is running and `DATABASE_URL` is configured in `backend/.env`:

```powershell
# Check migration status
.\.venv\Scripts\flask.exe --app src.app:create_app db current

# Generate a migration after adding a module's SQLAlchemy models
.\.venv\Scripts\flask.exe --app src.app:create_app db migrate -m "describe change"

# Apply migrations
.\.venv\Scripts\flask.exe --app src.app:create_app db upgrade
```

> **Multi-tenant architecture rule:** Per the StitchEase Production Architecture, future tenant-owned tables must include a `tenant_id` column and enforce isolation in both the service layer and PostgreSQL Row-Level Security (RLS).

## Testing & Quality Checks

From `backend/`:

```powershell
# Run foundation tests
.\.venv\Scripts\pytest.exe -v

# Lint
.\.venv\Scripts\ruff.exe check src tests

# Format check
.\.venv\Scripts\ruff.exe format --check src tests

# Type check
.\.venv\Scripts\mypy.exe src tests
```

## Future Modules

Add each module under `src/modules/<module_name>/` following the project conventions:

```text
src/modules/<module_name>/
  routes.py       # Flask Blueprint
  controller.py   # Request parsing / response formatting (optional if thin)
  service.py      # Business rules and tenant-scoped orchestration
  repository.py   # SQLAlchemy data access
  models.py       # ORM models
  schemas.py      # Request/response validation
```

Register each module's blueprint on `api_bp` inside `src/routes/__init__.py` so it is mounted under `API_PREFIX` (`/api/v1`). Re-use `src/config`, `src/database.db`, `src/common.errors`, `src/common.responses`, and `src/common.logging` instead of duplicating infrastructure.
