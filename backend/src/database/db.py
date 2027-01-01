"""Backward-compatible re-export of MongoDB database helpers."""

from src.database.mongo import (
    check_db_connection,
    close_db_connections,
    ensure_indexes_and_validators,
    get_collection,
    get_db,
    get_mongo_client,
    init_db,
)

__all__ = [
    "check_db_connection",
    "close_db_connections",
    "ensure_indexes_and_validators",
    "get_collection",
    "get_db",
    "get_mongo_client",
    "init_db",
]
