"""Create a full read-only JSON backup of all PostgreSQL tables before migration.

Usage:
    python scripts/backup_postgres.py
"""

from __future__ import annotations

import json
import os
import sys
from datetime import UTC, date, datetime
from decimal import Decimal
from pathlib import Path
from typing import Any

import psycopg
from dotenv import load_dotenv

BACKEND_ROOT = Path(__file__).resolve().parents[1]
BACKUP_DIR = BACKEND_ROOT / "backups"


def _json_default(value: Any) -> Any:
    if isinstance(value, datetime):
        return value.astimezone(UTC).isoformat() if value.tzinfo else value.replace(tzinfo=UTC).isoformat()
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, Decimal):
        return str(value)
    if isinstance(value, (bytes, bytearray)):
        return value.hex()
    return str(value)


def _normalize_pg_url(raw_url: str) -> str:
    return raw_url.replace("postgresql+psycopg://", "postgresql://", 1)


def backup_postgres(*, output_path: Path | None = None) -> Path:
    """Export all public schema tables and row data from PostgreSQL to a JSON file."""
    load_dotenv(BACKEND_ROOT / ".env", override=False)
    raw_url = os.environ.get("DATABASE_URL", "").strip()
    if not raw_url:
        raise RuntimeError("DATABASE_URL is not set in backend/.env or environment.")

    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    timestamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
    target = output_path or (BACKUP_DIR / f"postgres_backup_{timestamp}.json")

    snapshot: dict[str, Any] = {
        "created_at": datetime.now(UTC).isoformat(),
        "source_engine": "postgresql",
        "tables": {},
    }

    with psycopg.connect(_normalize_pg_url(raw_url), connect_timeout=15) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT version()")
            snapshot["postgres_version"] = cur.fetchone()[0]
            cur.execute(
                "SELECT table_name FROM information_schema.tables "
                "WHERE table_schema = 'public' ORDER BY table_name"
            )
            tables = [row[0] for row in cur.fetchall()]

            total_rows = 0
            for table in tables:
                cur.execute(
                    "SELECT column_name, data_type, is_nullable "
                    "FROM information_schema.columns "
                    "WHERE table_schema = 'public' AND table_name = %s "
                    "ORDER BY ordinal_position",
                    (table,),
                )
                columns_meta = [
                    {"name": r[0], "data_type": r[1], "is_nullable": r[2] == "YES"}
                    for r in cur.fetchall()
                ]
                col_names = [c["name"] for c in columns_meta]

                cur.execute(f'SELECT * FROM "{table}"')
                rows = [dict(zip(col_names, row, strict=True)) for row in cur.fetchall()]
                total_rows += len(rows)

                snapshot["tables"][table] = {
                    "row_count": len(rows),
                    "columns": columns_meta,
                    "rows": rows,
                }

            snapshot["table_count"] = len(tables)
            snapshot["total_rows"] = total_rows

    target.write_text(json.dumps(snapshot, indent=2, default=_json_default), encoding="utf-8")
    return target


def main() -> int:
    try:
        path = backup_postgres()
        data = json.loads(path.read_text(encoding="utf-8"))
        print(
            f"Backup complete: {path} "
            f"({data['table_count']} tables, {data['total_rows']} total rows)."
        )
        return 0
    except Exception as exc:
        print(f"Backup failed: {type(exc).__name__}: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
