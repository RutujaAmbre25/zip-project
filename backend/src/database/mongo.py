"""Shared MongoDB (PyMongo) connectivity, schema validators, indexes, and type helpers."""

from __future__ import annotations

import contextlib
import threading
import uuid
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

from bson.decimal128 import Decimal128
from flask import Flask
from pymongo import ASCENDING, DESCENDING, MongoClient
from pymongo.collection import Collection
from pymongo.database import Database
from pymongo.errors import CollectionInvalid, PyMongoError

from src.common.logging import get_logger

logger = get_logger("database")

# Collection names (13 SQL app tables -> 10 MongoDB collections).
COL_TENANTS = "tenants"
COL_USERS = "users"
COL_TENANT_MEMBERSHIPS = "tenant_memberships"
COL_USER_SESSIONS = "user_sessions"
COL_STAFF_INVITATIONS = "staff_invitations"
COL_PASSWORD_RESET_TOKENS = "password_reset_tokens"
COL_AUDIT_EVENTS = "audit_events"
COL_CUSTOMERS = "customers"
COL_MEASUREMENT_VERSIONS = "measurement_versions"
COL_ORDERS = "orders"

ALL_COLLECTIONS: tuple[str, ...] = (
    COL_TENANTS,
    COL_USERS,
    COL_TENANT_MEMBERSHIPS,
    COL_USER_SESSIONS,
    COL_STAFF_INVITATIONS,
    COL_PASSWORD_RESET_TOKENS,
    COL_AUDIT_EVENTS,
    COL_CUSTOMERS,
    COL_MEASUREMENT_VERSIONS,
    COL_ORDERS,
)

# JSON Schema validators enforced by MongoDB.
COLLECTION_VALIDATORS: dict[str, dict[str, Any]] = {
    COL_TENANTS: {
        "$jsonSchema": {
            "bsonType": "object",
            "required": [
                "_id",
                "name",
                "slug",
                "phone",
                "currency",
                "time_zone",
                "default_unit",
                "language",
                "reminder_lead_days",
                "allow_overpayment",
                "status",
                "created_at",
                "updated_at",
            ],
            "properties": {
                "_id": {"bsonType": "string"},
                "name": {"bsonType": "string"},
                "subtitle": {"bsonType": "string"},
                "slug": {"bsonType": "string"},
                "phone": {"bsonType": "string"},
                "email": {"bsonType": "string"},
                "address": {"bsonType": "string"},
                "currency": {"enum": ["INR", "USD", "EUR", "GBP"]},
                "time_zone": {"bsonType": "string"},
                "default_unit": {"enum": ["in", "cm"]},
                "language": {"enum": ["en", "es", "fr", "hi", "mr"]},
                "reminder_lead_days": {"bsonType": ["int", "long"]},
                "allow_overpayment": {"bsonType": "bool"},
                "status": {"bsonType": "string"},
                "created_at": {"bsonType": "date"},
                "updated_at": {"bsonType": "date"},
            },
        }
    },
    COL_USERS: {
        "$jsonSchema": {
            "bsonType": "object",
            "required": [
                "_id",
                "email",
                "full_name",
                "password_hash",
                "is_active",
                "created_at",
                "updated_at",
            ],
            "properties": {
                "_id": {"bsonType": "string"},
                "email": {"bsonType": "string"},
                "full_name": {"bsonType": "string"},
                "password_hash": {"bsonType": "string"},
                "is_active": {"bsonType": "bool"},
                "created_at": {"bsonType": "date"},
                "updated_at": {"bsonType": "date"},
            },
        }
    },
    COL_TENANT_MEMBERSHIPS: {
        "$jsonSchema": {
            "bsonType": "object",
            "required": [
                "_id",
                "tenant_id",
                "user_id",
                "role",
                "title",
                "specialty",
                "status",
                "created_at",
                "updated_at",
            ],
            "properties": {
                "_id": {"bsonType": "string"},
                "tenant_id": {"bsonType": "string"},
                "user_id": {"bsonType": "string"},
                "role": {"enum": ["Owner", "Manager", "Designer", "Worker", "Cashier"]},
                "title": {"bsonType": "string"},
                "specialty": {"bsonType": "string"},
                "status": {"enum": ["active", "deactivated"]},
                "created_at": {"bsonType": "date"},
                "updated_at": {"bsonType": "date"},
            },
        }
    },
    COL_USER_SESSIONS: {
        "$jsonSchema": {
            "bsonType": "object",
            "required": [
                "_id",
                "token_hash",
                "user_id",
                "tenant_id",
                "membership_id",
                "expires_at",
                "created_at",
                "last_seen_at",
            ],
            "properties": {
                "_id": {"bsonType": "string"},
                "token_hash": {"bsonType": "string"},
                "user_id": {"bsonType": "string"},
                "tenant_id": {"bsonType": "string"},
                "membership_id": {"bsonType": "string"},
                "expires_at": {"bsonType": "date"},
                "revoked_at": {"bsonType": ["date", "null"]},
                "ip_address": {"bsonType": ["string", "null"]},
                "user_agent": {"bsonType": ["string", "null"]},
                "created_at": {"bsonType": "date"},
                "last_seen_at": {"bsonType": "date"},
            },
        }
    },
    COL_STAFF_INVITATIONS: {
        "$jsonSchema": {
            "bsonType": "object",
            "required": [
                "_id",
                "tenant_id",
                "email",
                "full_name",
                "role",
                "token_hash",
                "expires_at",
                "created_at",
            ],
            "properties": {
                "_id": {"bsonType": "string"},
                "tenant_id": {"bsonType": "string"},
                "email": {"bsonType": "string"},
                "full_name": {"bsonType": "string"},
                "title": {"bsonType": "string"},
                "specialty": {"bsonType": "string"},
                "role": {"enum": ["Owner", "Manager", "Designer", "Worker", "Cashier"]},
                "token_hash": {"bsonType": "string"},
                "invited_by_user_id": {"bsonType": ["string", "null"]},
                "expires_at": {"bsonType": "date"},
                "accepted_at": {"bsonType": ["date", "null"]},
                "revoked_at": {"bsonType": ["date", "null"]},
                "created_at": {"bsonType": "date"},
            },
        }
    },
    COL_PASSWORD_RESET_TOKENS: {
        "$jsonSchema": {
            "bsonType": "object",
            "required": ["_id", "user_id", "token_hash", "expires_at", "created_at"],
            "properties": {
                "_id": {"bsonType": "string"},
                "user_id": {"bsonType": "string"},
                "token_hash": {"bsonType": "string"},
                "expires_at": {"bsonType": "date"},
                "used_at": {"bsonType": ["date", "null"]},
                "created_at": {"bsonType": "date"},
            },
        }
    },
    COL_AUDIT_EVENTS: {
        "$jsonSchema": {
            "bsonType": "object",
            "required": [
                "_id",
                "tenant_id",
                "actor_name",
                "actor_role",
                "action",
                "category",
                "target",
                "summary",
                "created_at",
            ],
            "properties": {
                "_id": {"bsonType": "string"},
                "tenant_id": {"bsonType": "string"},
                "actor_user_id": {"bsonType": ["string", "null"]},
                "actor_name": {"bsonType": "string"},
                "actor_role": {"bsonType": "string"},
                "action": {"bsonType": "string"},
                "category": {"bsonType": "string"},
                "target": {"bsonType": "string"},
                "summary": {"bsonType": "string"},
                "metadata": {"bsonType": ["object", "null"]},
                "ip_address": {"bsonType": ["string", "null"]},
                "request_id": {"bsonType": ["string", "null"]},
                "created_at": {"bsonType": "date"},
            },
        }
    },
    COL_CUSTOMERS: {
        "$jsonSchema": {
            "bsonType": "object",
            "required": [
                "_id",
                "tenant_id",
                "customer_code",
                "name",
                "phone",
                "phone_normalized",
                "tier",
                "is_archived",
                "last_visit_date",
                "created_at",
                "updated_at",
            ],
            "properties": {
                "_id": {"bsonType": "string"},
                "tenant_id": {"bsonType": "string"},
                "customer_code": {"bsonType": "string"},
                "name": {"bsonType": "string"},
                "phone": {"bsonType": "string"},
                "phone_normalized": {"bsonType": "string"},
                "email": {"bsonType": "string"},
                "address": {"bsonType": "string"},
                "tier": {"enum": ["Standard", "VIP"]},
                "notes": {"bsonType": "string"},
                "is_archived": {"bsonType": "bool"},
                "last_visit_date": {"bsonType": "string"},
                "created_by_user_id": {"bsonType": ["string", "null"]},
                "created_at": {"bsonType": "date"},
                "updated_at": {"bsonType": "date"},
            },
        }
    },
    COL_MEASUREMENT_VERSIONS: {
        "$jsonSchema": {
            "bsonType": "object",
            "required": [
                "_id",
                "tenant_id",
                "customer_id",
                "version_number",
                "version_label",
                "recorded_date",
                "garment_category",
                "unit",
                "chest_bust",
                "waist",
                "length",
                "recorded_by_name",
                "created_at",
            ],
            "properties": {
                "_id": {"bsonType": "string"},
                "tenant_id": {"bsonType": "string"},
                "customer_id": {"bsonType": "string"},
                "version_number": {"bsonType": ["int", "long"]},
                "version_label": {"bsonType": "string"},
                "recorded_date": {"bsonType": "string"},
                "session_label": {"bsonType": "string"},
                "garment_category": {"bsonType": "string"},
                "unit": {"enum": ["in", "cm"]},
                "chest_bust": {"bsonType": "decimal"},
                "waist": {"bsonType": "decimal"},
                "length": {"bsonType": "decimal"},
                "shoulder": {"bsonType": ["decimal", "null"]},
                "sleeve": {"bsonType": ["decimal", "null"]},
                "hip": {"bsonType": ["decimal", "null"]},
                "fit_notes": {"bsonType": "string"},
                "recorded_by_user_id": {"bsonType": ["string", "null"]},
                "recorded_by_name": {"bsonType": "string"},
                "created_at": {"bsonType": "date"},
            },
        }
    },
    COL_ORDERS: {
        "$jsonSchema": {
            "bsonType": "object",
            "required": [
                "_id",
                "tenant_id",
                "order_number",
                "customer_id",
                "measurement_version_label",
                "garment_category",
                "order_date",
                "promised_date",
                "original_promised_date",
                "priority",
                "stage",
                "agreed_price",
                "design_notes",
                "status_history",
                "design_revisions",
                "design_references",
                "created_at",
                "updated_at",
            ],
            "properties": {
                "_id": {"bsonType": "string"},
                "tenant_id": {"bsonType": "string"},
                "order_number": {"bsonType": "string"},
                "customer_id": {"bsonType": "string"},
                "measurement_version_id": {"bsonType": ["string", "null"]},
                "measurement_version_label": {"bsonType": "string"},
                "garment_category": {"bsonType": "string"},
                "order_date": {"bsonType": "string"},
                "promised_date": {"bsonType": "string"},
                "original_promised_date": {"bsonType": "string"},
                "promised_time_label": {"bsonType": "string"},
                "priority": {"enum": ["Urgent", "Normal", "Low"]},
                "stage": {
                    "enum": [
                        "Measured",
                        "Cutting",
                        "Stitching",
                        "Fitting & Alteration",
                        "Quality Check",
                        "Ready",
                        "Delivered",
                        "Cancelled",
                    ]
                },
                "assigned_membership_id": {"bsonType": ["string", "null"]},
                "agreed_price": {"bsonType": "decimal"},
                "design_notes": {"bsonType": "array", "items": {"bsonType": "string"}},
                "status_history": {"bsonType": "array", "items": {"bsonType": "object"}},
                "design_revisions": {"bsonType": "array", "items": {"bsonType": "object"}},
                "design_references": {"bsonType": "array", "items": {"bsonType": "object"}},
                "cancellation_reason": {"bsonType": "string"},
                "handover_notes": {"bsonType": "string"},
                "delivered_at": {"bsonType": ["date", "null"]},
                "delivered_by_name": {"bsonType": ["string", "null"]},
                "idempotency_key": {"bsonType": ["string", "null"]},
                "created_by_user_id": {"bsonType": ["string", "null"]},
                "created_at": {"bsonType": "date"},
                "updated_at": {"bsonType": "date"},
            },
        }
    },
}


def new_id() -> str:
    """Generate a UUIDv4 string matching existing PostgreSQL IDs."""
    return str(uuid.uuid4())


def utcnow() -> datetime:
    """Return current timezone-aware UTC datetime."""
    return datetime.now(UTC)


def ensure_utc(dt: datetime) -> datetime:
    """Normalize naive datetimes to timezone-aware UTC."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def today_iso() -> str:
    """Return current UTC date as YYYY-MM-DD."""
    return datetime.now(UTC).strftime("%Y-%m-%d")


def to_decimal128(value: Decimal | float | int | str | None) -> Decimal128 | None:
    """Convert numeric values to BSON Decimal128 preserving exact 2-decimal precision."""
    if value is None:
        return None
    if isinstance(value, Decimal128):
        return value
    dec = Decimal(str(value)).quantize(Decimal("0.01"))
    return Decimal128(dec)


def from_decimal128_to_float(value: Decimal128 | Decimal | float | int | None) -> float | None:
    """Convert BSON Decimal128 (or Decimal) to float for JSON API responses."""
    if value is None:
        return None
    if isinstance(value, Decimal128):
        return float(value.to_decimal())
    return float(value)


def from_decimal128(value: Decimal128 | Decimal | float | int | None) -> Decimal | None:
    """Convert BSON Decimal128 to Python Decimal."""
    if value is None:
        return None
    if isinstance(value, Decimal128):
        return value.to_decimal()
    return Decimal(str(value))


def ensure_indexes_and_validators(database: Database[dict[str, Any]]) -> None:
    """Create collections with JSON Schema validators and all required indexes idempotently."""
    existing = set(database.list_collection_names())
    for col_name, validator in COLLECTION_VALIDATORS.items():
        if col_name not in existing:
            with contextlib.suppress(CollectionInvalid):
                database.create_collection(
                    col_name,
                    validator=validator,
                    validationLevel="strict",
                    validationAction="error",
                )
        else:
            database.command(
                "collMod",
                col_name,
                validator=validator,
                validationLevel="strict",
                validationAction="error",
            )

    # tenants
    database[COL_TENANTS].create_index([("slug", ASCENDING)], unique=True, name="uq_tenants_slug")

    # users
    database[COL_USERS].create_index([("email", ASCENDING)], unique=True, name="uq_users_email")

    # tenant_memberships
    memberships = database[COL_TENANT_MEMBERSHIPS]
    memberships.create_index(
        [("tenant_id", ASCENDING), ("user_id", ASCENDING)],
        unique=True,
        name="uq_tenant_memberships_tenant_user",
    )
    memberships.create_index([("user_id", ASCENDING)], name="ix_tenant_memberships_user_id")
    memberships.create_index(
        [("tenant_id", ASCENDING), ("status", ASCENDING)],
        name="ix_tenant_memberships_tenant_status",
    )

    # user_sessions
    sessions = database[COL_USER_SESSIONS]
    sessions.create_index(
        [("token_hash", ASCENDING)], unique=True, name="uq_user_sessions_token_hash"
    )
    sessions.create_index([("user_id", ASCENDING)], name="ix_user_sessions_user_id")
    sessions.create_index([("membership_id", ASCENDING)], name="ix_user_sessions_membership_id")
    sessions.create_index(
        [("tenant_id", ASCENDING), ("user_id", ASCENDING)],
        name="ix_user_sessions_tenant_user",
    )

    # staff_invitations
    invites = database[COL_STAFF_INVITATIONS]
    invites.create_index(
        [("token_hash", ASCENDING)], unique=True, name="uq_staff_invitations_token_hash"
    )
    invites.create_index([("email", ASCENDING)], name="ix_staff_invitations_email")
    invites.create_index(
        [("tenant_id", ASCENDING), ("email", ASCENDING)],
        name="ix_staff_invitations_tenant_email",
    )

    # password_reset_tokens
    resets = database[COL_PASSWORD_RESET_TOKENS]
    resets.create_index(
        [("token_hash", ASCENDING)], unique=True, name="uq_password_reset_tokens_token_hash"
    )
    resets.create_index([("user_id", ASCENDING)], name="ix_password_reset_tokens_user_id")

    # audit_events
    audits = database[COL_AUDIT_EVENTS]
    audits.create_index(
        [("tenant_id", ASCENDING), ("created_at", DESCENDING)],
        name="ix_audit_events_tenant_created",
    )

    # customers
    customers = database[COL_CUSTOMERS]
    customers.create_index(
        [("tenant_id", ASCENDING), ("customer_code", ASCENDING)],
        unique=True,
        name="uq_customers_tenant_code",
    )
    customers.create_index(
        [("tenant_id", ASCENDING), ("is_archived", ASCENDING)],
        name="ix_customers_tenant_archived",
    )
    customers.create_index(
        [("tenant_id", ASCENDING), ("phone_normalized", ASCENDING)],
        name="ix_customers_tenant_phone_norm",
    )
    customers.create_index(
        [("tenant_id", ASCENDING), ("name", ASCENDING)],
        name="ix_customers_tenant_name",
    )
    customers.create_index(
        [("tenant_id", ASCENDING), ("updated_at", DESCENDING)],
        name="ix_customers_tenant_updated",
    )

    # measurement_versions
    measurements = database[COL_MEASUREMENT_VERSIONS]
    measurements.create_index(
        [("customer_id", ASCENDING), ("version_number", DESCENDING)],
        unique=True,
        name="uq_measurement_versions_customer_ver",
    )
    measurements.create_index(
        [("tenant_id", ASCENDING), ("customer_id", ASCENDING), ("version_number", DESCENDING)],
        name="ix_measurement_versions_tenant_customer_ver",
    )

    # orders (with embedded status_history, design_revisions, design_references)
    orders = database[COL_ORDERS]
    orders.create_index(
        [("tenant_id", ASCENDING), ("order_number", ASCENDING)],
        unique=True,
        name="uq_orders_tenant_number",
    )
    # Partial unique index mirrors PostgreSQL UNIQUE (tenant_id, idempotency_key)
    # while allowing multiple documents with idempotency_key=None.
    orders.create_index(
        [("tenant_id", ASCENDING), ("idempotency_key", ASCENDING)],
        unique=True,
        partialFilterExpression={"idempotency_key": {"$type": "string"}},
        name="uq_orders_tenant_idempotency",
    )
    orders.create_index(
        [("tenant_id", ASCENDING), ("customer_id", ASCENDING)],
        name="ix_orders_tenant_customer",
    )
    orders.create_index(
        [("tenant_id", ASCENDING), ("stage", ASCENDING)],
        name="ix_orders_tenant_stage",
    )
    orders.create_index(
        [("tenant_id", ASCENDING), ("promised_date", ASCENDING)],
        name="ix_orders_tenant_promised",
    )
    orders.create_index(
        [("tenant_id", ASCENDING), ("assigned_membership_id", ASCENDING)],
        name="ix_orders_tenant_assignee",
    )
    orders.create_index(
        [("tenant_id", ASCENDING), ("created_at", DESCENDING)],
        name="ix_orders_tenant_created",
    )
    orders.create_index(
        [("tenant_id", ASCENDING), ("measurement_version_id", ASCENDING)],
        name="ix_orders_tenant_measurement",
    )


class _MongoState:
    """Thread-safe holder for the active Flask app's MongoClient and Database."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.client: MongoClient[dict[str, Any]] | None = None
        self.database: Database[dict[str, Any]] | None = None

    def configure(
        self, client: MongoClient[dict[str, Any]], database: Database[dict[str, Any]]
    ) -> None:
        with self._lock:
            self.client = client
            self.database = database

    def clear(self) -> MongoClient[dict[str, Any]] | None:
        with self._lock:
            old = self.client
            self.client = None
            self.database = None
            return old


_default_state = _MongoState()


def build_mongo_client(
    uri: str,
    *,
    max_pool_size: int = 20,
    min_pool_size: int = 1,
    connect_timeout_ms: int = 5000,
    server_selection_timeout_ms: int = 5000,
) -> MongoClient[dict[str, Any]]:
    """Construct a PyMongo client configured for timezone-aware UTC datetimes."""
    return MongoClient(
        uri,
        maxPoolSize=max_pool_size,
        minPoolSize=min_pool_size,
        connectTimeoutMS=connect_timeout_ms,
        serverSelectionTimeoutMS=server_selection_timeout_ms,
        tz_aware=True,
        tzinfo=UTC,
    )


def init_db(app: Flask) -> None:
    """Initialize MongoClient and attach database handle to Flask app extensions."""
    uri = str(app.config["MONGODB_URI"])
    db_name = str(app.config["MONGODB_DB_NAME"])
    max_pool = int(app.config.get("MONGODB_MAX_POOL_SIZE", 20))
    min_pool = int(app.config.get("MONGODB_MIN_POOL_SIZE", 1))
    timeout_ms = int(app.config.get("MONGODB_CONNECT_TIMEOUT_SECONDS", 5)) * 1000

    client = build_mongo_client(
        uri,
        max_pool_size=max_pool,
        min_pool_size=min_pool,
        connect_timeout_ms=timeout_ms,
        server_selection_timeout_ms=timeout_ms,
    )
    database = client[db_name]

    app.extensions["mongo_client"] = client
    app.extensions["mongo_db"] = database
    _default_state.configure(client, database)

    if app.config.get("MONGODB_INIT_INDEXES", True):
        try:
            ensure_indexes_and_validators(database)
            logger.info(
                "MongoDB indexes and schema validators ensured.", extra={"db_name": db_name}
            )
        except PyMongoError as exc:
            logger.warning(
                "Could not ensure MongoDB indexes on startup.",
                extra={"error_type": type(exc).__name__},
            )


def get_mongo_client(app: Flask | None = None) -> MongoClient[dict[str, Any]]:
    """Return the active MongoClient."""
    if app is not None:
        client = app.extensions.get("mongo_client")
        if client is not None:
            return client
    try:
        from flask import current_app, has_app_context

        if has_app_context():
            client = current_app.extensions.get("mongo_client")
            if client is not None:
                return client
    except RuntimeError:
        pass
    if _default_state.client is None:
        raise RuntimeError("MongoDB client has not been initialized.")
    return _default_state.client


def get_db(app: Flask | None = None) -> Database[dict[str, Any]]:
    """Return the active PyMongo Database handle."""
    if app is not None:
        database = app.extensions.get("mongo_db")
        if database is not None:
            return database
    try:
        from flask import current_app, has_app_context

        if has_app_context():
            database = current_app.extensions.get("mongo_db")
            if database is not None:
                return database
    except RuntimeError:
        pass
    if _default_state.database is None:
        raise RuntimeError("MongoDB database has not been initialized.")
    return _default_state.database


def get_collection(name: str, app: Flask | None = None) -> Collection[dict[str, Any]]:
    """Return a typed handle for a named MongoDB collection."""
    return get_db(app)[name]


def check_db_connection(app: Flask | None = None) -> tuple[bool, str | None]:
    """Verify MongoDB connectivity with a lightweight ping command.

    Returns (is_connected, safe_error_message). Never exposes connection credentials.
    """
    try:
        database = get_db(app)
        database.command("ping")
        return True, None
    except PyMongoError as exc:
        logger.warning(
            "Database connectivity check failed.",
            extra={"error_type": type(exc).__name__},
        )
        return False, "Database connection failed."
    except Exception as exc:
        logger.error(
            "Unexpected error during database connectivity check.",
            extra={"error_type": type(exc).__name__},
        )
        return False, "Database connection check encountered an unexpected error."


def close_db_connections(app: Flask) -> None:
    """Close the MongoClient connection pool during graceful shutdown."""
    try:
        client = app.extensions.pop("mongo_client", None)
        app.extensions.pop("mongo_db", None)
        if client is not None:
            client.close()
        if _default_state.client is client:
            _default_state.clear()
        logger.info("MongoDB client closed.")
    except Exception as exc:
        logger.warning(
            "Failed to close MongoDB client cleanly.",
            extra={"error_type": type(exc).__name__},
        )
