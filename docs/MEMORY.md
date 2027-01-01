# PROJECT MEMORY

## Current State

- **Backend foundation status:** Complete (verified)
- **Module 1 status:** Complete — Multi-Tenant Auth, Shop Onboarding, Staff Invitations, RBAC, Tenant Settings & Audit Logging
- **Module 2 status:** Complete — Customers & Immutable Versioned Measurements (DB migration `0002` + RLS + backend APIs + real frontend integration verified)
- **Selected backend stack:** Python 3.12 + Flask 3.1+ modular monolith + PostgreSQL (SQLAlchemy 2.x, Flask-Migrate/Alembic, `psycopg` v3)
- **Frontend stack:** React 19 + Vite + TypeScript + Tailwind CSS (Modules 1 & 2 wired to real `/api/v1` endpoints via Vite dev proxy)

## Completed

- **Foundation:** App factory, server bootstrap, centralized `Settings` validation, DB infra & RLS helper, error hierarchy, JSON envelopes, text/JSON logging, CORS, `X-Request-ID`, `/health`, `/health/ready`.
- **Module 1 (`backend/src/modules/auth/`, migration `0001`):** Shop onboarding, login/logout, session revocation, scrypt hashing, rate limiting, account recovery, single-use invites, RBAC matrix, tenant settings, searchable audit trail, `AuthView`, `AuthContext`, `SettingsView`, `Sidebar`, `TopBar`.
- **Module 2 (`backend/src/modules/customers/`, migration `0002`):**
  - Tables: `customers` and immutable `measurement_versions` (both with `tenant_id` + conditional PostgreSQL `FORCE ROW LEVEL SECURITY` policies, unique `(tenant_id, customer_code)`, unique `(customer_id, version_number)`, exact `Numeric(7, 2)` precision).
  - 9 endpoints under `/api/v1/customers` with RBAC (`view_customers` / `manage_customers` granted only to `Owner`, `Manager`, `Designer`), duplicate phone/email/name warning (`409 DUPLICATE_CUSTOMER_WARNING`) + explicit `forceDuplicate`, archive/restore, newest-first measurement versioning, plausible unit-aware bounds (`in` / `cm`), and privacy-safe audit events (raw measurement numbers excluded from audit summaries per PRD 18.1).
  - Frontend: `src/api/customers.ts`, real-API `src/pages/CustomersView.tsx`, and real-API `NewCustomerModal` in `src/components/modals/QuickModals.tsx` synced via `CUSTOMERS_CHANGED_EVENT`.

## In Progress

- None (Module 2 complete)

## Important Decisions

- Stored measurements as `Numeric(7, 2)` in PostgreSQL/SQLAlchemy to prevent silent rounding or floating-point drift; unit conversion is display-only and always shows the original stored value alongside converted values.
- Measurement versions are strictly append-only (no overwrite/DELETE endpoint) so Module 3 Orders can safely reference immutable `measurement_version_id` snapshots.
- Granted `view_customers` and `manage_customers` to `Owner`, `Manager`, and `Designer` only (`Worker` and `Cashier` denied general access per PRD Section 15).
- Fixed Vite config `__dirname` deprecation warning by switching to `import.meta.dirname`.

## Important Constraints

- Every future tenant-owned table must include `tenant_id`, call `set_tenant_rls_context()` via `@require_auth`/`@require_permission`, and enforce PostgreSQL RLS policies in its Alembic migration.
- Never log plaintext passwords, session/invite/reset tokens, database credentials, or raw customer measurement values.
- On Windows PowerShell, use `npm.cmd` (not `npm`) and invoke backend tools from `backend\.venv\Scripts\`.

## Known Issues

- **No local PostgreSQL server available:** Live PostgreSQL connectivity and PostgreSQL-side RLS execution remain unverified until PostgreSQL is provisioned and `backend/.env` is configured.
- **Email provider not configured:** Invites/recovery generate real hashed single-use tokens without outbound email dispatch yet.
- **Remaining modules still use local client state:** Orders, Workboard, Inventory, Payments, Deliveries, and Reports await Modules 3+.

## Next Actions

- Proceed to **Module 3 (Orders & Designer Studio)** linking orders to real `customers.id` and immutable `measurement_versions.id`, or provision PostgreSQL and run `flask --app src.app:create_app db upgrade`.

## Important Files

- `backend/src/modules/customers/` — Module 2 models, schemas, repository, service, and routes
- `backend/migrations/versions/0002_module2_customers_measurements.py` — Module 2 schema + PostgreSQL RLS migration
- `backend/tests/modules/test_customers_module.py` — Module 2 automated test suite (including Alembic upgrade/downgrade)
- `src/api/customers.ts` — Typed frontend Module 2 API client
- `src/pages/CustomersView.tsx` — Real-API Customer Directory & Versioned Measurements UI
- `src/components/modals/QuickModals.tsx` — Real-API `NewCustomerModal`
