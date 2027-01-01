"""Tenant-scoped MongoDB queries for Module 3 Orders & Designer Studio."""

from __future__ import annotations

import re
from typing import Any

from pymongo import ASCENDING, DESCENDING

from src.database.mongo import (
    COL_CUSTOMERS,
    COL_ORDERS,
    COL_TENANT_MEMBERSHIPS,
    COL_USERS,
    get_collection,
)
from src.modules.auth.models import TenantMembership, User
from src.modules.orders.models import Order


def get_order_by_id(tenant_id: str, order_id: str) -> Order | None:
    doc = get_collection(COL_ORDERS).find_one({"_id": order_id, "tenant_id": tenant_id})
    return Order.from_doc(doc) if doc else None


def get_order_by_idempotency_key(tenant_id: str, key: str) -> Order | None:
    doc = get_collection(COL_ORDERS).find_one({"tenant_id": tenant_id, "idempotency_key": key})
    return Order.from_doc(doc) if doc else None


def list_orders(
    tenant_id: str,
    *,
    stage: str = "",
    priority: str = "",
    search: str = "",
    customer_id: str = "",
    assigned_membership_id: str = "",
    limit: int = 100,
    offset: int = 0,
) -> tuple[list[Order], int]:
    query: dict[str, Any] = {"tenant_id": tenant_id}

    if stage:
        query["stage"] = stage
    if priority:
        query["priority"] = priority
    if customer_id:
        query["customer_id"] = customer_id
    if assigned_membership_id:
        query["assigned_membership_id"] = assigned_membership_id
    if search:
        regex = {"$regex": re.escape(search), "$options": "i"}
        # Match customers in this tenant so search works identically to the SQL JOIN.
        matching_customers = get_collection(COL_CUSTOMERS).find(
            {
                "tenant_id": tenant_id,
                "$or": [
                    {"name": regex},
                    {"phone": regex},
                    {"customer_code": regex},
                ],
            },
            {"_id": 1},
        )
        matched_customer_ids = [str(d["_id"]) for d in matching_customers]

        or_conditions: list[dict[str, Any]] = [
            {"order_number": regex},
            {"garment_category": regex},
        ]
        if matched_customer_ids:
            or_conditions.append({"customer_id": {"$in": matched_customer_ids}})
        query["$or"] = or_conditions

    col = get_collection(COL_ORDERS)
    total = col.count_documents(query)
    docs = col.find(query).sort("created_at", DESCENDING).skip(offset).limit(limit)
    return [Order.from_doc(d) for d in docs], total


def next_order_number(tenant_id: str) -> str:
    col = get_collection(COL_ORDERS)
    count = col.count_documents({"tenant_id": tenant_id})
    candidate_num = 1001 + int(count)
    while (
        col.find_one(
            {"tenant_id": tenant_id, "order_number": f"ORD-{candidate_num}"},
            {"_id": 1},
        )
        is not None
    ):
        candidate_num += 1
    return f"ORD-{candidate_num}"


def next_design_revision_number(order: Order) -> int:
    if not order.design_revisions:
        return 1
    return max(r.revision_number for r in order.design_revisions) + 1


def get_active_membership(tenant_id: str, membership_id: str) -> TenantMembership | None:
    doc = get_collection(COL_TENANT_MEMBERSHIPS).find_one(
        {"_id": membership_id, "tenant_id": tenant_id, "status": "active"}
    )
    return TenantMembership.from_doc(doc) if doc else None


def get_assignees_map(
    tenant_id: str, membership_ids: list[str]
) -> dict[str, tuple[TenantMembership, User]]:
    unique_ids = list({mid for mid in membership_ids if mid})
    if not unique_ids:
        return {}
    mem_docs = list(
        get_collection(COL_TENANT_MEMBERSHIPS).find(
            {"tenant_id": tenant_id, "_id": {"$in": unique_ids}}
        )
    )
    if not mem_docs:
        return {}
    user_ids = [str(m["user_id"]) for m in mem_docs]
    user_docs = get_collection(COL_USERS).find({"_id": {"$in": user_ids}})
    users_by_id = {str(u["_id"]): User.from_doc(u) for u in user_docs}

    result: dict[str, tuple[TenantMembership, User]] = {}
    for m_doc in mem_docs:
        user = users_by_id.get(str(m_doc["user_id"]))
        if user is not None:
            m = TenantMembership.from_doc(m_doc)
            result[m.id] = (m, user)
    return result


def list_assignable_staff(tenant_id: str) -> list[tuple[TenantMembership, User]]:
    mem_docs = list(
        get_collection(COL_TENANT_MEMBERSHIPS).find(
            {"tenant_id": tenant_id, "status": "active"}
        )
    )
    if not mem_docs:
        return []
    user_ids = [str(m["user_id"]) for m in mem_docs]
    user_docs = (
        get_collection(COL_USERS)
        .find({"_id": {"$in": user_ids}, "is_active": True})
        .sort("full_name", ASCENDING)
    )
    users_by_id = {str(u["_id"]): User.from_doc(u) for u in user_docs}

    pairs: list[tuple[TenantMembership, User]] = []
    for m_doc in mem_docs:
        user = users_by_id.get(str(m_doc["user_id"]))
        if user is not None:
            pairs.append((TenantMembership.from_doc(m_doc), user))
    pairs.sort(key=lambda pair: pair[1].full_name.lower())
    return pairs
