# StitchEase Database Migration Report — PostgreSQL to MongoDB

> [!NOTE]
> All database credentials, secrets, and real connection strings are intentionally omitted from this document. Configure live values exclusively in `backend/.env` or your deployment secret manager.

## 1. Original Database Architecture (Source)

- **Engine**: PostgreSQL 18.7 (Neon serverless, database `neondb`, schema `public`)
- **ORM / Driver**: Flask-SQLAlchemy 3.1.1, SQLAlchemy 2.1.10, `psycopg` 3.3.10, Alembic 1.20.1 (`alembic_version = 0003_module3_orders_designer`)
- **Testing DB (prior)**: SQLite in-memory (`sqlite:///:memory:`)
- **Tables**: 14 total (13 application tables + `alembic_version`)
- **Database Objects**:
  - Constraints: 71 (PK, FK, UNIQUE)
  - Indexes: 60 (including 5 redundant unique indexes created by both `unique=True` and `index=True`)
  - Row-Level Security (RLS) Policies: 10 (`tenant_id = current_setting('app.current_tenant_id', true)`)
  - Triggers: 0
  - Views: 0
  - Stored Procedures / Functions: 0

### Source Row Counts (Live Snapshot Pre-Migration)

| PostgreSQL Table | Rows | Notes |
| --- | ---: | --- |
| `tenants` | 1 | Shop boundary & preferences |
| `users` | 1 | Authenticated accounts |
| `tenant_memberships` | 1 | User-to-tenant RBAC join |
| `user_sessions` | 1 | SHA-256 session token hashes |
| `staff_invitations` | 0 | SHA-256 invite token hashes |
| `password_reset_tokens` | 0 | SHA-256 recovery token hashes |
| `audit_events` | 2 | Tenant-scoped immutable audit trail |
| `customers` | 1 | Customer profiles |
| `measurement_versions` | 0 | Immutable dated measurements (`Numeric(7,2)`) |
| `orders` | 0 | Stitching orders (`Numeric(12,2)`) |
| `order_status_history` | 0 | Order stage transitions |
| `order_design_revisions` | 0 | Order design revisions |
| `order_design_references` | 0 | Order swatch/sketch/reference links |
| `alembic_version` | 1 | SQL migration metadata (not migrated) |
| **Total application rows** | **7** | **8 including `alembic_version`** |

## 2. New MongoDB Architecture (Target)

- **Engine**: MongoDB Atlas 8.0.40 (database name `stitchease`, configurable via `MONGODB_DB_NAME` or URI path)
- **Driver**: PyMongo 4.20.3 (`tz_aware=True`, `tzinfo=UTC`, connection pooling enabled)
- **Collections**: **10** (consolidated from 13 SQL application tables)
- **Validation**: Strict `$jsonSchema` validator (`validationLevel="strict"`, `validationAction="error"`) on every collection, defined in `backend/src/database/mongo.py`
- **ID Strategy**: Existing UUIDv4 strings preserved as `_id` (keeps API contracts, references, active sessions, and idempotent upserts 100% consistent)
- **Numeric Precision**: `measurement_versions` dimensions and `orders.agreed_price` stored as BSON `Decimal128` (exact 2-decimal precision, serialized to `float` in JSON responses)
- **Tenant Isolation**: Because MongoDB does not provide PostgreSQL RLS, every tenant-owned repository/service query strictly requires and filters on `tenant_id`

## 3. SQL-to-MongoDB Mapping

| PostgreSQL Table(s) | MongoDB Collection | Strategy | Key Indexes & Constraints |
| --- | --- | --- | --- |
| `tenants` | `tenants` | Direct document | Unique: `slug` (`uq_tenants_slug`) |
| `users` | `users` | Direct document | Unique: `email` (`uq_users_email`) |
| `tenant_memberships` | `tenant_memberships` | Referenced collection | Unique: `(tenant_id, user_id)`; Index: `user_id`, `(tenant_id, status)` |
| `user_sessions` | `user_sessions` | Referenced collection | Unique: `token_hash`; Index: `user_id`, `membership_id`, `(tenant_id, user_id)` |
| `staff_invitations` | `staff_invitations` | Referenced collection | Unique: `token_hash`; Index: `email`, `(tenant_id, email)` |
| `password_reset_tokens` | `password_reset_tokens` | Referenced collection | Unique: `token_hash`; Index: `user_id` |
| `audit_events` | `audit_events` | Separate append-only collection (`metadata_json` → native BSON `metadata`) | Index: `(tenant_id, created_at desc)` |
| `customers` | `customers` | Direct document | Unique: `(tenant_id, customer_code)`; Index: `(tenant_id, is_archived)`, `(tenant_id, phone_normalized)`, `(tenant_id, name)`, `(tenant_id, updated_at desc)` |
| `measurement_versions` | `measurement_versions` | Separate collection (unbounded history + referenced by frozen `orders.measurement_version_id`; `Decimal128` values) | Unique: `(customer_id, version_number desc)`; Index: `(tenant_id, customer_id, version_number desc)` |
| `orders`, `order_status_history`, `order_design_revisions`, `order_design_references` | `orders` | **Consolidated aggregate**: `status_history`, `design_revisions`, `design_references` embedded as arrays updated atomically via `$push` + `$position: 0`; `design_notes_json` → native `design_notes` array; `agreed_price` as `Decimal128` | Unique: `(tenant_id, order_number)`; **Partial Unique**: `(tenant_id, idempotency_key)` where `idempotency_key` is a string; Index: `(tenant_id, customer_id)`, `(tenant_id, stage)`, `(tenant_id, promised_date)`, `(tenant_id, assigned_membership_id)`, `(tenant_id, created_at desc)`, `(tenant_id, measurement_version_id)` |

## 4. Key Migration Risks & Mitigations

| Risk | Mitigation Implemented |
| --- | --- |
| Loss of PostgreSQL RLS tenant isolation | Explicit `tenant_id` filter enforced on every tenant-scoped PyMongo query; verified with cross-tenant isolation tests in all 3 modules |
| MongoDB unique index rejecting multiple `null` `idempotency_key` values | Used `partialFilterExpression: {"idempotency_key": {"$type": "string"}}` on `uq_orders_tenant_idempotency` |
| Floating-point rounding drift on prices & measurements | Stored as BSON `Decimal128` via `to_decimal128()` / `from_decimal128()`; validated in both `validate_migration.py` and pytest |
| Timezone-naive datetime bugs | `MongoClient(..., tz_aware=True, tzinfo=UTC)` and `ensure_utc()` helper |
| Regex injection / ReDoS on search endpoints | All user search terms escaped with `re.escape()` |
| Partial / duplicate writes on migration retry | `ReplaceOne({"_id": doc["_id"]}, doc, upsert=True)` in configurable batches (`--batch-size`) with single-doc error isolation and JSON log output |
| Duplicate indexes from SQLAlchemy `unique=True, index=True` | Consolidated to one clean unique index per field/composite key |
| Credential exposure | `.env` and `backups/` are gitignored; error handlers and health checks never expose URIs or passwords |

## 5. Scripts & Commands

All scripts live in `backend/scripts/` and are safe to re-run (read-only against PostgreSQL, idempotent upsert into MongoDB):

```powershell
# 1. Create a read-only PostgreSQL JSON backup (saved to backend/backups/, gitignored)
.\.venv\Scripts\python.exe scripts/backup_postgres.py

# 2. Dry-run migration (no writes to MongoDB)
.\.venv\Scripts\python.exe scripts/migrate_postgres_to_mongo.py --dry-run

# 3. Execute backup + idempotent batched migration
.\.venv\Scripts\python.exe scripts/migrate_postgres_to_mongo.py --batch-size 500

# 4. Validate parity, IDs, referential integrity, BSON types, unique indexes, and calculations
.\.venv\Scripts\python.exe scripts/validate_migration.py
```

## 6. Environment Configuration

Copy `backend/.env.example` to `backend/.env` and configure:

```env
APP_ENV=production
APP_DEBUG=false
SECRET_KEY=<strong-random-secret>

# Self-hosted MongoDB:
# MONGODB_URI=mongodb://localhost:27017/stitchease

# MongoDB Atlas:
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/stitchease
MONGODB_DB_NAME=stitchease
MONGODB_MAX_POOL_SIZE=20
MONGODB_MIN_POOL_SIZE=1
MONGODB_CONNECT_TIMEOUT_SECONDS=5
MONGODB_INIT_INDEXES=true
```

Notes:
- Both `MONGODB_URI` (canonical) and `MONGO_URI` (legacy alias) are supported.
- If `MONGODB_DB_NAME` is omitted, the database name is parsed from the URI path, defaulting to `stitchease`.
- `DATABASE_URL` is no longer required by the Flask application and is only used by `scripts/backup_postgres.py`, `scripts/migrate_postgres_to_mongo.py`, and `scripts/validate_migration.py`.

## 7. Backend Changes Summary

- **Config**: `backend/src/config/settings.py` (MongoDB URI validation, pool settings, alias support)
- **Database Layer**: `backend/src/database/mongo.py` (PyMongo client, `$jsonSchema` validators, index builder, `Decimal128` & UTC helpers), `backend/src/database/__init__.py`, `backend/src/database/db.py`
- **Middleware & Health**: `backend/src/middleware/error_handlers.py` (PyMongo `DuplicateKeyError` → 409, timeout/connection failures → 503), `backend/src/routes/health.py` (MongoDB `ping`)
- **Modules**:
  - `src/modules/auth/{models,security,service}.py` (dataclass models + PyMongo queries)
  - `src/modules/customers/{models,repository,service}.py` (batch measurement loading + `Decimal128`)
  - `src/modules/orders/{models,repository,service}.py` (embedded `status_history`, `design_revisions`, `design_references` + cross-collection customer search + `Decimal128`)
- **Preserved unchanged**: All API routes (`routes.py`), validation schemas (`schemas.py`), RBAC matrix (`permissions.py`), and the entire React/Vite frontend (`src/`).

## 8. Migration Validation Results (Live Run)

- **Backup file**: `backend/backups/postgres_backup_20270101T152842Z.json` (gitignored)
- **Migration log**: `backend/backups/migration_log_20270101T152905Z.json` (`total_succeeded: 7`, `total_failed: 0`)
- **Validation report**: `backend/backups/validation_report_20270101T152919Z.json` (`passed: true`, `failures: []`)
  - Counts & IDs: 7/7 application rows matched across 10 collections and 3 embedded arrays (0 missing, 0 extra)
  - Referential integrity: 0 orphaned references
  - Data types: 0 BSON type errors (`Decimal128`, `datetime`, `bool`, `str`)
  - Unique indexes: All 10 required unique/partial-unique indexes verified active
  - Business calculations: `total_agreed_price` (`0.00` == `0.00`), `active_customers` (`1` == `1`), `active_staff` (`1` == `1`)

## 9. Deployment Instructions

1. Install runtime dependencies:
   ```powershell
   pip install -r backend/requirements.txt
   ```
   (Install `backend/requirements-migration.txt` only on hosts running PostgreSQL migration/validation scripts.)
2. Set `MONGODB_URI`, `MONGODB_DB_NAME`, `APP_ENV=production`, `APP_DEBUG=false`, `SECRET_KEY`, and `CORS_ALLOWED_ORIGINS`.
3. On startup (`python -m src.server`), the backend connects to MongoDB and ensures all `$jsonSchema` validators and indexes idempotently when `MONGODB_INIT_INDEXES=true`.
4. Verify readiness via `GET /health` and `GET /health/ready` (returns `200` with `checks.database = "connected"`).
5. Build and serve the frontend unchanged (`npm run build`).

## 10. Backup & Rollback Plan

### MongoDB Backup Procedures
- **MongoDB Atlas**: Enable continuous cloud backups / scheduled snapshots in Atlas Project Settings.
- **Self-hosted MongoDB**: Run scheduled `mongodump --uri="$MONGODB_URI" --archive=backup_$(date +%Y%m%d).gz --gzip`.

### Rollback Procedure
- The original PostgreSQL database (`neondb`) was **never modified or deleted** during this migration.
- A full JSON export of PostgreSQL is saved in `backend/backups/` (gitignored).
- To roll back prior to cutover approval: revert the backend Git commit/branch to the SQLAlchemy version and point `DATABASE_URL` back to the untouched PostgreSQL database.
- Do **not** decommission or delete the PostgreSQL database until post-cutover verification is formally approved.
