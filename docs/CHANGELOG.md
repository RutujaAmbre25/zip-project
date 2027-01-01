# Changelog

## [Unreleased]

### Added — Module 2: Customers & Versioned Measurements (2026-12-26)

- Added Alembic migration `0002_module2_customers_measurements.py` creating `customers` and immutable `measurement_versions` with conditional PostgreSQL Row-Level Security policies and exact `Numeric(7, 2)` measurement precision.
- Added `view_customers` permission for `Owner`, `Manager`, and `Designer` in `backend/src/modules/auth/permissions.py` (keeping `Worker` and `Cashier` denied general access per PRD Section 15).
- Implemented `backend/src/modules/customers/` with 9 `/api/v1` endpoints: list/search/filter, create with duplicate warning & `forceDuplicate` override, detail, update, archive/restore, measurement history, record immutable measurement version, and specific version fetch.
- Integrated Module 1 `record_audit_event()` without logging raw personal measurement values (PRD Section 18.1).
- Added `src/api/customers.ts` and connected `src/pages/CustomersView.tsx` and `NewCustomerModal` (`src/components/modals/QuickModals.tsx`) to live backend APIs.
- Fixed Vite `configLoader: 'native'` `__dirname` warning in `vite.config.ts`.

### Added — Module 1: Auth, Multi-Tenant Onboarding, Staff RBAC, Settings & Audit (2026-12-23)

- Added Alembic migration `0001_module1_auth_tenant_audit.py` with `tenants`, `users`, `tenant_memberships`, `user_sessions`, `staff_invitations`, `password_reset_tokens`, `audit_events`, and conditional PostgreSQL Row-Level Security policies.
- Added `set_tenant_rls_context()` helper in `backend/src/database/db.py` and auth runtime settings in `backend/src/config/settings.py` + `backend/.env.example`.
- Implemented `backend/src/modules/auth/` with 16 `/api/v1` endpoints covering shop onboarding, credential login/logout, session validation & revocation, scrypt password hashing, rate limiting, account recovery, single-use staff invitations, RBAC enforcement, shop settings, and searchable tenant-scoped audit trail.
- Added 10 comprehensive Module 1 tests (including cross-tenant isolation, rate limiting, last-owner guard, deactivation session revocation, and Alembic upgrade/downgrade verification).
- Added frontend API client (`src/api/client.ts`, `src/api/auth.ts`), `AuthContext`, `AuthView`, Vite dev proxy, and wired `App.tsx`, `Sidebar.tsx`, `TopBar.tsx`, and `SettingsView.tsx` to live backend APIs.

### Added — Backend Foundation (2026-12-19)

- Created `backend/` Python 3.12 + Flask 3.1+ modular monolith foundation aligned with the StitchEase Production Architecture PDF.
- Added validated environment configuration (`src/config/settings.py`) and `backend/.env.example`.
- Added Flask application factory (`src/app.py`) and local server entry point (`src/server.py`) with startup DB probe and graceful pool disposal.
- Added PostgreSQL database infrastructure (`src/database/db.py`) using SQLAlchemy 2.x, `psycopg` v3, and initialized Flask-Migrate/Alembic (`backend/migrations/`) with zero business schemas or migrations.
- Added shared `AppError` hierarchy, standardized JSON response envelopes, configurable text/JSON logging, `X-Request-ID` correlation, CORS middleware, and global error handlers.
- Added central route registration (`src/routes/__init__.py`) with `/api/v1` blueprint prefix and `GET /health` + `GET /health/ready` endpoints.
- Added 22 isolated foundation tests under `backend/tests/foundation/` with passing `pytest`, `ruff`, and `mypy` verification.
- Added `backend/README.md`, `docs/MEMORY.md`, `docs/DECISIONS.md`, `docs/TODO.md`, and `docs/CHANGELOG.md`.
