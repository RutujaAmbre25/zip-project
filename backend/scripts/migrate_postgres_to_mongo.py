"""Idempotent, batched migration from PostgreSQL (source) to MongoDB (target).

- Never modifies or deletes anything in PostgreSQL.
- Creates a local JSON backup first (unless --skip-backup is passed).
- Uses replace_one(..., upsert=True) on UUID string _id so restarts never duplicate records.
- Preserves timestamps (UTC Date), decimals (Decimal128), booleans, nulls, and JSON -> BSON.
- Consolidates 13 SQL application tables into 10 MongoDB collections by embedding
  order_status_history, order_design_revisions, and order_design_references into orders.

Usage:
    python scripts/migrate_postgres_to_mongo.py [--batch-size 500] [--dry-run] [--skip-backup]
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from collections import defaultdict
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import psycopg
from dotenv import load_dotenv
from pymongo import ReplaceOne

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from scripts.backup_postgres import BACKUP_DIR, backup_postgres  # noqa: E402
from src.database.mongo import (  # noqa: E402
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
    ensure_indexes_and_validators,
    ensure_utc,
    to_decimal128,
)


def _fetch_all_dicts(cur: psycopg.Cursor[Any], table: str) -> list[dict[str, Any]]:
    cur.execute(f'SELECT * FROM "{table}"')
    col_names = [desc.name for desc in cur.description or ()]
    return [dict(zip(col_names, row, strict=True)) for row in cur.fetchall()]


def _dt(val: datetime | None) -> datetime | None:
    return ensure_utc(val) if val is not None else None


def _upsert_in_batches(
    collection: Any,
    docs: list[dict[str, Any]],
    *,
    batch_size: int,
    dry_run: bool,
    stats: dict[str, Any],
) -> None:
    col_name = collection.name
    succeeded = 0
    failed = 0
    errors: list[dict[str, str]] = []

    if dry_run:
        stats["collections"][col_name] = {
            "source_prepared": len(docs),
            "succeeded": len(docs),
            "failed": 0,
            "mode": "dry_run",
        }
        return

    for idx in range(0, len(docs), batch_size):
        batch = docs[idx : idx + batch_size]
        ops = [ReplaceOne({"_id": doc["_id"]}, doc, upsert=True) for doc in batch]
        if not ops:
            continue
        try:
            result = collection.bulk_write(ops, ordered=True)
            succeeded += result.upserted_count + result.matched_count
        except Exception:
            # Fall back to single-document upserts to isolate and log exact failing IDs.
            for doc in batch:
                try:
                    collection.replace_one({"_id": doc["_id"]}, doc, upsert=True)
                    succeeded += 1
                except Exception as inner_exc:
                    failed += 1
                    errors.append(
                        {
                            "_id": str(doc.get("_id")),
                            "error": f"{type(inner_exc).__name__}: {inner_exc}",
                        }
                    )

    stats["collections"][col_name] = {
        "source_prepared": len(docs),
        "succeeded": succeeded,
        "failed": failed,
        "errors": errors,
    }


def _transform_tenants(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [
        {
            "_id": r["id"],
            "name": r["name"],
            "subtitle": r["subtitle"],
            "slug": r["slug"],
            "phone": r["phone"],
            "email": r["email"],
            "address": r["address"],
            "currency": r["currency"],
            "time_zone": r["time_zone"],
            "default_unit": r["default_unit"],
            "language": r["language"],
            "reminder_lead_days": int(r["reminder_lead_days"]),
            "allow_overpayment": bool(r["allow_overpayment"]),
            "status": r["status"],
            "created_at": _dt(r["created_at"]),
            "updated_at": _dt(r["updated_at"]),
        }
        for r in rows
    ]


def _transform_users(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [
        {
            "_id": r["id"],
            "email": r["email"],
            "full_name": r["full_name"],
            "password_hash": r["password_hash"],
            "is_active": bool(r["is_active"]),
            "created_at": _dt(r["created_at"]),
            "updated_at": _dt(r["updated_at"]),
        }
        for r in rows
    ]


def _transform_memberships(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [
        {
            "_id": r["id"],
            "tenant_id": r["tenant_id"],
            "user_id": r["user_id"],
            "role": r["role"],
            "title": r["title"],
            "specialty": r["specialty"],
            "status": r["status"],
            "created_at": _dt(r["created_at"]),
            "updated_at": _dt(r["updated_at"]),
        }
        for r in rows
    ]


def _transform_sessions(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [
        {
            "_id": r["id"],
            "token_hash": r["token_hash"],
            "user_id": r["user_id"],
            "tenant_id": r["tenant_id"],
            "membership_id": r["membership_id"],
            "expires_at": _dt(r["expires_at"]),
            "revoked_at": _dt(r["revoked_at"]),
            "ip_address": r["ip_address"],
            "user_agent": r["user_agent"],
            "created_at": _dt(r["created_at"]),
            "last_seen_at": _dt(r["last_seen_at"]),
        }
        for r in rows
    ]


def _transform_invitations(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [
        {
            "_id": r["id"],
            "tenant_id": r["tenant_id"],
            "email": r["email"],
            "full_name": r["full_name"],
            "title": r["title"],
            "specialty": r["specialty"],
            "role": r["role"],
            "token_hash": r["token_hash"],
            "invited_by_user_id": r["invited_by_user_id"],
            "expires_at": _dt(r["expires_at"]),
            "accepted_at": _dt(r["accepted_at"]),
            "revoked_at": _dt(r["revoked_at"]),
            "created_at": _dt(r["created_at"]),
        }
        for r in rows
    ]


def _transform_reset_tokens(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [
        {
            "_id": r["id"],
            "user_id": r["user_id"],
            "token_hash": r["token_hash"],
            "expires_at": _dt(r["expires_at"]),
            "used_at": _dt(r["used_at"]),
            "created_at": _dt(r["created_at"]),
        }
        for r in rows
    ]


def _transform_audit_events(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [
        {
            "_id": r["id"],
            "tenant_id": r["tenant_id"],
            "actor_user_id": r["actor_user_id"],
            "actor_name": r["actor_name"],
            "actor_role": r["actor_role"],
            "action": r["action"],
            "category": r["category"],
            "target": r["target"],
            "summary": r["summary"],
            "metadata": r["metadata_json"],
            "ip_address": r["ip_address"],
            "request_id": r["request_id"],
            "created_at": _dt(r["created_at"]),
        }
        for r in rows
    ]


def _transform_customers(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [
        {
            "_id": r["id"],
            "tenant_id": r["tenant_id"],
            "customer_code": r["customer_code"],
            "name": r["name"],
            "phone": r["phone"],
            "phone_normalized": r["phone_normalized"],
            "email": r["email"],
            "address": r["address"],
            "tier": r["tier"],
            "notes": r["notes"],
            "is_archived": bool(r["is_archived"]),
            "last_visit_date": r["last_visit_date"],
            "created_by_user_id": r["created_by_user_id"],
            "created_at": _dt(r["created_at"]),
            "updated_at": _dt(r["updated_at"]),
        }
        for r in rows
    ]


def _transform_measurements(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [
        {
            "_id": r["id"],
            "tenant_id": r["tenant_id"],
            "customer_id": r["customer_id"],
            "version_number": int(r["version_number"]),
            "version_label": r["version_label"],
            "recorded_date": r["recorded_date"],
            "session_label": r["session_label"],
            "garment_category": r["garment_category"],
            "unit": r["unit"],
            "chest_bust": to_decimal128(r["chest_bust"]),
            "waist": to_decimal128(r["waist"]),
            "length": to_decimal128(r["length"]),
            "shoulder": to_decimal128(r["shoulder"]),
            "sleeve": to_decimal128(r["sleeve"]),
            "hip": to_decimal128(r["hip"]),
            "fit_notes": r["fit_notes"],
            "recorded_by_user_id": r["recorded_by_user_id"],
            "recorded_by_name": r["recorded_by_name"],
            "created_at": _dt(r["created_at"]),
        }
        for r in rows
    ]


def _transform_orders(
    order_rows: list[dict[str, Any]],
    history_rows: list[dict[str, Any]],
    revision_rows: list[dict[str, Any]],
    reference_rows: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    history_by_order: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for h in history_rows:
        history_by_order[h["order_id"]].append(
            {
                "id": h["id"],
                "from_status": h["from_status"],
                "to_status": h["to_status"],
                "actor_user_id": h["actor_user_id"],
                "actor_name": h["actor_name"],
                "note": h["note"],
                "created_at": _dt(h["created_at"]),
            }
        )
    for items in history_by_order.values():
        items.sort(key=lambda x: x["created_at"], reverse=True)

    revisions_by_order: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for rev in revision_rows:
        revisions_by_order[rev["order_id"]].append(
            {
                "id": rev["id"],
                "revision_number": int(rev["revision_number"]),
                "revision_label": rev["revision_label"],
                "instructions": rev["instructions"],
                "updated_by_user_id": rev["updated_by_user_id"],
                "updated_by_name": rev["updated_by_name"],
                "created_at": _dt(rev["created_at"]),
            }
        )
    for items in revisions_by_order.values():
        items.sort(key=lambda x: x["revision_number"], reverse=True)

    refs_by_order: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for ref in reference_rows:
        refs_by_order[ref["order_id"]].append(
            {
                "id": ref["id"],
                "title": ref["title"],
                "reference_url": ref["reference_url"],
                "ref_type": ref["ref_type"],
                "uploaded_by_user_id": ref["uploaded_by_user_id"],
                "uploaded_by_name": ref["uploaded_by_name"],
                "created_at": _dt(ref["created_at"]),
            }
        )
    for items in refs_by_order.values():
        items.sort(key=lambda x: x["created_at"], reverse=True)

    docs: list[dict[str, Any]] = []
    for r in order_rows:
        order_id = r["id"]
        design_notes = r["design_notes_json"]
        if not isinstance(design_notes, list):
            design_notes = []
        docs.append(
            {
                "_id": order_id,
                "tenant_id": r["tenant_id"],
                "order_number": r["order_number"],
                "customer_id": r["customer_id"],
                "measurement_version_id": r["measurement_version_id"],
                "measurement_version_label": r["measurement_version_label"],
                "garment_category": r["garment_category"],
                "order_date": r["order_date"],
                "promised_date": r["promised_date"],
                "original_promised_date": r["original_promised_date"],
                "promised_time_label": r["promised_time_label"],
                "priority": r["priority"],
                "stage": r["stage"],
                "assigned_membership_id": r["assigned_membership_id"],
                "agreed_price": to_decimal128(r["agreed_price"]),
                "design_notes": [str(n) for n in design_notes],
                "status_history": history_by_order.get(order_id, []),
                "design_revisions": revisions_by_order.get(order_id, []),
                "design_references": refs_by_order.get(order_id, []),
                "cancellation_reason": r["cancellation_reason"],
                "handover_notes": r["handover_notes"],
                "delivered_at": _dt(r["delivered_at"]),
                "delivered_by_name": r["delivered_by_name"],
                "idempotency_key": r["idempotency_key"],
                "created_by_user_id": r["created_by_user_id"],
                "created_at": _dt(r["created_at"]),
                "updated_at": _dt(r["updated_at"]),
            }
        )
    return docs


def run_migration(*, batch_size: int = 500, dry_run: bool = False, skip_backup: bool = False) -> dict[str, Any]:
    load_dotenv(BACKEND_ROOT / ".env", override=False)

    pg_url = os.environ.get("DATABASE_URL", "").strip()
    mongo_uri = (os.environ.get("MONGODB_URI") or os.environ.get("MONGO_URI") or "").strip()
    mongo_db_name = os.environ.get("MONGODB_DB_NAME", "stitchease").strip() or "stitchease"

    if not pg_url:
        raise RuntimeError("DATABASE_URL is required for reading source PostgreSQL data.")
    if not mongo_uri:
        raise RuntimeError("MONGODB_URI (or MONGO_URI) is required for target MongoDB.")

    backup_file: str | None = None
    if not skip_backup and not dry_run:
        backup_path = backup_postgres()
        backup_file = str(backup_path)

    stats: dict[str, Any] = {
        "started_at": datetime.now(UTC).isoformat(),
        "dry_run": dry_run,
        "batch_size": batch_size,
        "target_db": mongo_db_name,
        "backup_file": backup_file,
        "collections": {},
    }

    with psycopg.connect(pg_url.replace("postgresql+psycopg://", "postgresql://", 1), connect_timeout=15) as conn:
        with conn.cursor() as cur:
            tenants_rows = _fetch_all_dicts(cur, "tenants")
            users_rows = _fetch_all_dicts(cur, "users")
            memberships_rows = _fetch_all_dicts(cur, "tenant_memberships")
            sessions_rows = _fetch_all_dicts(cur, "user_sessions")
            invitations_rows = _fetch_all_dicts(cur, "staff_invitations")
            reset_rows = _fetch_all_dicts(cur, "password_reset_tokens")
            audit_rows = _fetch_all_dicts(cur, "audit_events")
            customer_rows = _fetch_all_dicts(cur, "customers")
            measurement_rows = _fetch_all_dicts(cur, "measurement_versions")
            order_rows = _fetch_all_dicts(cur, "orders")
            order_history_rows = _fetch_all_dicts(cur, "order_status_history")
            order_revision_rows = _fetch_all_dicts(cur, "order_design_revisions")
            order_reference_rows = _fetch_all_dicts(cur, "order_design_references")

    payload_map = [
        (COL_TENANTS, _transform_tenants(tenants_rows)),
        (COL_USERS, _transform_users(users_rows)),
        (COL_TENANT_MEMBERSHIPS, _transform_memberships(memberships_rows)),
        (COL_USER_SESSIONS, _transform_sessions(sessions_rows)),
        (COL_STAFF_INVITATIONS, _transform_invitations(invitations_rows)),
        (COL_PASSWORD_RESET_TOKENS, _transform_reset_tokens(reset_rows)),
        (COL_AUDIT_EVENTS, _transform_audit_events(audit_rows)),
        (COL_CUSTOMERS, _transform_customers(customer_rows)),
        (COL_MEASUREMENT_VERSIONS, _transform_measurements(measurement_rows)),
        (
            COL_ORDERS,
            _transform_orders(
                order_rows, order_history_rows, order_revision_rows, order_reference_rows
            ),
        ),
    ]

    client = build_mongo_client(mongo_uri, connect_timeout_ms=15000, server_selection_timeout_ms=15000)
    try:
        database = client[mongo_db_name]
        if not dry_run:
            ensure_indexes_and_validators(database)

        for col_name, docs in payload_map:
            _upsert_in_batches(
                database[col_name],
                docs,
                batch_size=batch_size,
                dry_run=dry_run,
                stats=stats,
            )
    finally:
        client.close()

    stats["finished_at"] = datetime.now(UTC).isoformat()
    stats["total_succeeded"] = sum(c["succeeded"] for c in stats["collections"].values())
    stats["total_failed"] = sum(c["failed"] for c in stats["collections"].values())

    if not dry_run:
        BACKUP_DIR.mkdir(parents=True, exist_ok=True)
        ts = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
        report_path = BACKUP_DIR / f"migration_log_{ts}.json"
        report_path.write_text(json.dumps(stats, indent=2), encoding="utf-8")
        stats["log_file"] = str(report_path)

    return stats


def main() -> int:
    parser = argparse.ArgumentParser(description="Migrate PostgreSQL data to MongoDB.")
    parser.add_argument("--batch-size", type=int, default=500, help="Documents per bulk_write batch.")
    parser.add_argument("--dry-run", action="store_true", help="Transform only; do not write to MongoDB.")
    parser.add_argument("--skip-backup", action="store_true", help="Skip creating pre-migration PG backup.")
    args = parser.parse_args()

    try:
        stats = run_migration(
            batch_size=max(1, args.batch_size),
            dry_run=args.dry_run,
            skip_backup=args.skip_backup,
        )
        print(json.dumps(stats, indent=2))
        return 0 if stats["total_failed"] == 0 else 1
    except Exception as exc:
        print(f"Migration failed: {type(exc).__name__}: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
