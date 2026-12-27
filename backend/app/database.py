import os
from pathlib import Path

import jwt
from fastapi import Request
from sqlalchemy import create_engine, event
from sqlalchemy.orm import declarative_base, sessionmaker

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DB_PATH = BASE_DIR / "qsr_kds.db"
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{DEFAULT_DB_PATH}")
JWT_SECRET = os.getenv("QSR_KDS_JWT_SECRET", "qsr-kds-local-dev-secret-change-in-prod")

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, connect_args=connect_args, future=True)

if DATABASE_URL.startswith("sqlite"):
    @event.listens_for(engine, "connect")
    def _enable_sqlite_pragmas(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.execute("PRAGMA busy_timeout=5000")
        cursor.close()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)
Base = declarative_base()


def _extract_tenant_id(request: Request | None) -> str:
    if request is None:
        return "demo"
    auth_header = request.headers.get("authorization", "")
    if auth_header.lower().startswith("bearer "):
        token = auth_header.split(" ", 1)[1].strip()
        try:
            payload = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
            tid = payload.get("tenant_id")
            if isinstance(tid, str) and tid.strip():
                return tid.strip()
        except Exception:
            pass
    return "demo"


def get_db(request: Request):
    from app.tenants import open_tenant_session

    tenant_id = _extract_tenant_id(request)
    db = open_tenant_session(tenant_id)
    try:
        yield db
    finally:
        db.close()
