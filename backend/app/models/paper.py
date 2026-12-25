import uuid
from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _uuid() -> str:
    return str(uuid.uuid4())


class AcademicProvider(Base):
    __tablename__ = "academic_providers"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)  # openalex, crossref, europe_pmc, semantic_scholar, ieee, elsevier
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    base_url: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="")
    requires_api_key: Mapped[bool] = mapped_column(Boolean, default=False)
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    supports_full_text_discovery: Mapped[bool] = mapped_column(Boolean, default=True)
    rate_limit_rpm: Mapped[int] = mapped_column(Integer, default=60)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)


class Paper(Base):
    __tablename__ = "papers"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    doi: Mapped[str | None] = mapped_column(String(255), unique=True, index=True, nullable=True)
    normalized_title: Mapped[str] = mapped_column(String(512), index=True, nullable=False)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    abstract: Mapped[str | None] = mapped_column(Text, nullable=True)
    publication_year: Mapped[int | None] = mapped_column(Integer, index=True, nullable=True)
    publication_date: Mapped[str | None] = mapped_column(String(32), nullable=True)
    journal: Mapped[str | None] = mapped_column(String(512), nullable=True)
    publisher: Mapped[str | None] = mapped_column(String(512), nullable=True)
    volume: Mapped[str | None] = mapped_column(String(64), nullable=True)
    issue: Mapped[str | None] = mapped_column(String(64), nullable=True)
    pages: Mapped[str | None] = mapped_column(String(64), nullable=True)
    publication_type: Mapped[str] = mapped_column(String(64), default="journal-article")
    language: Mapped[str | None] = mapped_column(String(16), nullable=True)
    citation_count: Mapped[int | None] = mapped_column(Integer, nullable=True)

    # Access & legal full-text metadata
    access_status: Mapped[str] = mapped_column(
        String(48), default="metadata_or_abstract_only"
    )  # open_access_full_text, institutional_access_available, paid_unavailable, metadata_or_abstract_only
    is_open_access: Mapped[bool] = mapped_column(Boolean, default=False)
    oa_license: Mapped[str | None] = mapped_column(String(120), nullable=True)
    source_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    pdf_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    provider_ids: Mapped[dict] = mapped_column(JSON, default=dict)  # {"openalex": "W...", "pmid": "...", "pmcid": "..."}
    metadata_warnings: Mapped[list] = mapped_column(JSON, default=list)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow)

    authors = relationship("PaperAuthor", back_populates="paper", cascade="all, delete-orphan", order_by="PaperAuthor.position")
    passages = relationship("EvidencePassage", back_populates="paper", cascade="all, delete-orphan")
    citations = relationship("Citation", back_populates="paper", cascade="all, delete-orphan")
    pdf_document = relationship("PDFDocument", back_populates="paper", uselist=False, cascade="all, delete-orphan")
    query_matches = relationship("QueryPaperMatch", back_populates="paper", cascade="all, delete-orphan")


class PaperAuthor(Base):
    __tablename__ = "paper_authors"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    paper_id: Mapped[str] = mapped_column(String(36), ForeignKey("papers.id", ondelete="CASCADE"), index=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(255), nullable=False)
    family_name: Mapped[str | None] = mapped_column(String(150), nullable=True)
    given_name: Mapped[str | None] = mapped_column(String(150), nullable=True)
    is_corporate: Mapped[bool] = mapped_column(Boolean, default=False)
    orcid: Mapped[str | None] = mapped_column(String(64), nullable=True)
    position: Mapped[int] = mapped_column(Integer, default=0)

    paper = relationship("Paper", back_populates="authors")
