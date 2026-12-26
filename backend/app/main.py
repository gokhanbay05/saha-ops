from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.audit import backfill_initial_audit_logs
from app.auth import hash_password
from app.database import Base, SessionLocal, engine
from app.models import User
from app.routers import ai_router, analyst_router, analytics_router, auth_router, cases_router

Base.metadata.create_all(bind=engine)

# Safe lightweight column migration & default super_admin bootstrap for existing SQLite databases
with engine.begin() as _conn:
    _cols = {
        row[1]
        for row in _conn.execute(text("PRAGMA table_info(ai_recommendations)")).fetchall()
    }
    if _cols and "tool_trace_json" not in _cols:
        _conn.execute(
            text("ALTER TABLE ai_recommendations ADD COLUMN tool_trace_json TEXT NOT NULL DEFAULT '[]'")
        )
    if _cols and "manager_focus" not in _cols:
        _conn.execute(
            text("ALTER TABLE ai_recommendations ADD COLUMN manager_focus TEXT NOT NULL DEFAULT ''")
        )

with SessionLocal() as _db:
    if not _db.query(User).filter(User.email == "admin@qsr.local").first():
        _db.add(
            User(
                email="admin@qsr.local",
                password_hash=hash_password("123456"),
                full_name="Gökhan Bay",
                title="Sistem Yöneticisi",
                role="super_admin",
                region_id=None,
                branch_id=None,
                is_active=True,
            )
        )
        _db.commit()
    backfill_initial_audit_logs(_db)

app = FastAPI(
    title="QSR Operasyonel Karar Destek Sistemi API",
    version="2.0.0",
    description="Çok kaynaklı müşteri geri bildirimi, kök neden analizi, operasyonel telemetri ve geri beslemeli aksiyon onay API'si.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router.router)
app.include_router(analytics_router.router)
app.include_router(cases_router.router)
app.include_router(analyst_router.router)
app.include_router(ai_router.router)


@app.get("/")
def root():
    return {
        "service": "QSR Operasyonel Karar Destek Sistemi API",
        "version": "2.0.0",
        "docs": "/docs",
        "health": "/api/health",
    }


@app.get("/api/health")
def health():
    return {"status": "ok", "version": "2.0.0"}
