import uuid
from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _uuid() -> str:
    return str(uuid.uuid4())


class PDFDocument(Base):
    __tablename__ = "pdf_documents"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    paper_id: Mapped[str] = mapped_column(String(36), ForeignKey("papers.id", ondelete="CASCADE"), unique=True, nullable=False)
    original_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    local_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    annotated_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    sha256: Mapped[str | None] = mapped_column(String(64), nullable=True)
    file_size_bytes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    page_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    is_scanned: Mapped[bool] = mapped_column(Boolean, default=False)
    ocr_applied: Mapped[bool] = mapped_column(Boolean, default=False)
    extraction_engine: Mapped[str] = mapped_column(String(48), default="pymupdf")
    download_status: Mapped[str] = mapped_column(String(40), default="pending")  # downloaded, failed, unavailable, skipped
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    sections_meta: Mapped[list] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow)

    paper = relationship("Paper", back_populates="pdf_document")
    annotations = relationship("PDFAnnotation", back_populates="pdf_document", cascade="all, delete-orphan")


class PDFAnnotation(Base):
    __tablename__ = "pdf_annotations"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    pdf_document_id: Mapped[str] = mapped_column(String(36), ForeignKey("pdf_documents.id", ondelete="CASCADE"), index=True, nullable=False)
    passage_id: Mapped[str] = mapped_column(String(36), ForeignKey("evidence_passages.id", ondelete="CASCADE"), index=True, nullable=False)
    claim_id: Mapped[str | None] = mapped_column(String(36), ForeignKey("claims.id", ondelete="SET NULL"), nullable=True)
    classification: Mapped[str] = mapped_column(String(40), nullable=False)
    page_number: Mapped[int] = mapped_column(Integer, nullable=False)
    rects: Mapped[list] = mapped_column(JSON, default=list)
    highlight_color: Mapped[str] = mapped_column(String(16), default="#FDE047")
    note_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    applied_to_pdf: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    pdf_document = relationship("PDFDocument", back_populates="annotations")
