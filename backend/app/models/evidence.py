import uuid
from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, JSON, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _uuid() -> str:
    return str(uuid.uuid4())


class EvidencePassage(Base):
    __tablename__ = "evidence_passages"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    paper_id: Mapped[str] = mapped_column(String(36), ForeignKey("papers.id", ondelete="CASCADE"), index=True, nullable=False)
    query_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("research_queries.id", ondelete="CASCADE"), index=True, nullable=True)
    source_type: Mapped[str] = mapped_column(String(32), default="pdf_full_text")  # pdf_full_text, abstract
    exact_text: Mapped[str] = mapped_column(Text, nullable=False)
    surrounding_context: Mapped[str | None] = mapped_column(Text, nullable=True)
    section_heading: Mapped[str | None] = mapped_column(String(255), nullable=True)
    page_number: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # Coordinates stored as normalized and raw PDF points: [{"x0":..,"y0":..,"x1":..,"y1":..,"page":1,"page_width":..,"page_height":..}]
    coordinates: Mapped[list] = mapped_column(JSON, default=list)
    coordinates_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    extraction_method: Mapped[str] = mapped_column(String(48), default="pymupdf")  # pymupdf, grobid, ocr, abstract
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    paper = relationship("Paper", back_populates="passages")
    verifications = relationship("EvidenceVerification", back_populates="passage", cascade="all, delete-orphan")


class EvidenceVerification(Base):
    __tablename__ = "evidence_verifications"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    claim_id: Mapped[str] = mapped_column(String(36), ForeignKey("claims.id", ondelete="CASCADE"), index=True, nullable=False)
    passage_id: Mapped[str] = mapped_column(String(36), ForeignKey("evidence_passages.id", ondelete="CASCADE"), index=True, nullable=False)
    paper_id: Mapped[str] = mapped_column(String(36), ForeignKey("papers.id", ondelete="CASCADE"), index=True, nullable=False)
    classification: Mapped[str] = mapped_column(
        String(40), nullable=False, index=True
    )  # DIRECT_SUPPORT, PARTIAL_SUPPORT, CONTRADICTS, CONTEXTUAL, INSUFFICIENT_EVIDENCE
    relationship_type: Mapped[str | None] = mapped_column(String(40), nullable=True)  # causal, correlational, descriptive, unclear
    study_type: Mapped[str | None] = mapped_column(String(40), nullable=True)  # experimental, observational, meta_analysis, review, theoretical, unspecified
    confidence: Mapped[float] = mapped_column(Float, default=0.0)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    limitations: Mapped[str | None] = mapped_column(Text, nullable=True)
    verification_status: Mapped[str] = mapped_column(String(40), default="unverified")  # verified_full_text, abstract_only, unverified
    verification_method: Mapped[str] = mapped_column(String(48), default="deterministic_heuristic")  # llm_verified, deterministic_heuristic
    model_name: Mapped[str | None] = mapped_column(String(100), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    claim = relationship("Claim", back_populates="verifications")
    passage = relationship("EvidencePassage", back_populates="verifications")
    paper = relationship("Paper")


class Citation(Base):
    __tablename__ = "citations"
    __table_args__ = (
        UniqueConstraint("paper_id", "style", name="uq_paper_citation_style"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    paper_id: Mapped[str] = mapped_column(String(36), ForeignKey("papers.id", ondelete="CASCADE"), index=True, nullable=False)
    style: Mapped[str] = mapped_column(String(24), nullable=False)  # apa7, ieee, mla, chicago, harvard
    parenthetical: Mapped[str] = mapped_column(Text, nullable=False)
    narrative: Mapped[str] = mapped_column(Text, nullable=False)
    reference_entry: Mapped[str] = mapped_column(Text, nullable=False)
    doi_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    warnings: Mapped[list] = mapped_column(JSON, default=list)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow)

    paper = relationship("Paper", back_populates="citations")
