# Architecture & Foundation Decisions

## DEC-001: Python Flask Modular Monolith for Backend

- **Date:** 2026-12-19
- **Context:** Root `package.json` contains an unused `express` dependency from the AI Studio starter template (`react-example`), while `public/assets/aistudio/StitchEase_Production_Architecture__1__930a1f66.pdf` explicitly specifies building StitchEase as a **Python Flask modular monolith with PostgreSQL**.
- **Decision:** Implement `backend/` using Python 3.12 + Flask 3.1+ + SQLAlchemy 2.x + Flask-Migrate (Alembic) + `psycopg` v3. Leave the root React 19 + Vite frontend untouched.
- **Consequences:** Matches the documented production architecture while preserving existing frontend code.

## DEC-002: Python 3.12 Virtualenv on Windows

- **Date:** 2026-12-19
- **Context:** The workstation has both Python 3.14 (`3.14t` free-threaded default launcher) and Python 3.12.6 installed.
- **Decision:** Create `backend/.venv` with Python 3.12.6 for reliable prebuilt binary wheels (`psycopg-binary`, `mypy`, `ruff`) and predictable runtime compatibility.

## DEC-003: API Prefix, Response Envelope, and Correlation ID

- **Date:** 2026-12-19
- **Context:** No `docs/API_CONTRACT.md` existed in the repository prior to this phase.
- **Decision:**
  - Mount future business module blueprints under `/api/v1` (`API_PREFIX`).
  - Keep liveness and readiness probes at `GET /health` and `GET /health/ready`.
  - Use a uniform JSON envelope: `{ "success": true, "data": ..., "meta": { "request_id": "..." } }` for success and `{ "success": false, "error": { "code", "message", "details" }, "meta": { "request_id": "..." } }` for errors.
  - Propagate or generate `X-Request-ID` on every request and attach it to logs and responses.

## DEC-004: Deferred Infrastructure & Business Modules

- **Date:** 2026-12-19
- **Decision:** Do not install or wire Redis/Celery, private object storage clients, payment gateways, or any domain models/tables during the foundation phase. Introduce each dependency only when its corresponding module is requested.

## DEC-005: CORS for Local Frontend Integration

- **Date:** 2026-12-19
- **Decision:** Implement lightweight configurable CORS handling in `src/middleware/request_context.py` allowing `http://localhost:3000` and `http://127.0.0.1:3000` by default to match Vite's configured dev port in root `package.json`, avoiding an extra dependency.
