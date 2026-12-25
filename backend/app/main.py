from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import auth, papers, projects, providers, research, settings as settings_api
from app.config import get_settings
from app.database import Base, SessionLocal, engine
from app.models.paper import AcademicProvider
from app.services.providers.registry import get_all_providers

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
logger = logging.getLogger(__name__)
settings = get_settings()


def _seed_providers() -> None:
    db = SessionLocal()
    try:
        for adapter in get_all_providers():
            existing = db.query(AcademicProvider).filter(AcademicProvider.id == adapter.provider_id).first()
            if existing:
                existing.is_enabled = adapter.is_configured()
                existing.notes = adapter.notes
            else:
                db.add(
                    AcademicProvider(
                        id=adapter.provider_id,
                        name=adapter.name,
                        base_url=adapter.base_url,
                        description=adapter.description,
                        requires_api_key=adapter.requires_api_key,
                        is_enabled=adapter.is_configured(),
                        supports_full_text_discovery=adapter.supports_full_text_discovery,
                        rate_limit_rpm=adapter.rate_limit_rpm,
                        notes=adapter.notes,
                    )
                )
        db.commit()
    finally:
        db.close()


from sqlalchemy import inspect, text

def _ensure_user_columns() -> None:
    """Safely add newly introduced optional columns on existing SQLite dev databases."""
    inspector = inspect(engine)
    if "users" not in inspector.get_table_names():
        return
    cols = {c["name"] for c in inspector.get_columns("users")}
    stmts = []
    if "encrypted_gemini_key" not in cols:
        stmts.append("ALTER TABLE users ADD COLUMN encrypted_gemini_key TEXT")
    if "gemini_key_hint" not in cols:
        stmts.append("ALTER TABLE users ADD COLUMN gemini_key_hint VARCHAR(32)")
    if "gemini_onboarding_done" not in cols:
        stmts.append("ALTER TABLE users ADD COLUMN gemini_onboarding_done BOOLEAN DEFAULT 0")
    if stmts:
        with engine.begin() as conn:
            for s in stmts:
                conn.execute(text(s))


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings.storage_path  # Ensure storage dirs exist
    Base.metadata.create_all(bind=engine)
    _ensure_user_columns()
    _seed_providers()
    logger.info("CiteMate backend started (DB: %s)", "postgres" if "postgres" in settings.resolved_database_url else "sqlite")
    yield


app = FastAPI(
    title="CiteMate API",
    description="Intelligent Academic Evidence & Citation Platform",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(providers.router)
app.include_router(research.router)
app.include_router(papers.router)
app.include_router(projects.router)
app.include_router(settings_api.router)


@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "service": "CiteMate",
        "version": "1.0.0",
        "llm_provider": settings.active_llm_provider,
    }
