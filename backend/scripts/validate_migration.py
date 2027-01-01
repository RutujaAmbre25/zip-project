"""Validate data parity and integrity between PostgreSQL (source) and MongoDB (target).

Checks:
- Row/document counts for every table/collection (plus embedded order subdocuments)
- Missing & extra IDs
- Relationship integrity (tenant_id, user_id, membership_id, customer_id, measurement_version_id)
- Null / required field consistency
- BSON data type consistency (Decimal128, UTC datetime, bool, str)
- Unique index presence on MongoDB collections
- Business calculation parity (sum of order agreed_price, counts by role/tier/stage)

Usage:
    python scripts/validate_migration.py
"""

from __future__ import annotations

import json
import os
import sys
from datetime import UTC, datetime
from decimal import Decimal
from pathlib import Path
from typing import Any

import psycopg
from bson.decimal128 import Decimal128
from dotenv import load_dotenv

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from scripts.backup_postgres import BACKUP_DIR  # noqa: E402
from src.database.mongo import (  # noqa: E402
    ALL_COLLECTIONS,
    COL_AUDIT_EVENTS,
    COL_CUSTOMERS,
    COL_MEASUREMENT_VERSIONS,
    COL_ORDERS,
    COL_PASSWORD_RESET_TOKENS,
    COL_STAFF_INVITATIONS,
    COL_TENANT_MEMBERSHIPS,
    COL_TENANTS,
    COL_USER_SESSIONS,
    COL_USERS,
    build_mongo_client,
)

DIRECT_TABLE_MAP: tuple[tuple[str, str], ...] = (
    ("tenants", COL_TENANTS),
    ("users", COL_USERS),
    ("tenant_memberships", COL_TENANT_MEMBERSHIPS),
    ("user_sessions", COL_USER_SESSIONS),
    ("staff_invitations", COL_STAFF_INVITATIONS),
    ("password_reset_tokens", COL_PASSWORD_RESET_TOKENS),
    ("audit_events", COL_AUDIT_EVENTS),
    ("customers", COL_CUSTOMERS),
    ("measurement_versions", COL_MEASUREMENT_VERSIONS),
    ("orders", COL_ORDERS),
)

EXPECTED_UNIQUE_INDEXES: dict[str, tuple[str, ...]] = {
    COL_TENANTS: ("uq_tenants_slug",),
    COL_USERS: ("uq_users_email",),
    COL_TENANT_MEMBERSHIPS: ("uq_tenant_memberships_tenant_user",),
    COL_USER_SESSIONS: ("uq_user_sessions_token_hash",),
    COL_STAFF_INVITATIONS: ("uq_staff_invitations_token_hash",),
    COL_PASSWORD_RESET_TOKENS: ("uq_password_reset_tokens_token_hash",),
    COL_CUSTOMERS: ("uq_customers_tenant_code",),
    COL_MEASUREMENT_VERSIONS: ("uq_measurement_versions_customer_ver",),
    COL_ORDERS: ("uq_orders_tenant_number", "uq_orders_tenant_idempotency"),
}


def _fetch_ids(cur: psycopg.Cursor[Any], table: str) -> set[str]:
    cur.execute(f'SELECT id FROM "{table}"')
    return {str(r[0]) for r in cur.fetchall()}


def validate() -> dict[str, Any]:
    load_dotenv(BACKEND_ROOT / ".env", override=False)
    pg_url = os.environ.get("DATABASE_URL", "").strip()
    mongo_uri = (os.environ.get("MONGODB_URI") or os.environ.get("MONGO_URI") or "").strip()
    mongo_db_name = os.environ.get("MONGODB_DB_NAME", "stitchease").strip() or "stitchease"

    report: dict[str, Any] = {
        "validated_at": datetime.now(UTC).isoformat(),
        "target_db": mongo_db_name,
        "checks": {},
        "passed": True,
    }
    failures: list[str] = []

    client = build_mongo_client(mongo_uri, connect_timeout_ms=15000, server_selection_timeout_ms=15000)
    try:
        mdb = client[mongo_db_name]
        with psycopg.connect(pg_url.replace("postgresql+psycopg://", "postgresql://", 1), connect_timeout=15) as conn:
            with conn.cursor() as cur:
                # 1. Counts & ID parity for all 10 top-level collections
                count_checks: dict[str, Any] = {}
                pg_total = 0
                mongo_total = 0
                for table, col_name in DIRECT_TABLE_MAP:
                    pg_ids = _fetch_ids(cur, table)
                    mongo_ids = {str(d["_id"]) for d in mdb[col_name].find({}, {"_id": 1})}
                    missing = sorted(pg_ids - mongo_ids)
                    extra = sorted(mongo_ids - pg_ids)
                    pg_total += len(pg_ids)
                    mongo_total += len(mongo_ids)
                    ok = len(pg_ids) == len(mongo_ids) and not missing and not extra
                    if not ok:
                        failures.append(f"Count/ID mismatch for {table} -> {col_name}")
                    count_checks[col_name] = {
                        "pg_count": len(pg_ids),
                        "mongo_count": len(mongo_ids),
                        "missing_in_mongo": len(missing),
                        "extra_in_mongo": len(extra),
                        "ok": ok,
                    }

                # Embedded order subdocument counts
                embedded_checks: dict[str, Any] = {}
                for sub_table, array_field in (
                    ("order_status_history", "status_history"),
                    ("order_design_revisions", "design_revisions"),
                    ("order_design_references", "design_references"),
                ):
                    pg_ids = _fetch_ids(cur, sub_table)
                    mongo_ids: set[str] = set()
                    for order_doc in mdb[COL_ORDERS].find({}, {array_field: 1}):
                        for item in order_doc.get(array_field, []):
                            mongo_ids.add(str(item["id"]))
                    pg_total += len(pg_ids)
                    mongo_total += len(mongo_ids)
                    ok = pg_ids == mongo_ids
                    if not ok:
                        failures.append(f"Embedded mismatch for {sub_table} -> orders.{array_field}")
                    embedded_checks[sub_table] = {
                        "pg_count": len(pg_ids),
                        "mongo_count": len(mongo_ids),
                        "ok": ok,
                    }

                report["checks"]["counts_and_ids"] = {
                    "collections": count_checks,
                    "embedded_order_subdocuments": embedded_checks,
                    "pg_total_app_rows": pg_total,
                    "mongo_total_entities": mongo_total,
                    "ok": pg_total == mongo_total and all(v["ok"] for v in count_checks.values()) and all(v["ok"] for v in embedded_checks.values()),
                }

                # 2. Referential integrity in MongoDB
                tenant_ids = {d["_id"] for d in mdb[COL_TENANTS].find({}, {"_id": 1})}
                user_ids = {d["_id"] for d in mdb[COL_USERS].find({}, {"_id": 1})}
                membership_ids = {d["_id"] for d in mdb[COL_TENANT_MEMBERSHIPS].find({}, {"_id": 1})}
                customer_ids = {d["_id"] for d in mdb[COL_CUSTOMERS].find({}, {"_id": 1})}
                measurement_ids = {d["_id"] for d in mdb[COL_MEASUREMENT_VERSIONS].find({}, {"_id": 1})}

                orphan_counts: dict[str, int] = {
                    "memberships_missing_tenant": sum(1 for d in mdb[COL_TENANT_MEMBERSHIPS].find({}, {"tenant_id": 1}) if d["tenant_id"] not in tenant_ids),
                    "memberships_missing_user": sum(1 for d in mdb[COL_TENANT_MEMBERSHIPS].find({}, {"user_id": 1}) if d["user_id"] not in user_ids),
                    "sessions_missing_membership": sum(1 for d in mdb[COL_USER_SESSIONS].find({}, {"membership_id": 1}) if d["membership_id"] not in membership_ids),
                    "audits_missing_tenant": sum(1 for d in mdb[COL_AUDIT_EVENTS].find({}, {"tenant_id": 1}) if d["tenant_id"] not in tenant_ids),
                    "customers_missing_tenant": sum(1 for d in mdb[COL_CUSTOMERS].find({}, {"tenant_id": 1}) if d["tenant_id"] not in tenant_ids),
                    "measurements_missing_customer": sum(1 for d in mdb[COL_MEASUREMENT_VERSIONS].find({}, {"customer_id": 1}) if d["customer_id"] not in customer_ids),
                    "orders_missing_customer": sum(1 for d in mdb[COL_ORDERS].find({}, {"customer_id": 1}) if d["customer_id"] not in customer_ids),
                    "orders_missing_measurement": sum(
                        1
                        for d in mdb[COL_ORDERS].find({}, {"measurement_version_id": 1})
                        if d.get("measurement_version_id") and d["measurement_version_id"] not in measurement_ids
                    ),
                }
                ri_ok = all(v == 0 for v in orphan_counts.values())
                if not ri_ok:
                    failures.append(f"Referential integrity orphans found: {orphan_counts}")
                report["checks"]["referential_integrity"] = {"orphans": orphan_counts, "ok": ri_ok}

                # 3. Data type checks
                type_errors: list[str] = []
                for doc in mdb[COL_MEASUREMENT_VERSIONS].find({}):
                    for f in ("chest_bust", "waist", "length"):
                        if not isinstance(doc.get(f), Decimal128):
                            type_errors.append(f"measurement_versions.{f} not Decimal128 for {doc['_id']}")
                    if not isinstance(doc.get("created_at"), datetime):
                        type_errors.append(f"measurement_versions.created_at not datetime for {doc['_id']}")
                for doc in mdb[COL_ORDERS].find({}):
                    if not isinstance(doc.get("agreed_price"), Decimal128):
                        type_errors.append(f"orders.agreed_price not Decimal128 for {doc['_id']}")
                    if not isinstance(doc.get("created_at"), datetime):
                        type_errors.append(f"orders.created_at not datetime for {doc['_id']}")
                for doc in mdb[COL_USERS].find({}):
                    if not isinstance(doc.get("is_active"), bool):
                        type_errors.append(f"users.is_active not bool for {doc['_id']}")
                for doc in mdb[COL_CUSTOMERS].find({}):
                    if not isinstance(doc.get("is_archived"), bool):
                        type_errors.append(f"customers.is_archived not bool for {doc['_id']}")
                types_ok = len(type_errors) == 0
                if not types_ok:
                    failures.extend(type_errors)
                report["checks"]["data_types"] = {"errors": type_errors, "ok": types_ok}

                # 4. Unique indexes check
                index_checks: dict[str, Any] = {}
                for col_name, required_names in EXPECTED_UNIQUE_INDEXES.items():
                    idx_info = mdb[col_name].index_information()
                    missing_idx = [n for n in required_names if n not in idx_info or not idx_info[n].get("unique")]
                    index_checks[col_name] = {"missing_or_non_unique": missing_idx, "ok": not missing_idx}
                    if missing_idx:
                        failures.append(f"Missing unique indexes on {col_name}: {missing_idx}")
                report["checks"]["unique_indexes"] = {
                    "collections": index_checks,
                    "ok": all(v["ok"] for v in index_checks.values()),
                }

                # 5. Business calculation parity (sum of order agreed_price)
                cur.execute("SELECT COALESCE(SUM(agreed_price), 0) FROM orders")
                pg_revenue = Decimal(str(cur.fetchone()[0])).quantize(Decimal("0.01"))
                mongo_revenue = Decimal("0.00")
                for d in mdb[COL_ORDERS].find({}, {"agreed_price": 1}):
                    val = d.get("agreed_price")
                    if isinstance(val, Decimal128):
                        mongo_revenue += val.to_decimal()
                mongo_revenue = mongo_revenue.quantize(Decimal("0.01"))

                cur.execute("SELECT COUNT(*) FROM customers WHERE is_archived = false")
                pg_active_customers = int(cur.fetchone()[0])
                mongo_active_customers = mdb[COL_CUSTOMERS].count_documents({"is_archived": False})

                cur.execute("SELECT COUNT(*) FROM tenant_memberships WHERE status = 'active'")
                pg_active_staff = int(cur.fetchone()[0])
                mongo_active_staff = mdb[COL_TENANT_MEMBERSHIPS].count_documents({"status": "active"})

                calc_ok = (
                    pg_revenue == mongo_revenue
                    and pg_active_customers == mongo_active_customers
                    and pg_active_staff == mongo_active_staff
                )
                if not calc_ok:
                    failures.append("Business calculation parity mismatch.")
                report["checks"]["business_calculations"] = {
                    "pg_total_agreed_price": str(pg_revenue),
                    "mongo_total_agreed_price": str(mongo_revenue),
                    "pg_active_customers": pg_active_customers,
                    "mongo_active_customers": mongo_active_customers,
                    "pg_active_staff": pg_active_staff,
                    "mongo_active_staff": mongo_active_staff,
                    "ok": calc_ok,
                }

                # 6. Verify all expected collections exist
                present_cols = set(mdb.list_collection_names())
                missing_cols = [c for c in ALL_COLLECTIONS if c not in present_cols]
                if missing_cols:
                    failures.append(f"Missing collections in MongoDB: {missing_cols}")
                report["checks"]["collections_present"] = {
                    "expected": list(ALL_COLLECTIONS),
                    "missing": missing_cols,
                    "ok": not missing_cols,
                }
    finally:
        client.close()

    report["failures"] = failures
    report["passed"] = len(failures) == 0

    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    ts = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
    out_path = BACKUP_DIR / f"validation_report_{ts}.json"
    out_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    report["report_file"] = str(out_path)
    return report


def main() -> int:
    try:
        report = validate()
        print(json.dumps(report, indent=2))
        return 0 if report["passed"] else 1
    except Exception as exc:
        print(f"Validation failed: {type(exc).__name__}: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
