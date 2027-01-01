"""Comprehensive tests for Module 1: Auth, Onboarding, Tenant, Staff RBAC, Invites, Audit."""

from __future__ import annotations

from collections.abc import Generator
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import pytest
from flask import Flask
from flask.testing import FlaskClient
from flask_migrate import downgrade, upgrade

from src.app import create_app
from src.database import close_db_connections, db
from src.modules.auth.models import PasswordResetToken, StaffInvitation, User, UserSession
from src.modules.auth.security import hash_token, rate_limiter
from src.modules.auth.service import request_password_recovery


@pytest.fixture()
def auth_app() -> Generator[Flask, None, None]:
    rate_limiter.reset()
    test_app = create_app(
        config_overrides={
            "APP_ENV": "testing",
            "APP_DEBUG": "false",
            "DATABASE_URL": "sqlite:///:memory:",
            "LOG_LEVEL": "WARNING",
            "LOG_FORMAT": "text",
            "AUTH_RATE_LIMIT_MAX": "5",
            "AUTH_RATE_LIMIT_WINDOW_SECONDS": "60",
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
def auth_client(auth_app: Flask) -> FlaskClient:
    return auth_app.test_client()


def _auth_header(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _register_shop(
    client: FlaskClient,
    *,
    shop_name: str = "Royal Thread Atelier",
    owner_name: str = "Asha Kulkarni",
    email: str = "asha@royalthread.test",
    phone: str = "+91 98200 11111",
    password: str = "Stitch1234",
) -> dict[str, Any]:
    res = client.post(
        "/api/v1/auth/register",
        json={
            "shopName": shop_name,
            "ownerName": owner_name,
            "email": email,
            "phone": phone,
            "password": password,
            "currency": "INR",
            "defaultUnit": "in",
            "language": "en",
            "timeZone": "Asia/Kolkata",
        },
    )
    assert res.status_code == 201, res.get_data(as_text=True)
    return res.get_json()["data"]


def test_onboarding_register_me_and_logout_lifecycle(auth_client: FlaskClient) -> None:
    bundle = _register_shop(auth_client)
    token = bundle["token"]
    assert bundle["tenant"]["shopName"] == "Royal Thread Atelier"
    assert bundle["membership"]["role"] == "Owner"
    assert "manage_shop" in bundle["permissions"]
    assert "password_hash" not in str(bundle)
    assert "Stitch1234" not in str(bundle)

    # Works via Bearer token
    me = auth_client.get("/api/v1/auth/me", headers=_auth_header(token))
    assert me.status_code == 200
    assert me.get_json()["data"]["user"]["email"] == "asha@royalthread.test"

    # Logout revokes session server-side
    out = auth_client.post("/api/v1/auth/logout", headers=_auth_header(token))
    assert out.status_code == 200

    # Reusing revoked token fails
    after = auth_client.get("/api/v1/auth/me", headers=_auth_header(token))
    assert after.status_code == 401


def test_register_validation_and_duplicate_email(auth_client: FlaskClient) -> None:
    bad = auth_client.post(
        "/api/v1/auth/register",
        json={
            "shopName": "A",
            "ownerName": "",
            "email": "not-an-email",
            "phone": "12",
            "password": "short",
            "currency": "XYZ",
            "timeZone": "Mars/Olympus",
        },
    )
    assert bad.status_code == 400
    fields = bad.get_json()["error"]["details"]["fields"]
    assert {"shopName", "ownerName", "email", "phone", "password", "currency", "timeZone"} <= set(
        fields.keys()
    )

    _register_shop(auth_client)
    dup = auth_client.post(
        "/api/v1/auth/register",
        json={
            "shopName": "Second Shop",
            "ownerName": "Someone Else",
            "email": "ASHA@royalthread.test",
            "phone": "+91 90000 00000",
            "password": "ValidPassword1",
        },
    )
    assert dup.status_code == 409


def test_login_generic_errors_and_rate_limiting(auth_client: FlaskClient) -> None:
    _register_shop(auth_client)

    wrong_pw = auth_client.post(
        "/api/v1/auth/login",
        json={"email": "asha@royalthread.test", "password": "WrongPassword1"},
    )
    unknown_email = auth_client.post(
        "/api/v1/auth/login",
        json={"email": "ghost@royalthread.test", "password": "WrongPassword1"},
    )
    assert wrong_pw.status_code == 401
    assert unknown_email.status_code == 401
    assert wrong_pw.get_json()["error"]["message"] == unknown_email.get_json()["error"]["message"]

    # Repeated attempts hit configured rate limit (max=5)
    statuses = []
    for _ in range(5):
        r = auth_client.post(
            "/api/v1/auth/login",
            json={"email": "asha@royalthread.test", "password": "WrongPassword1"},
        )
        statuses.append(r.status_code)
    assert 429 in statuses


def test_expired_session_rejected(auth_app: Flask, auth_client: FlaskClient) -> None:
    bundle = _register_shop(auth_client)
    token = bundle["token"]
    with auth_app.app_context():
        session = db.session.query(UserSession).filter_by(token_hash=hash_token(token)).first()
        assert session is not None
        session.expires_at = datetime.now(UTC) - timedelta(minutes=5)
        db.session.commit()

    res = auth_client.get("/api/v1/auth/me", headers=_auth_header(token))
    assert res.status_code == 401


def test_staff_invitation_accept_reuse_revoke_and_expiry(
    auth_app: Flask, auth_client: FlaskClient
) -> None:
    owner = _register_shop(auth_client)
    owner_headers = _auth_header(owner["token"])

    # Create invitation
    inv_res = auth_client.post(
        "/api/v1/staff/invitations",
        headers=owner_headers,
        json={
            "email": "worker@royalthread.test",
            "fullName": "Rohan Tailor",
            "role": "Worker",
            "title": "Master Stitcher",
            "specialty": "Menswear",
        },
    )
    assert inv_res.status_code == 201
    invite = inv_res.get_json()["data"]
    raw_invite_token = invite["inviteToken"]

    # Duplicate pending invite rejected
    dup_inv = auth_client.post(
        "/api/v1/staff/invitations",
        headers=owner_headers,
        json={"email": "worker@royalthread.test", "fullName": "Rohan Tailor", "role": "Worker"},
    )
    assert dup_inv.status_code == 409

    # Accept invitation creates active Worker session
    accept_res = auth_client.post(
        "/api/v1/auth/invitations/accept",
        json={"token": raw_invite_token, "password": "WorkerPass123"},
    )
    assert accept_res.status_code == 201
    worker_bundle = accept_res.get_json()["data"]
    worker_headers = _auth_header(worker_bundle["token"])
    assert worker_bundle["membership"]["role"] == "Worker"
    assert worker_bundle["allowedTabs"] == ["workboard", "settings"]

    # Reusing accepted invitation fails
    reuse = auth_client.post(
        "/api/v1/auth/invitations/accept",
        json={"token": raw_invite_token, "password": "WorkerPass456"},
    )
    assert reuse.status_code == 409

    # Worker lacks permission for shop settings, staff list, and audit log
    assert (
        auth_client.patch(
            "/api/v1/tenant", headers=worker_headers, json={"shopName": "Hacked"}
        ).status_code
        == 403
    )
    assert auth_client.get("/api/v1/staff", headers=worker_headers).status_code == 403
    assert auth_client.get("/api/v1/audit-events", headers=worker_headers).status_code == 403

    # Revoking a pending invitation prevents acceptance
    inv2 = auth_client.post(
        "/api/v1/staff/invitations",
        headers=owner_headers,
        json={"email": "revoked@royalthread.test", "fullName": "Revoked User", "role": "Cashier"},
    ).get_json()["data"]
    rev = auth_client.post(f"/api/v1/staff/invitations/{inv2['id']}/revoke", headers=owner_headers)
    assert rev.status_code == 200
    assert rev.get_json()["data"]["status"] == "revoked"
    rev_accept = auth_client.post(
        "/api/v1/auth/invitations/accept",
        json={"token": inv2["inviteToken"], "password": "CashierPass1"},
    )
    assert rev_accept.status_code == 400

    # Expired invitation is rejected
    inv3 = auth_client.post(
        "/api/v1/staff/invitations",
        headers=owner_headers,
        json={"email": "expired@royalthread.test", "fullName": "Expired User", "role": "Designer"},
    ).get_json()["data"]
    with auth_app.app_context():
        rec = db.session.get(StaffInvitation, inv3["id"])
        assert rec is not None
        rec.expires_at = datetime.now(UTC) - timedelta(hours=1)
        db.session.commit()
    exp_accept = auth_client.post(
        "/api/v1/auth/invitations/accept",
        json={"token": inv3["inviteToken"], "password": "DesignerPass1"},
    )
    assert exp_accept.status_code == 400
    assert "expired" in exp_accept.get_json()["error"]["message"].lower()


def test_rbac_last_owner_guard_and_deactivation_revokes_session(
    auth_client: FlaskClient,
) -> None:
    owner = _register_shop(auth_client)
    owner_headers = _auth_header(owner["token"])
    owner_membership_id = owner["membership"]["id"]

    # Last active Owner cannot be demoted or self-deactivated
    demote = auth_client.patch(
        f"/api/v1/staff/{owner_membership_id}",
        headers=owner_headers,
        json={"role": "Manager"},
    )
    assert demote.status_code == 409

    self_deactivate = auth_client.patch(
        f"/api/v1/staff/{owner_membership_id}",
        headers=owner_headers,
        json={"status": "deactivated"},
    )
    assert self_deactivate.status_code == 400

    # Invite a Manager
    inv = auth_client.post(
        "/api/v1/staff/invitations",
        headers=owner_headers,
        json={"email": "mgr@royalthread.test", "fullName": "Meera Nair", "role": "Manager"},
    ).get_json()["data"]
    mgr = auth_client.post(
        "/api/v1/auth/invitations/accept",
        json={"token": inv["inviteToken"], "password": "ManagerPass1"},
    ).get_json()["data"]
    mgr_headers = _auth_header(mgr["token"])

    # Manager can view staff and audit trail, but cannot manage staff or shop settings
    assert auth_client.get("/api/v1/staff", headers=mgr_headers).status_code == 200
    assert auth_client.get("/api/v1/audit-events", headers=mgr_headers).status_code == 200
    assert (
        auth_client.patch(
            f"/api/v1/staff/{mgr['membership']['id']}",
            headers=mgr_headers,
            json={"role": "Owner"},
        ).status_code
        == 403
    )
    assert (
        auth_client.patch(
            "/api/v1/tenant", headers=mgr_headers, json={"currency": "USD"}
        ).status_code
        == 403
    )

    # Deactivating manager immediately invalidates their active session
    deact = auth_client.patch(
        f"/api/v1/staff/{mgr['membership']['id']}",
        headers=owner_headers,
        json={"status": "deactivated"},
    )
    assert deact.status_code == 200
    assert auth_client.get("/api/v1/auth/me", headers=mgr_headers).status_code == 401
    assert (
        auth_client.post(
            "/api/v1/auth/login",
            json={"email": "mgr@royalthread.test", "password": "ManagerPass1"},
        ).status_code
        == 401
    )


def test_cross_tenant_isolation_blocks_all_foreign_access(auth_client: FlaskClient) -> None:
    shop_a = _register_shop(
        auth_client, shop_name="Shop A", email="owner.a@shopa.test", phone="+91 11111 11111"
    )
    shop_b = _register_shop(
        auth_client, shop_name="Shop B", email="owner.b@shopb.test", phone="+91 22222 22222"
    )
    headers_a = _auth_header(shop_a["token"])
    headers_b = _auth_header(shop_b["token"])

    inv_b = auth_client.post(
        "/api/v1/staff/invitations",
        headers=headers_b,
        json={"email": "b.worker@shopb.test", "fullName": "B Worker", "role": "Worker"},
    ).get_json()["data"]

    # Shop A cannot see Shop B staff or audit events
    staff_a = auth_client.get("/api/v1/staff", headers=headers_a).get_json()["data"]["staff"]
    assert len(staff_a) == 1
    assert staff_a[0]["email"] == "owner.a@shopa.test"

    audit_a = auth_client.get("/api/v1/audit-events", headers=headers_a).get_json()["data"][
        "events"
    ]
    assert all("shopb.test" not in ev["target"] for ev in audit_a)

    # Shop A cannot mutate Shop B membership or revoke Shop B invitation
    assert (
        auth_client.patch(
            f"/api/v1/staff/{shop_b['membership']['id']}",
            headers=headers_a,
            json={"role": "Worker"},
        ).status_code
        == 404
    )
    assert (
        auth_client.post(
            f"/api/v1/staff/invitations/{inv_b['id']}/revoke",
            headers=headers_a,
        ).status_code
        == 404
    )

    # Even sending spoofed tenantId in headers or body has no effect
    spoof_res = auth_client.get(
        "/api/v1/tenant",
        headers={**headers_a, "X-Tenant-ID": shop_b["tenant"]["id"]},
    )
    assert spoof_res.status_code == 200
    assert spoof_res.get_json()["data"]["id"] == shop_a["tenant"]["id"]


def test_tenant_settings_update_and_own_password_change(auth_client: FlaskClient) -> None:
    owner = _register_shop(auth_client)
    headers = _auth_header(owner["token"])

    updated = auth_client.patch(
        "/api/v1/tenant",
        headers=headers,
        json={
            "shopName": "Royal Thread Couture",
            "currency": "USD",
            "defaultUnit": "cm",
            "language": "hi",
            "reminderLeadDays": 3,
            "allowOverpayment": True,
        },
    )
    assert updated.status_code == 200
    data = updated.get_json()["data"]
    assert data["shopName"] == "Royal Thread Couture"
    assert data["currency"] == "USD"
    assert data["defaultUnit"] == "cm"
    assert data["language"] == "hi"
    assert data["reminderLeadDays"] == 3
    assert data["allowOverpayment"] is True

    # Reject wrong current password
    bad_pw = auth_client.patch(
        "/api/v1/auth/me",
        headers=headers,
        json={"currentPassword": "WrongPassword1", "newPassword": "NewPassword9"},
    )
    assert bad_pw.status_code == 401

    # Change own password & verify login with new password
    ok_pw = auth_client.patch(
        "/api/v1/auth/me",
        headers=headers,
        json={
            "fullName": "Asha K. Rao",
            "currentPassword": "Stitch1234",
            "newPassword": "NewPassword9",
        },
    )
    assert ok_pw.status_code == 200
    assert ok_pw.get_json()["data"]["user"]["fullName"] == "Asha K. Rao"

    login_new = auth_client.post(
        "/api/v1/auth/login",
        json={"email": "asha@royalthread.test", "password": "NewPassword9"},
    )
    assert login_new.status_code == 200


def test_password_recovery_flow_and_session_revocation(
    auth_app: Flask, auth_client: FlaskClient
) -> None:
    owner = _register_shop(auth_client)
    old_headers = _auth_header(owner["token"])

    # API response is identical for existing and non-existing accounts
    r1 = auth_client.post("/api/v1/auth/recovery/request", json={"email": "asha@royalthread.test"})
    r2 = auth_client.post(
        "/api/v1/auth/recovery/request", json={"email": "missing@royalthread.test"}
    )
    assert r1.status_code == 200
    assert r2.status_code == 200
    assert r1.get_json()["data"]["message"] == r2.get_json()["data"]["message"]

    # Generate token via service hook to test reset end-to-end
    with auth_app.app_context():
        raw_reset = request_password_recovery("asha@royalthread.test")
        assert raw_reset is not None
        assert db.session.query(User).filter_by(email="asha@royalthread.test").first() is not None

    reset_ok = auth_client.post(
        "/api/v1/auth/recovery/reset",
        json={"token": raw_reset, "newPassword": "RecoveredPass1"},
    )
    assert reset_ok.status_code == 200

    # Previous session is revoked
    assert auth_client.get("/api/v1/auth/me", headers=old_headers).status_code == 401

    # Reusing token fails
    reuse = auth_client.post(
        "/api/v1/auth/recovery/reset",
        json={"token": raw_reset, "newPassword": "RecoveredPass2"},
    )
    assert reuse.status_code == 400

    # Expired token fails
    with auth_app.app_context():
        raw_expired = request_password_recovery("asha@royalthread.test")
        assert raw_expired is not None
        rec = (
            db.session.query(PasswordResetToken)
            .filter_by(token_hash=hash_token(raw_expired))
            .first()
        )
        assert rec is not None
        rec.expires_at = datetime.now(UTC) - timedelta(minutes=10)
        db.session.commit()
    exp_res = auth_client.post(
        "/api/v1/auth/recovery/reset",
        json={"token": raw_expired, "newPassword": "RecoveredPass3"},
    )
    assert exp_res.status_code == 400


def test_alembic_migration_upgrade_and_downgrade(tmp_path: Path) -> None:
    db_file = tmp_path / "migration_test.db"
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
            assert {
                "tenants",
                "users",
                "tenant_memberships",
                "user_sessions",
                "staff_invitations",
                "password_reset_tokens",
                "audit_events",
            } <= tables
            downgrade(directory=migrations_dir, revision="base")
            remaining = set(db.inspect(db.engine).get_table_names())
            assert "tenants" not in remaining
            upgrade(directory=migrations_dir, revision="head")
    finally:
        close_db_connections(mig_app)
