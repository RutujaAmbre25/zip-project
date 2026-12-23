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

## Pending Business Modules (Deferred — Implement Individually on Request)

- [ ] Tenant management & PostgreSQL RLS helper infrastructure
- [ ] Authentication, sessions/tokens, account recovery & RBAC
- [ ] Shop/business onboarding & settings
- [ ] Customers module
- [ ] Versioned measurements module
- [ ] Orders & designer studio module
- [ ] Employees, task assignments & workboard module
- [ ] Inventory & stock movements module
- [ ] Payments & billing module (shop-customer manual payments + receipts)
- [ ] Deliveries & in-app reminders module
- [ ] Reports & exports module
- [ ] Audit logging module
- [ ] Notifications & background jobs (Redis/Celery)
- [ ] File storage integration for design references
- [ ] SaaS subscription billing & entitlements
- [ ] Frontend-to-backend API integration
