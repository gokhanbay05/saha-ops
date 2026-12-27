from __future__ import annotations

import re
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import create_engine, event, text
from sqlalchemy.orm import Session, sessionmaker

BASE_DIR = Path(__file__).resolve().parent.parent
TENANTS_DIR = BASE_DIR / "tenants"
REGISTRY_DB_PATH = BASE_DIR / "tenants_registry.db"
DEMO_TENANT_ID = "demo"

_lock = threading.Lock()
_tenant_factories: dict[str, sessionmaker] = {}


def _utc_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _registry_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(str(REGISTRY_DB_PATH), check_same_thread=False, timeout=5.0)
    conn.execute("PRAGMA journal_mode=WAL")
    return conn


def init_registry() -> None:
    TENANTS_DIR.mkdir(parents=True, exist_ok=True)
    with _lock:
        conn = _registry_conn()
        try:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS tenants (
                    tenant_id TEXT PRIMARY KEY,
                    brand_name TEXT NOT NULL,
                    created_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS tenant_emails (
                    email TEXT PRIMARY KEY,
                    tenant_id TEXT NOT NULL,
                    created_at TEXT NOT NULL
                )
                """
            )
            conn.commit()
        finally:
            conn.close()


def sanitize_tenant_id(tenant_id: str | None) -> str:
    if not tenant_id or tenant_id == DEMO_TENANT_ID:
        return DEMO_TENANT_ID
    cleaned = re.sub(r"[^a-z0-9_-]+", "", tenant_id.lower())[:48]
    return cleaned or DEMO_TENANT_ID


def generate_tenant_id(brand_name: str) -> str:
    init_registry()
    tr_map = str.maketrans("çğıöşüÇĞİÖŞÜ", "cgiosuCGIOSU")
    slug = re.sub(r"[^a-z0-9]+", "-", brand_name.translate(tr_map).lower()).strip("-")[:36]
    if not slug or slug == DEMO_TENANT_ID:
        slug = "marka"
    with _lock:
        conn = _registry_conn()
        try:
            existing = {row[0] for row in conn.execute("SELECT tenant_id FROM tenants").fetchall()}
        finally:
            conn.close()
    candidate = slug
    idx = 2
    while candidate in existing or candidate == DEMO_TENANT_ID or (TENANTS_DIR / f"{candidate}.db").exists():
        candidate = f"{slug}-{idx}"
        idx += 1
    return candidate


def register_tenant(tenant_id: str, brand_name: str) -> None:
    init_registry()
    with _lock:
        conn = _registry_conn()
        try:
            conn.execute(
                "INSERT OR REPLACE INTO tenants (tenant_id, brand_name, created_at) VALUES (?, ?, ?)",
                (tenant_id, brand_name, _utc_iso()),
            )
            conn.commit()
        finally:
            conn.close()


def register_email(email: str, tenant_id: str) -> None:
    init_registry()
    norm = email.strip().lower()
    if not norm:
        return
    with _lock:
        conn = _registry_conn()
        try:
            conn.execute(
                "INSERT OR REPLACE INTO tenant_emails (email, tenant_id, created_at) VALUES (?, ?, ?)",
                (norm, tenant_id, _utc_iso()),
            )
            conn.commit()
        finally:
            conn.close()


def unregister_email(email: str) -> None:
    init_registry()
    norm = email.strip().lower()
    if not norm:
        return
    with _lock:
        conn = _registry_conn()
        try:
            conn.execute("DELETE FROM tenant_emails WHERE email = ?", (norm,))
            conn.commit()
        finally:
            conn.close()


def resolve_tenant_for_email(email: str) -> str:
    init_registry()
    norm = email.strip().lower()
    if not norm:
        return DEMO_TENANT_ID
    with _lock:
        conn = _registry_conn()
        try:
            row = conn.execute(
                "SELECT tenant_id FROM tenant_emails WHERE email = ?",
                (norm,),
            ).fetchone()
        finally:
            conn.close()
    if not row:
        return DEMO_TENANT_ID
    tid = sanitize_tenant_id(row[0])
    if tid != DEMO_TENANT_ID and not (TENANTS_DIR / f"{tid}.db").exists():
        return DEMO_TENANT_ID
    return tid


def is_email_registered_elsewhere(email: str, current_tenant_id: str) -> bool:
    init_registry()
    norm = email.strip().lower()
    with _lock:
        conn = _registry_conn()
        try:
            row = conn.execute(
                "SELECT tenant_id FROM tenant_emails WHERE email = ?",
                (norm,),
            ).fetchone()
        finally:
            conn.close()
    return bool(row and row[0] != current_tenant_id)


def ensure_schema_columns(eng) -> None:
    def _ensure(conn, table: str, column: str, definition: str) -> None:
        cols = {row[1] for row in conn.execute(text(f"PRAGMA table_info({table})")).fetchall()}
        if cols and column not in cols:
            conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {definition}"))

    with eng.begin() as conn:
        _ensure(conn, "ai_recommendations", "tool_trace_json", "TEXT NOT NULL DEFAULT '[]'")
        _ensure(conn, "ai_recommendations", "manager_focus", "TEXT NOT NULL DEFAULT ''")
        _ensure(conn, "reviews", "is_live_stream", "BOOLEAN NOT NULL DEFAULT 0")
        _ensure(conn, "branch_operational_metrics", "is_live_stream", "BOOLEAN NOT NULL DEFAULT 0")
        _ensure(conn, "workspace_config", "logo_data_url", "TEXT NOT NULL DEFAULT ''")
        _ensure(conn, "workspace_config", "accent_color", "VARCHAR(20) NOT NULL DEFAULT '#171717'")
        _ensure(conn, "workspace_config", "backdrop_url", "TEXT NOT NULL DEFAULT '/wallpapers/default-backdrop.jpg'")
        _ensure(conn, "workspace_config", "backdrop_position", "VARCHAR(32) NOT NULL DEFAULT '50% 50%'")


def _get_or_create_factory(tenant_id: str) -> sessionmaker:
    from app.database import Base, SessionLocal

    tid = sanitize_tenant_id(tenant_id)
    if tid == DEMO_TENANT_ID:
        return SessionLocal

    with _lock:
        cached = _tenant_factories.get(tid)
        if cached is not None:
            return cached

        TENANTS_DIR.mkdir(parents=True, exist_ok=True)
        db_path = TENANTS_DIR / f"{tid}.db"
        eng = create_engine(
            f"sqlite:///{db_path}",
            connect_args={"check_same_thread": False},
            future=True,
        )

        @event.listens_for(eng, "connect")
        def _pragmas(dbapi_connection, _connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.execute("PRAGMA journal_mode=WAL")
            cursor.execute("PRAGMA busy_timeout=5000")
            cursor.close()

        Base.metadata.create_all(bind=eng)
        ensure_schema_columns(eng)

        factory = sessionmaker(autocommit=False, autoflush=False, bind=eng, future=True)
        _tenant_factories[tid] = factory
        return factory


def open_tenant_session(tenant_id: str | None) -> Session:
    tid = sanitize_tenant_id(tenant_id)
    factory = _get_or_create_factory(tid)
    db = factory()
    db.info["tenant_id"] = tid
    return db
