"""Comprehensive tests for Module 3: Orders, Lifecycle Transitions, and Designer Studio."""

from __future__ import annotations

from collections.abc import Generator
from typing import Any

import pytest
from bson.decimal128 import Decimal128
from flask import Flask
from flask.testing import FlaskClient

from src.database import COL_ORDERS, get_db
from src.modules.auth.security import rate_limiter


@pytest.fixture()
def mod3_app(app: Flask) -> Generator[Flask, None, None]:
    rate_limiter.reset()
    yield app
    rate_limiter.reset()


@pytest.fixture()
def client(mod3_app: Flask) -> FlaskClient:
    return mod3_app.test_client()


def _hdr(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _register_shop(client: FlaskClient, email: str, shop_name: str) -> dict[str, Any]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "shopName": shop_name,
            "ownerName": "Shop Owner",
            "email": email,
            "phone": "+91 98200 12345",
            "password": "Password123",
            "currency": "INR",
            "defaultUnit": "in",
            "language": "en",
            "timeZone": "Asia/Kolkata",
        },
    )
    assert res.status_code == 201
    return res.get_json()["data"]


def _invite_and_accept(
    client: FlaskClient, owner_token: str, email: str, role: str
) -> dict[str, Any]:
    inv = client.post(
        "/api/v1/staff/invitations",
        headers=_hdr(owner_token),
        json={"email": email, "fullName": f"{role} Staff", "role": role},
    )
    assert inv.status_code == 201
    acc = client.post(
        "/api/v1/auth/invitations/accept",
        json={"token": inv.get_json()["data"]["inviteToken"], "password": "Password123"},
    )
    assert acc.status_code == 201
    return acc.get_json()["data"]


def _create_customer_with_v1(
    client: FlaskClient, token: str, name: str, phone: str
) -> tuple[str, str]:
    cust = client.post(
        "/api/v1/customers",
        headers=_hdr(token),
        json={"name": name, "phone": phone, "tier": "VIP"},
    ).get_json()["data"]
    mv = client.post(
        f"/api/v1/customers/{cust['id']}/measurements",
        headers=_hdr(token),
        json={
            "garmentCategory": "Three-Piece Suit",
            "unit": "in",
            "chestBust": 40.0,
            "waist": 33.5,
            "length": 29.5,
            "fitNotes": "Tailored taper",
        },
    ).get_json()["data"]
    return cust["id"], mv["id"]


def test_order_creation_idempotency_and_frozen_measurement_snapshot(client: FlaskClient) -> None:
    owner = _register_shop(client, "owner@mod3.test", "Savile Studio")
    headers = _hdr(owner["token"])
    cid, v1_id = _create_customer_with_v1(client, owner["token"], "Vikram Sen", "+91 98000 11111")

    # Promised date earlier than order date rejected
    bad_date = client.post(
        "/api/v1/orders",
        headers=headers,
        json={
            "customerId": cid,
            "measurementVersionId": v1_id,
            "garmentCategory": "Suit",
            "orderDate": "2026-12-27",
            "promisedDate": "2026-12-20",
            "agreedPrice": 18000,
        },
    )
    assert bad_date.status_code == 400

    # Create order with Idempotency-Key
    order_payload = {
        "customerId": cid,
        "measurementVersionId": v1_id,
        "garmentCategory": "Bespoke Three-Piece Suit",
        "orderDate": "2026-12-27",
        "promisedDate": "2027-01-10",
        "priority": "Urgent",
        "assignedMembershipId": owner["membership"]["id"],
        "agreedPrice": 24500.0,
        "designNotes": ["Peak lapel 3in", "Silk burgundy lining"],
    }
    res1 = client.post(
        "/api/v1/orders",
        headers={**headers, "Idempotency-Key": "ord-idem-001"},
        json=order_payload,
    )
    assert res1.status_code == 201
    order = res1.get_json()["data"]
    assert order["orderNumber"] == "ORD-1001"
    assert order["measurementVersionLabel"] == "v1"
    assert order["originalPromisedDate"] == "2027-01-10"
    assert len(order["designRevisions"]) == 1

    # Duplicate submit returns same order with 200 OK
    res2 = client.post(
        "/api/v1/orders",
        headers={**headers, "Idempotency-Key": "ord-idem-001"},
        json=order_payload,
    )
    assert res2.status_code == 200
    assert res2.get_json()["data"]["id"] == order["id"]

    # Recording a newer measurement v2 does NOT mutate the order's frozen v1 snapshot
    client.post(
        f"/api/v1/customers/{cid}/measurements",
        headers=headers,
        json={
            "garmentCategory": "Tuxedo",
            "unit": "in",
            "chestBust": 42.0,
            "waist": 35.0,
            "length": 30.0,
        },
    )
    detail = client.get(f"/api/v1/orders/{order['id']}", headers=headers).get_json()["data"]
    assert detail["measurementVersionLabel"] == "v1"
    assert detail["measurementSnapshot"]["chestBust"] == 40.0

    # Updating promisedDate preserves originalPromisedDate
    patched = client.patch(
        f"/api/v1/orders/{order['id']}",
        headers=headers,
        json={"promisedDate": "2027-01-14", "priority": "Normal"},
    )
    assert patched.status_code == 200
    p_data = patched.get_json()["data"]
    assert p_data["promisedDate"] == "2027-01-14"
    assert p_data["originalPromisedDate"] == "2027-01-10"


def test_lifecycle_transitions_designer_studio_and_cancellation(client: FlaskClient) -> None:
    owner = _register_shop(client, "flow@mod3.test", "Flow Atelier")
    headers = _hdr(owner["token"])
    cid, v1_id = _create_customer_with_v1(client, owner["token"], "Neha Patel", "+91 97000 22222")

    order = client.post(
        "/api/v1/orders",
        headers=headers,
        json={
            "customerId": cid,
            "measurementVersionId": v1_id,
            "garmentCategory": "Bridal Sherwani",
            "orderDate": "2026-12-27",
            "promisedDate": "2027-01-15",
            "agreedPrice": 45000,
            "designNotes": ["Gold zardozi collar"],
        },
    ).get_json()["data"]
    oid = order["id"]

    # Skipping stages rejected
    skip = client.post(
        f"/api/v1/orders/{oid}/transition",
        headers=headers,
        json={"toStage": "Delivered"},
    )
    assert skip.status_code == 409

    # Add design revision & safe design reference
    rev = client.post(
        f"/api/v1/orders/{oid}/design-revisions",
        headers=headers,
        json={"instructions": "Add hidden cuff buttons and ivory pocket square."},
    )
    assert rev.status_code == 201
    assert rev.get_json()["data"]["designRevisions"][0]["revisionLabel"] == "Rev 2"

    # Reject unsafe URL scheme
    unsafe_ref = client.post(
        f"/api/v1/orders/{oid}/design-references",
        headers=headers,
        json={"title": "Bad", "referenceUrl": "javascript:alert(1)", "type": "Swatch"},
    )
    assert unsafe_ref.status_code == 400

    safe_ref = client.post(
        f"/api/v1/orders/{oid}/design-references",
        headers=headers,
        json={
            "title": "Ivory Raw Silk Swatch",
            "referenceUrl": "https://example.com/swatches/ivory-silk.jpg",
            "type": "Swatch",
        },
    )
    assert safe_ref.status_code == 201
    assert len(safe_ref.get_json()["data"]["designReferences"]) == 1

    # Walk full lifecycle through Delivered
    for st in (
        "Cutting",
        "Stitching",
        "Fitting & Alteration",
        "Quality Check",
        "Ready",
        "Delivered",
    ):
        r = client.post(f"/api/v1/orders/{oid}/transition", headers=headers, json={"toStage": st})
        assert r.status_code == 200
        assert r.get_json()["data"]["stage"] == st

    final = client.get(f"/api/v1/orders/{oid}", headers=headers).get_json()["data"]
    assert final["deliveredAt"] is not None
    assert len(final["statusHistory"]) == 7

    # Delivered orders cannot be cancelled or edited
    assert (
        client.post(
            f"/api/v1/orders/{oid}/cancel", headers=headers, json={"reason": "Client changed mind"}
        ).status_code
        == 409
    )
    assert (
        client.patch(f"/api/v1/orders/{oid}", headers=headers, json={"priority": "Low"}).status_code
        == 409
    )

    # Cancel a second order requires reason
    order2 = client.post(
        "/api/v1/orders",
        headers=headers,
        json={
            "customerId": cid,
            "garmentCategory": "Bandhgala Jacket",
            "orderDate": "2026-12-27",
            "promisedDate": "2027-01-20",
            "agreedPrice": 15000,
        },
    ).get_json()["data"]
    assert (
        client.post(
            f"/api/v1/orders/{order2['id']}/cancel", headers=headers, json={"reason": ""}
        ).status_code
        == 400
    )
    cancelled = client.post(
        f"/api/v1/orders/{order2['id']}/cancel",
        headers=headers,
        json={"reason": "Fabric discontinued by mill"},
    )
    assert cancelled.status_code == 200
    assert cancelled.get_json()["data"]["stage"] == "Cancelled"
    assert cancelled.get_json()["data"]["cancellationReason"] == "Fabric discontinued by mill"


def test_rbac_validation_and_cross_tenant_isolation(client: FlaskClient) -> None:
    assert client.get("/api/v1/orders").status_code == 401

    shop_a = _register_shop(client, "ownera@mod3.test", "Shop A")
    shop_b = _register_shop(client, "ownerb@mod3.test", "Shop B")
    designer_a = _invite_and_accept(client, shop_a["token"], "des@mod3.test", "Designer")
    cashier_a = _invite_and_accept(client, shop_a["token"], "csh@mod3.test", "Cashier")
    worker_a = _invite_and_accept(client, shop_a["token"], "wrk@mod3.test", "Worker")

    cid_a, mv_a = _create_customer_with_v1(client, shop_a["token"], "Client A", "+91 90000 10001")
    cid_a2, mv_a2 = _create_customer_with_v1(
        client, shop_a["token"], "Client A2", "+91 90000 10002"
    )

    # Reject mismatched customer/measurement pair
    mismatch = client.post(
        "/api/v1/orders",
        headers=_hdr(designer_a["token"]),
        json={
            "customerId": cid_a,
            "measurementVersionId": mv_a2,
            "garmentCategory": "Blazer",
            "orderDate": "2026-12-27",
            "promisedDate": "2027-01-10",
            "agreedPrice": 12000,
        },
    )
    assert mismatch.status_code == 400

    # Designer can create order and fetch assignable staff
    assert (
        client.get("/api/v1/orders/assignable-staff", headers=_hdr(designer_a["token"])).status_code
        == 200
    )
    order_a = client.post(
        "/api/v1/orders",
        headers=_hdr(designer_a["token"]),
        json={
            "customerId": cid_a,
            "measurementVersionId": mv_a,
            "garmentCategory": "Evening Gown",
            "orderDate": "2026-12-27",
            "promisedDate": "2027-01-12",
            "agreedPrice": 32000,
        },
    ).get_json()["data"]

    # Cashier can read orders, cannot create/edit/cancel
    assert client.get("/api/v1/orders", headers=_hdr(cashier_a["token"])).status_code == 200
    assert (
        client.post(
            "/api/v1/orders",
            headers=_hdr(cashier_a["token"]),
            json={
                "customerId": cid_a,
                "garmentCategory": "Shirt",
                "orderDate": "2026-12-27",
                "promisedDate": "2027-01-05",
                "agreedPrice": 2500,
            },
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/v1/orders/{order_a['id']}/cancel",
            headers=_hdr(cashier_a["token"]),
            json={"reason": "Unauthorized"},
        ).status_code
        == 403
    )

    # Worker has no general /orders access
    assert client.get("/api/v1/orders", headers=_hdr(worker_a["token"])).status_code == 403

    # Cross-tenant isolation: Shop B cannot view, edit, transition, or cancel Shop A order
    hb = _hdr(shop_b["token"])
    assert client.get(f"/api/v1/orders/{order_a['id']}", headers=hb).status_code == 404
    assert (
        client.patch(
            f"/api/v1/orders/{order_a['id']}", headers=hb, json={"priority": "Low"}
        ).status_code
        == 404
    )
    assert (
        client.post(
            f"/api/v1/orders/{order_a['id']}/transition", headers=hb, json={"toStage": "Cutting"}
        ).status_code
        == 404
    )
    assert client.get("/api/v1/orders", headers=hb).get_json()["data"]["total"] == 0

    # Assign Shop B membership to Shop A order rejected
    cross_assign = client.patch(
        f"/api/v1/orders/{order_a['id']}",
        headers=_hdr(shop_a["token"]),
        json={"assignedMembershipId": shop_b["membership"]["id"]},
    )
    assert cross_assign.status_code == 400


def test_module3_mongodb_partial_unique_index_search_and_decimal128(
    mod3_app: Flask, client: FlaskClient
) -> None:
    mdb = get_db(mod3_app)
    idx = mdb[COL_ORDERS].index_information()
    assert idx["uq_orders_tenant_number"]["unique"] is True
    assert idx["uq_orders_tenant_idempotency"]["unique"] is True
    assert "partialFilterExpression" in idx["uq_orders_tenant_idempotency"]

    owner = _register_shop(client, "mongo@mod3.test", "Mongo Atelier")
    headers = _hdr(owner["token"])
    cid, mv_id = _create_customer_with_v1(client, owner["token"], "Aria Khan", "+91 98111 00001")

    # Multiple orders WITHOUT idempotency keys must both succeed (partial unique index).
    o1 = client.post(
        "/api/v1/orders",
        headers=headers,
        json={
            "customerId": cid,
            "measurementVersionId": mv_id,
            "garmentCategory": "Velvet Blazer",
            "orderDate": "2026-12-27",
            "promisedDate": "2027-01-12",
            "agreedPrice": 18500.5,
        },
    )
    o2 = client.post(
        "/api/v1/orders",
        headers=headers,
        json={
            "customerId": cid,
            "measurementVersionId": mv_id,
            "garmentCategory": "Linen Shirt",
            "orderDate": "2026-12-27",
            "promisedDate": "2027-01-14",
            "agreedPrice": 4200.25,
        },
    )
    assert o1.status_code == 201
    assert o2.status_code == 201

    # Verify agreed_price stored as Decimal128 with embedded status_history
    raw_o1 = mdb[COL_ORDERS].find_one({"_id": o1.get_json()["data"]["id"]})
    assert raw_o1 is not None
    assert isinstance(raw_o1["agreed_price"], Decimal128)
    assert str(raw_o1["agreed_price"].to_decimal()) == "18500.50"
    assert len(raw_o1["status_history"]) == 1

    # Verify cross-collection search by customer name matches both orders
    search_res = client.get("/api/v1/orders?search=Aria", headers=headers)
    assert search_res.status_code == 200
    assert search_res.get_json()["data"]["total"] == 2
