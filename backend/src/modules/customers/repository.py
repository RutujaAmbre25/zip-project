"""Tenant-scoped MongoDB repository queries for customers and measurements."""

from __future__ import annotations

import re
from collections import defaultdict
from typing import Any

from pymongo import DESCENDING

from src.database.mongo import (
    COL_CUSTOMERS,
    COL_MEASUREMENT_VERSIONS,
    get_collection,
)
from src.modules.customers.models import Customer, MeasurementVersion


def get_customer_by_id(tenant_id: str, customer_id: str) -> Customer | None:
    doc = get_collection(COL_CUSTOMERS).find_one({"_id": customer_id, "tenant_id": tenant_id})
    return Customer.from_doc(doc) if doc else None


def get_customers_by_ids(tenant_id: str, customer_ids: list[str]) -> dict[str, Customer]:
    if not customer_ids:
        return {}
    docs = get_collection(COL_CUSTOMERS).find(
        {"tenant_id": tenant_id, "_id": {"$in": list(set(customer_ids))}}
    )
    return {str(d["_id"]): Customer.from_doc(d) for d in docs}


def list_customers(
    tenant_id: str,
    *,
    status: str = "active",
    tier: str = "",
    search: str = "",
    limit: int = 100,
    offset: int = 0,
) -> tuple[list[Customer], int]:
    query: dict[str, Any] = {"tenant_id": tenant_id}

    if status == "active":
        query["is_archived"] = False
    elif status == "archived":
        query["is_archived"] = True

    if tier:
        query["tier"] = tier

    if search:
        regex = {"$regex": re.escape(search), "$options": "i"}
        digits = "".join(ch for ch in search if ch.isdigit())
        conditions: list[dict[str, Any]] = [
            {"name": regex},
            {"phone": regex},
            {"email": regex},
            {"customer_code": regex},
        ]
        if digits:
            conditions.append({"phone_normalized": {"$regex": re.escape(digits)}})
        query["$or"] = conditions

    col = get_collection(COL_CUSTOMERS)
    total = col.count_documents(query)
    docs = col.find(query).sort("updated_at", DESCENDING).skip(offset).limit(limit)
    return [Customer.from_doc(d) for d in docs], total


def find_duplicate_candidates(
    tenant_id: str,
    *,
    phone_normalized: str,
    email: str,
    name: str,
) -> list[Customer]:
    conditions: list[dict[str, Any]] = [{"phone_normalized": phone_normalized}]
    if email:
        conditions.append({"email": {"$regex": f"^{re.escape(email)}$", "$options": "i"}})
    conditions.append({"name": {"$regex": f"^{re.escape(name)}$", "$options": "i"}})

    docs = (
        get_collection(COL_CUSTOMERS)
        .find({"tenant_id": tenant_id, "$or": conditions})
        .limit(5)
    )
    return [Customer.from_doc(d) for d in docs]


def next_customer_code(tenant_id: str) -> str:
    col = get_collection(COL_CUSTOMERS)
    count = col.count_documents({"tenant_id": tenant_id})
    candidate_num = 1001 + int(count)
    while (
        col.find_one(
            {"tenant_id": tenant_id, "customer_code": f"CUS-{candidate_num}"},
            {"_id": 1},
        )
        is not None
    ):
        candidate_num += 1
    return f"CUS-{candidate_num}"


def list_measurements_for_customer(tenant_id: str, customer_id: str) -> list[MeasurementVersion]:
    docs = (
        get_collection(COL_MEASUREMENT_VERSIONS)
        .find({"tenant_id": tenant_id, "customer_id": customer_id})
        .sort("version_number", DESCENDING)
    )
    return [MeasurementVersion.from_doc(d) for d in docs]


def get_measurements_map_for_customers(
    tenant_id: str, customer_ids: list[str]
) -> dict[str, list[MeasurementVersion]]:
    if not customer_ids:
        return {}
    grouped: dict[str, list[MeasurementVersion]] = defaultdict(list)
    docs = (
        get_collection(COL_MEASUREMENT_VERSIONS)
        .find({"tenant_id": tenant_id, "customer_id": {"$in": list(set(customer_ids))}})
        .sort("version_number", DESCENDING)
    )
    for d in docs:
        mv = MeasurementVersion.from_doc(d)
        grouped[mv.customer_id].append(mv)
    return grouped


def get_measurement_by_id(
    tenant_id: str, customer_id: str, measurement_id: str
) -> MeasurementVersion | None:
    doc = get_collection(COL_MEASUREMENT_VERSIONS).find_one(
        {"_id": measurement_id, "tenant_id": tenant_id, "customer_id": customer_id}
    )
    return MeasurementVersion.from_doc(doc) if doc else None


def get_measurement_by_id_for_tenant(
    tenant_id: str, measurement_id: str
) -> MeasurementVersion | None:
    doc = get_collection(COL_MEASUREMENT_VERSIONS).find_one(
        {"_id": measurement_id, "tenant_id": tenant_id}
    )
    return MeasurementVersion.from_doc(doc) if doc else None


def next_measurement_version_number(tenant_id: str, customer_id: str) -> int:
    doc = get_collection(COL_MEASUREMENT_VERSIONS).find_one(
        {"tenant_id": tenant_id, "customer_id": customer_id},
        {"version_number": 1},
        sort=[("version_number", DESCENDING)],
    )
    current_max = int(doc["version_number"]) if doc else 0
    return current_max + 1
