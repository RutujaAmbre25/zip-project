"""Comprehensive tests for Module 2: Customers and Immutable Versioned Measurements."""

from __future__ import annotations

from collections.abc import Generator
from pathlib import Path
from typing import Any

import pytest
from flask import Flask
from flask.testing import FlaskClient
from flask_migrate import downgrade, upgrade

from src.app import create_app
from src.database import close_db_connections, db
from src.modules.auth.security import rate_limiter


@pytest.fixture()
def mod2_app() -> Generator[Flask, None, None]:
    rate_limiter.reset()
    test_app = create_app(
        config_overrides={
            "APP_ENV": "testing",
            "APP_DEBUG": "false",
            "DATABASE_URL": "sqlite:///:memory:",
            "LOG_LEVEL": "WARNING",
            "LOG_FORMAT": "text",
            "AUTH_RATE_LIMIT_MAX": "100",
        },
        load_dotenv_file=False,
    )
    with test_app.app_context():
        db.create_all()
    yield test_app
    with test_app.app_context():
        db.session.remove()
        db.drop_all()
    close_db_connections(test_app)
    rate_limiter.reset()


@pytest.fixture()
def client(mod2_app: Flask) -> FlaskClient:
    return mod2_app.test_client()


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
        json={"email": email, "fullName": f"{role} User", "role": role},
    )
    assert inv.status_code == 201
    acc = client.post(
        "/api/v1/auth/invitations/accept",
        json={"token": inv.get_json()["data"]["inviteToken"], "password": "Password123"},
    )
    assert acc.status_code == 201
    return acc.get_json()["data"]


def test_customer_crud_search_archive_and_restore(client: FlaskClient) -> None:
    owner = _register_shop(client, "owner@mod2.test", "Atelier One")
    headers = _hdr(owner["token"])

    # Create customer
    created = client.post(
        "/api/v1/customers",
        headers=headers,
        json={
            "name": "Meera Joshi",
            "phone": "+91 98111 22233",
            "email": "meera@example.test",
            "address": "12 MG Road, Pune",
            "tier": "VIP",
            "notes": "Prefers breathable linen linings",
        },
    )
    assert created.status_code == 201
    cust = created.get_json()["data"]
    assert cust["customerCode"] == "CUS-1001"
    assert cust["tier"] == "VIP"
    assert cust["archived"] is False
    cid = cust["id"]

    # Second customer gets incremented code
    second = client.post(
        "/api/v1/customers",
        headers=headers,
        json={"name": "Rohan Deshmukh", "phone": "+91 98222 33344", "tier": "Standard"},
    )
    assert second.status_code == 201
    assert second.get_json()["data"]["customerCode"] == "CUS-1002"

    # Search by phone digits, code, and name
    by_digits = client.get("/api/v1/customers?search=9811122233", headers=headers).get_json()[
        "data"
    ]
    assert by_digits["total"] == 1
    assert by_digits["customers"][0]["id"] == cid

    by_code = client.get("/api/v1/customers?search=CUS-1002", headers=headers).get_json()["data"]
    assert by_code["total"] == 1
    assert by_code["customers"][0]["name"] == "Rohan Deshmukh"

    by_tier = client.get("/api/v1/customers?tier=VIP", headers=headers).get_json()["data"]
    assert by_tier["total"] == 1

    # Update profile
    updated = client.patch(
        f"/api/v1/customers/{cid}",
        headers=headers,
        json={"address": "45 Koregaon Park", "tier": "Standard"},
    )
    assert updated.status_code == 200
    assert updated.get_json()["data"]["address"] == "45 Koregaon Park"
    assert updated.get_json()["data"]["tier"] == "Standard"

    # Archive excludes from default active list
    archived = client.post(f"/api/v1/customers/{cid}/archive", headers=headers)
    assert archived.status_code == 200
    assert archived.get_json()["data"]["archived"] is True

    active_list = client.get("/api/v1/customers", headers=headers).get_json()["data"]
    assert active_list["total"] == 1
    assert active_list["customers"][0]["name"] == "Rohan Deshmukh"

    arch_list = client.get("/api/v1/customers?status=archived", headers=headers).get_json()["data"]
    assert arch_list["total"] == 1
    assert arch_list["customers"][0]["id"] == cid

    # Restore returns customer to active list
    restored = client.post(f"/api/v1/customers/{cid}/restore", headers=headers)
    assert restored.status_code == 200
    assert restored.get_json()["data"]["archived"] is False


def test_duplicate_customer_warning_and_override(client: FlaskClient) -> None:
    owner = _register_shop(client, "dup@mod2.test", "Dup Atelier")
    headers = _hdr(owner["token"])

    first = client.post(
        "/api/v1/customers",
        headers=headers,
        json={"name": "Ananya Verma", "phone": "+91 90000 11111", "email": "ananya@test.com"},
    )
    assert first.status_code == 201

    # Matching formatted phone triggers warning 409
    dup = client.post(
        "/api/v1/customers",
        headers=headers,
        json={"name": "A. Verma", "phone": "91-90000-11111"},
    )
    assert dup.status_code == 409
    details = dup.get_json()["error"]["details"]
    assert details["code"] == "DUPLICATE_CUSTOMER_WARNING"
    assert len(details["duplicates"]) == 1

    # Explicit confirmation creates separate record without silent merge
    forced = client.post(
        "/api/v1/customers",
        headers=headers,
        json={"name": "A. Verma", "phone": "91-90000-11111", "forceDuplicate": True},
    )
    assert forced.status_code == 201
    assert forced.get_json()["data"]["id"] != first.get_json()["data"]["id"]


def test_versioned_measurements_immutability_and_audit_privacy(client: FlaskClient) -> None:
    owner = _register_shop(client, "meas@mod2.test", "Fit Atelier")
    headers = _hdr(owner["token"])
    cid = client.post(
        "/api/v1/customers",
        headers=headers,
        json={"name": "Kavita Rao", "phone": "+91 99999 88888"},
    ).get_json()["data"]["id"]

    # Record v1 in inches
    v1_res = client.post(
        f"/api/v1/customers/{cid}/measurements",
        headers=headers,
        json={
            "garmentCategory": "Bridal Blouse",
            "sessionLabel": "Initial Consultation",
            "unit": "in",
            "chestBust": 36.25,
            "waist": 29.5,
            "length": 15.0,
            "shoulder": 14.5,
            "sleeve": 11.25,
            "fitNotes": "Princess cut, slight back ease",
        },
    )
    assert v1_res.status_code == 201
    v1 = v1_res.get_json()["data"]
    assert v1["versionNumber"] == 1
    assert v1["versionLabel"] == "v1"
    assert v1["chestBust"] == 36.25

    # Record v2 in cm — v1 remains intact
    v2_res = client.post(
        f"/api/v1/customers/{cid}/measurements",
        headers=headers,
        json={
            "garmentCategory": "Bridal Lehenga",
            "sessionLabel": "Second Fitting",
            "unit": "cm",
            "chestBust": 93.0,
            "waist": 75.5,
            "length": 106.0,
            "hip": 98.0,
            "fitNotes": "High-waist band",
        },
    )
    assert v2_res.status_code == 201
    v2 = v2_res.get_json()["data"]
    assert v2["versionNumber"] == 2
    assert v2["versionLabel"] == "v2"
    assert v2["unit"] == "cm"

    # History is newest-first and v1 is unchanged
    history = client.get(f"/api/v1/customers/{cid}/measurements", headers=headers).get_json()[
        "data"
    ]["measurements"]
    assert [item["versionLabel"] for item in history] == ["v2", "v1"]
    assert history[1]["chestBust"] == 36.25
    assert history[1]["unit"] == "in"

    # Specific version lookup (for Module 3 Orders linkage)
    specific = client.get(f"/api/v1/customers/{cid}/measurements/{v1['id']}", headers=headers)
    assert specific.status_code == 200
    assert specific.get_json()["data"]["id"] == v1["id"]

    # Out-of-bounds / invalid measurements rejected
    bad = client.post(
        f"/api/v1/customers/{cid}/measurements",
        headers=headers,
        json={
            "garmentCategory": "Suit",
            "unit": "in",
            "chestBust": 250,
            "waist": -5,
            "length": 0,
        },
    )
    assert bad.status_code == 400
    fields = bad.get_json()["error"]["details"]["fields"]
    assert {"chestBust", "waist", "length"} <= set(fields.keys())

    # Audit trail records event WITHOUT leaking raw measurement numbers (PRD 18.1)
    audit_events = client.get("/api/v1/audit-events", headers=headers).get_json()["data"]["events"]
    meas_events = [e for e in audit_events if e["action"] == "Measurement Recorded"]
    assert len(meas_events) == 2
    for ev in meas_events:
        assert "36.25" not in ev["summary"]
        assert "93.0" not in ev["summary"]
        assert "29.5" not in ev["summary"]


def test_rbac_permissions_and_cross_tenant_isolation(client: FlaskClient) -> None:
    # Unauthenticated access rejected before any session cookie is established
    assert client.get("/api/v1/customers").status_code == 401

    shop_a = _register_shop(client, "ownera@mod2.test", "Shop A")
    shop_b = _register_shop(client, "ownerb@mod2.test", "Shop B")

    designer_a = _invite_and_accept(client, shop_a["token"], "des@mod2.test", "Designer")
    worker_a = _invite_and_accept(client, shop_a["token"], "wrk@mod2.test", "Worker")
    cashier_a = _invite_and_accept(client, shop_a["token"], "csh@mod2.test", "Cashier")

    # Designer can create & read customers and measurements
    cust_res = client.post(
        "/api/v1/customers",
        headers=_hdr(designer_a["token"]),
        json={"name": "Client A", "phone": "+91 77777 11111"},
    )
    assert cust_res.status_code == 201
    cust_a_id = cust_res.get_json()["data"]["id"]
    assert client.get("/api/v1/customers", headers=_hdr(designer_a["token"])).status_code == 200

    # Worker & Cashier are denied general customer/measurement access (PRD Section 15)
    for denied_token in (worker_a["token"], cashier_a["token"]):
        assert client.get("/api/v1/customers", headers=_hdr(denied_token)).status_code == 403
        assert (
            client.get(
                f"/api/v1/customers/{cust_a_id}/measurements", headers=_hdr(denied_token)
            ).status_code
            == 403
        )
        assert (
            client.post(
                "/api/v1/customers",
                headers=_hdr(denied_token),
                json={"name": "Blocked", "phone": "+91 66666 55555"},
            ).status_code
            == 403
        )

    # Shop B cannot read, edit, archive, or record measurements on Shop A's customer
    hb = _hdr(shop_b["token"])
    assert client.get(f"/api/v1/customers/{cust_a_id}", headers=hb).status_code == 404
    assert (
        client.patch(
            f"/api/v1/customers/{cust_a_id}", headers=hb, json={"name": "Hijacked"}
        ).status_code
        == 404
    )
    assert client.post(f"/api/v1/customers/{cust_a_id}/archive", headers=hb).status_code == 404
    assert (
        client.post(
            f"/api/v1/customers/{cust_a_id}/measurements",
            headers=hb,
            json={
                "garmentCategory": "Suit",
                "unit": "in",
                "chestBust": 40,
                "waist": 34,
                "length": 30,
            },
        ).status_code
        == 404
    )
    assert client.get("/api/v1/customers", headers=hb).get_json()["data"]["total"] == 0


def test_module2_migration_upgrade_and_downgrade(tmp_path: Path) -> None:
    db_file = tmp_path / "mod2_mig.db"
    mig_app = create_app(
        config_overrides={
            "APP_ENV": "testing",
            "APP_DEBUG": "false",
            "DATABASE_URL": f"sqlite:///{db_file.as_posix()}",
            "LOG_LEVEL": "WARNING",
        },
        load_dotenv_file=False,
    )
    migrations_dir = str(Path(__file__).resolve().parents[2] / "migrations")
    try:
        with mig_app.app_context():
            upgrade(directory=migrations_dir, revision="head")
            tables = set(db.inspect(db.engine).get_table_names())
            assert {"tenants", "customers", "measurement_versions"} <= tables
            downgrade(directory=migrations_dir, revision="0001_module1_auth_tenant_audit")
            after_down = set(db.inspect(db.engine).get_table_names())
            assert "customers" not in after_down
            assert "measurement_versions" not in after_down
            assert "tenants" in after_down
            upgrade(directory=migrations_dir, revision="head")
    finally:
        close_db_connections(mig_app)
