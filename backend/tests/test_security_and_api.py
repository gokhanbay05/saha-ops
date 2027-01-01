"""API integration tests for authentication, RBAC boundaries, rate limiting, and tenant isolation."""

from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.auth import hash_password, verify_password
from app.main import app
from app.models import Branch
from app.rate_limit import rate_limit, reset_rate_limits
from app.tenants import TENANTS_DIR, open_tenant_session

client = TestClient(app)


def _login_headers(email: str, password: str = "123456") -> dict[str, str]:
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, f"Login failed for {email}: {res.text}"
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_password_hashing_and_verification():
    hashed = hash_password("saha-secret-2027")
    assert hashed.startswith("pbkdf2_sha256$")
    assert verify_password("saha-secret-2027", hashed) is True
    assert verify_password("wrong-password", hashed) is False


def test_sliding_window_rate_limiter_blocks_excess_requests():
    reset_rate_limits()
    checker = rate_limit("unit_test_scope", max_requests=2, window_sec=60)
    fake_req = SimpleNamespace(headers={}, client=SimpleNamespace(host="10.0.0.42"))

    checker(fake_req)
    checker(fake_req)
    with pytest.raises(HTTPException) as exc_info:
        checker(fake_req)
    assert exc_info.value.status_code == 429
    assert "Retry-After" in (exc_info.value.headers or {})
    reset_rate_limits()


def test_health_and_unauthenticated_protection():
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    unauth = client.get("/api/analytics/issues-overview")
    assert unauth.status_code == 401


def test_rbac_enforces_role_boundaries():
    bm_headers = _login_headers("cebeci@qsr.local")
    gm_headers = _login_headers("mudur@qsr.local")
    admin_headers = _login_headers("admin@qsr.local")

    # Branch manager can read own branch, never global analyst rules
    assert client.get("/api/analytics/my-branch", headers=bm_headers).status_code == 200
    assert client.get("/api/analyst/rules", headers=bm_headers).status_code == 403

    # Group manager can read regional overview & rules, but cannot mutate system rules
    assert client.get("/api/analytics/issues-overview", headers=gm_headers).status_code == 200
    assert client.put("/api/analyst/rules", json={"anomaly_delta_pp": 5.0}, headers=gm_headers).status_code == 403

    # System admin can access rules console
    assert client.get("/api/analyst/rules", headers=admin_headers).status_code == 200


def test_visit_analytics_endpoints_accept_beacon_payload():
    cfg = client.get("/api/visit/config")
    assert cfg.status_code == 200
    assert "clarityProjectId" in cfg.json()

    # Cross-origin Cloudflare Pages sendBeacon sends text/plain to avoid CORS preflight
    res = client.post(
        "/api/visit/session",
        content='{"sessionId":"pytest-session","source":"cv","durationSec":5,"events":[]}',
        headers={"Content-Type": "text/plain;charset=UTF-8", "User-Agent": "curl/8.0"},
    )
    assert res.status_code == 204


def test_multi_tenant_database_isolation():
    tenant_id = "pytest_isolated_co"
    db_file = Path(TENANTS_DIR) / f"{tenant_id}.db"
    try:
        with open_tenant_session(tenant_id) as isolated_db:
            assert isolated_db.query(Branch).count() == 0
    finally:
        for suffix in ("", "-wal", "-shm"):
            candidate = Path(f"{db_file}{suffix}")
            if candidate.exists():
                candidate.unlink()
