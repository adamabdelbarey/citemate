import uuid
from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _uuid() -> str:
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(200), nullable=False)
    institution: Mapped[str | None] = mapped_column(String(255), nullable=True)
    password_hash: Mapped[str] = mapped_column(String(512), nullable=False)
    has_institutional_access: Mapped[bool] = mapped_column(Boolean, default=False)
    default_citation_style: Mapped[str] = mapped_column(String(20), default="apa7")
    preferred_theme: Mapped[str] = mapped_column(String(20), default="system")
    encrypted_gemini_key: Mapped[str | None] = mapped_column(Text, nullable=True)
    gemini_key_hint: Mapped[str | None] = mapped_column(String(32), nullable=True)
    gemini_onboarding_done: Mapped[bool] = mapped_column(Boolean, default=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow)

    projects = relationship("ResearchProject", back_populates="owner", cascade="all, delete-orphan")
    queries = relationship("ResearchQuery", back_populates="owner", cascade="all, delete-orphan")
    saved_searches = relationship("SavedSearch", back_populates="owner", cascade="all, delete-orphan")
