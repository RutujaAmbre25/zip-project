# Project TODO

## Backend Foundation

- [x] Inspect workspace and architecture/PRD source PDFs
- [x] Scaffold `backend/` directory structure and Python 3.12 virtualenv
- [x] Centralized environment configuration & validation (`.env.example`)
- [x] Flask app factory (`create_app`) and local server bootstrap (`src/server.py`)
- [x] SQLAlchemy + Flask-Migrate (Alembic) database foundation (no business tables)
- [x] Shared error handling, response envelopes, request ID correlation, CORS, and logging
- [x] Health (`GET /health`) and readiness (`GET /health/ready`) endpoints
- [x] Foundation pytest suite, ruff lint/format, mypy type check, and live HTTP smoke test
- [x] Backend README and project context updates
- [ ] Provision/connect local PostgreSQL instance and verify live `GET /health/ready` = `200 OK`

## Completed Modules

- [x] **Module 1:** Tenant isolation & PostgreSQL RLS helper, authentication (register, login, logout, `/me`, account recovery), staff invitations & activation, RBAC (`Owner`, `Manager`, `Designer`, `Worker`, `Cashier`), shop profile/settings, audit logging, Alembic migration `0001`, and real frontend integration (`AuthView`, `AuthContext`, `SettingsView`, `Sidebar`, `TopBar`, Vite proxy)
- [x] **Module 2:** Tenant-scoped Customers & Immutable Versioned Measurements (`customers` & `measurement_versions` migration `0002` + RLS, duplicate detection warnings, archive/restore, unit-aware validation, privacy-safe audit logging, RBAC `view_customers`/`manage_customers`, and real frontend integration in `CustomersView` + `NewCustomerModal`)

## Pending Business Modules (Deferred — Implement Individually on Request)

- [ ] Orders & designer studio module
- [ ] Employees, task assignments & workboard module
- [ ] Inventory & stock movements module
- [ ] Payments & billing module (shop-customer manual payments + receipts)
- [ ] Deliveries & in-app reminders module
- [ ] Reports & exports module
- [ ] Notifications & background jobs (Redis/Celery)
- [ ] Email/SMS provider integration for invitations & password recovery
- [ ] File storage integration for design references
- [ ] SaaS subscription billing & entitlements
- [ ] Frontend-to-backend API integration for Modules 2+
