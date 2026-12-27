from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.audit import backfill_initial_audit_logs
from app.auth import hash_password
from app.database import Base, SessionLocal, engine
from app.ingestion_worker import (
    ensure_default_workspace_and_connectors,
    start_ingestion_worker,
    stop_ingestion_worker,
)
from app.models import User
from app.routers import (
    ai_router,
    analyst_router,
    analytics_router,
    auth_router,
    cases_router,
    ingestion_router,
    mock_provider_router,
    simulation_router,
    workspace_router,
)
from app.simulation_engine import ensure_initial_calibrations
from app.tenants import ensure_schema_columns, init_registry

Base.metadata.create_all(bind=engine)
ensure_schema_columns(engine)
init_registry()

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
    ensure_default_workspace_and_connectors(_db)
    ensure_initial_calibrations(_db)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await start_ingestion_worker()
    try:
        yield
    finally:
        await stop_ingestion_worker()


app = FastAPI(
    title="QSR Operasyonel Karar Destek Sistemi API",
    version="2.1.0",
    description="Çok kaynaklı müşteri geri bildirimi, kök neden analizi, canlı veri akışı, Monte Carlo simülasyonu ve geri beslemeli aksiyon onay API'si.",
    lifespan=lifespan,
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
app.include_router(mock_provider_router.router)
app.include_router(ingestion_router.router)
app.include_router(simulation_router.router)
app.include_router(workspace_router.router)


@app.get("/")
def root():
    return {
        "service": "QSR Operasyonel Karar Destek Sistemi API",
        "version": "2.1.0",
        "docs": "/docs",
        "health": "/api/health",
    }


@app.get("/api/health")
def health():
    return {"status": "ok", "version": "2.1.0"}
