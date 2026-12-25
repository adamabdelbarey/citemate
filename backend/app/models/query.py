import uuid
from datetime import datetime, timezone

from sqlalchemy import DateTime, Float, ForeignKey, Integer, JSON, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _uuid() -> str:
    return str(uuid.uuid4())


class ResearchQuery(Base):
    __tablename__ = "research_queries"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    project_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("research_projects.id", ondelete="SET NULL"), index=True, nullable=True)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    intention: Mapped[str] = mapped_column(String(64), nullable=False)  # support, verify, contradict, both, topic, question
    raw_input: Mapped[str] = mapped_column(Text, nullable=False)
    uploaded_filename: Mapped[str | None] = mapped_column(String(255), nullable=True)
    status: Mapped[str] = mapped_column(String(32), default="pending", index=True)  # pending, running, completed, failed
    progress_percent: Mapped[int] = mapped_column(Integer, default=0)
    progress_stage: Mapped[str] = mapped_column(String(120), default="Queued")
    progress_log: Mapped[list] = mapped_column(JSON, default=list)
    provider_statuses: Mapped[dict] = mapped_column(JSON, default=dict)
    analysis_summary: Mapped[dict] = mapped_column(JSON, default=dict)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    total_raw_results: Mapped[int] = mapped_column(Integer, default=0)
    total_deduplicated: Mapped[int] = mapped_column(Integer, default=0)
    total_verified_pdfs: Mapped[int] = mapped_column(Integer, default=0)
    verification_method: Mapped[str] = mapped_column(String(64), default="deterministic_heuristic")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    owner = relationship("User", back_populates="queries")
    project = relationship("ResearchProject", back_populates="queries")
    configuration = relationship("SearchConfiguration", back_populates="query", uselist=False, cascade="all, delete-orphan")
    claims = relationship("Claim", back_populates="query", cascade="all, delete-orphan")
    paper_matches = relationship("QueryPaperMatch", back_populates="query", cascade="all, delete-orphan")


class SearchConfiguration(Base):
    __tablename__ = "search_configurations"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    query_id: Mapped[str] = mapped_column(String(36), ForeignKey("research_queries.id", ondelete="CASCADE"), unique=True, nullable=False)
    date_mode: Mapped[str] = mapped_column(String(32), default="any")  # any, custom, recent
    date_from: Mapped[str | None] = mapped_column(String(10), nullable=True)  # YYYY-MM-DD or YYYY
    date_to: Mapped[str | None] = mapped_column(String(10), nullable=True)
    database_mode: Mapped[str] = mapped_column(String(32), default="all")  # all, specific
    selected_databases: Mapped[list] = mapped_column(JSON, default=list)
    access_filter: Mapped[str] = mapped_column(String(32), default="both")  # open_only, paid_ok, both
    institutional_access: Mapped[str] = mapped_column(String(32), default="no_preference")  # yes, no, no_preference
    output_preferences: Mapped[list] = mapped_column(JSON, default=list)
    max_papers_per_provider: Mapped[int] = mapped_column(Integer, default=12)
    max_pdfs_to_analyze: Mapped[int] = mapped_column(Integer, default=8)
    citation_styles: Mapped[list] = mapped_column(JSON, default=lambda: ["apa7", "ieee", "mla", "chicago", "harvard"])

    query = relationship("ResearchQuery", back_populates="configuration")


class Claim(Base):
    __tablename__ = "claims"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    query_id: Mapped[str] = mapped_column(String(36), ForeignKey("research_queries.id", ondelete="CASCADE"), index=True, nullable=False)
    text: Mapped[str] = mapped_column(Text, nullable=False)
    order_index: Mapped[int] = mapped_column(Integer, default=0)
    concepts: Mapped[list] = mapped_column(JSON, default=list)
    entities: Mapped[list] = mapped_column(JSON, default=list)
    search_queries: Mapped[list] = mapped_column(JSON, default=list)
    ambiguities: Mapped[list] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    query = relationship("ResearchQuery", back_populates="claims")
    verifications = relationship("EvidenceVerification", back_populates="claim", cascade="all, delete-orphan")


class QueryPaperMatch(Base):
    __tablename__ = "query_paper_matches"
    __table_args__ = (
        UniqueConstraint("query_id", "paper_id", name="uq_query_paper"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    query_id: Mapped[str] = mapped_column(String(36), ForeignKey("research_queries.id", ondelete="CASCADE"), index=True, nullable=False)
    paper_id: Mapped[str] = mapped_column(String(36), ForeignKey("papers.id", ondelete="CASCADE"), index=True, nullable=False)
    relevance_score: Mapped[float] = mapped_column(Float, default=0.0)
    evidence_strength: Mapped[str] = mapped_column(String(40), default="INSUFFICIENT_EVIDENCE")
    verification_status: Mapped[str] = mapped_column(String(40), default="unverified")  # full_text_verified, abstract_only, unverified
    source_providers: Mapped[list] = mapped_column(JSON, default=list)
    matched_queries: Mapped[list] = mapped_column(JSON, default=list)
    rank: Mapped[int] = mapped_column(Integer, default=0)

    query = relationship("ResearchQuery", back_populates="paper_matches")
    paper = relationship("Paper", back_populates="query_matches")
