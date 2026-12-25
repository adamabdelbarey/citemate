from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.evidence import EvidencePassage, EvidenceVerification
from app.models.paper import Paper
from app.models.query import QueryPaperMatch, ResearchQuery
from app.models.user import User
from app.services.citation_service import AuthorInfo, BibliographicRecord, format_bibtex, format_ris
from app.services.security import get_current_user, get_optional_user, safe_filename

router = APIRouter(prefix="/api/papers", tags=["papers"])


@router.get("/{paper_id}")
def get_paper_detail(
    paper_id: str,
    query_id: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    paper = db.query(Paper).filter(Paper.id == paper_id).first()
    if not paper:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Paper not found.")

    pdf_doc = paper.pdf_document
    passages_q = db.query(EvidencePassage).filter(EvidencePassage.paper_id == paper.id)
    if query_id:
        # Ensure user owns the query
        q_obj = db.query(ResearchQuery).filter(ResearchQuery.id == query_id, ResearchQuery.user_id == current_user.id).first()
        if q_obj:
            passages_q = passages_q.filter(EvidencePassage.query_id == query_id)
    passages = passages_q.all()

    annotations_data = []
    if pdf_doc:
        for a in pdf_doc.annotations:
            annotations_data.append({
                "id": a.id,
                "passage_id": a.passage_id,
                "claim_id": a.claim_id,
                "classification": a.classification,
                "page_number": a.page_number,
                "rects": a.rects or [],
                "highlight_color": a.highlight_color,
                "note_text": a.note_text,
                "applied_to_pdf": a.applied_to_pdf,
            })

    evidence_data = []
    for p in passages:
        vers = db.query(EvidenceVerification).filter(EvidenceVerification.passage_id == p.id).all()
        for v in vers:
            evidence_data.append({
                "verification_id": v.id,
                "claim_id": v.claim_id,
                "claim_text": v.claim.text,
                "passage_id": p.id,
                "exact_text": p.exact_text,
                "surrounding_context": p.surrounding_context,
                "section_heading": p.section_heading,
                "page_number": p.page_number,
                "source_type": p.source_type,
                "coordinates": p.coordinates or [],
                "coordinates_verified": p.coordinates_verified,
                "extraction_method": p.extraction_method,
                "classification": v.classification,
                "relationship_type": v.relationship_type,
                "study_type": v.study_type,
                "confidence": v.confidence,
                "explanation": v.explanation,
                "limitations": v.limitations,
                "verification_status": v.verification_status,
                "verification_method": v.verification_method,
            })

    bib = BibliographicRecord(
        title=paper.title,
        authors=[
            AuthorInfo(full_name=a.full_name, family_name=a.family_name, given_name=a.given_name, is_corporate=a.is_corporate)
            for a in paper.authors
        ],
        year=paper.publication_year,
        publication_date=paper.publication_date,
        journal=paper.journal,
        publisher=paper.publisher,
        volume=paper.volume,
        issue=paper.issue,
        pages=paper.pages,
        doi=paper.doi,
        source_url=paper.source_url,
        publication_type=paper.publication_type,
    )

    return {
        "id": paper.id,
        "title": paper.title,
        "authors": [{"full_name": a.full_name, "family_name": a.family_name, "given_name": a.given_name, "is_corporate": a.is_corporate} for a in paper.authors],
        "publication_year": paper.publication_year,
        "publication_date": paper.publication_date,
        "journal": paper.journal,
        "publisher": paper.publisher,
        "volume": paper.volume,
        "issue": paper.issue,
        "pages": paper.pages,
        "publication_type": paper.publication_type,
        "doi": paper.doi,
        "doi_url": f"https://doi.org/{paper.doi}" if paper.doi else None,
        "abstract": paper.abstract,
        "is_open_access": paper.is_open_access,
        "access_status": paper.access_status,
        "oa_license": paper.oa_license,
        "source_url": paper.source_url,
        "pdf_url": paper.pdf_url,
        "metadata_warnings": paper.metadata_warnings or [],
        "citations": {
            c.style: {
                "parenthetical": c.parenthetical,
                "narrative": c.narrative,
                "reference_entry": c.reference_entry,
                "doi_url": c.doi_url,
                "warnings": c.warnings or [],
            }
            for c in paper.citations
        },
        "bibtex": format_bibtex(bib),
        "ris": format_ris(bib),
        "pdf": {
            "download_status": pdf_doc.download_status if pdf_doc else "unavailable",
            "page_count": pdf_doc.page_count if pdf_doc else None,
            "is_scanned": pdf_doc.is_scanned if pdf_doc else False,
            "ocr_applied": pdf_doc.ocr_applied if pdf_doc else False,
            "extraction_engine": pdf_doc.extraction_engine if pdf_doc else None,
            "sections_meta": pdf_doc.sections_meta if pdf_doc else [],
            "has_original_pdf": bool(pdf_doc and pdf_doc.local_path and Path(pdf_doc.local_path).exists()),
            "has_annotated_pdf": bool(pdf_doc and pdf_doc.annotated_path and Path(pdf_doc.annotated_path).exists()),
            "error_message": pdf_doc.error_message if pdf_doc else None,
            "annotations": annotations_data,
        },
        "evidence": evidence_data,
    }


@router.get("/{paper_id}/pdf/original")
def download_original_pdf(
    paper_id: str,
    download: bool = Query(default=False),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
):
    paper = db.query(Paper).filter(Paper.id == paper_id).first()
    if not paper or not paper.pdf_document or not paper.pdf_document.local_path:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Original open-access PDF is not available.")
    path = Path(paper.pdf_document.local_path)
    if not path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="PDF file missing from storage.")
    slug = safe_filename(paper.title, paper.id)
    disposition = f'attachment; filename="{slug}.pdf"' if download else f'inline; filename="{slug}.pdf"'
    return FileResponse(str(path), media_type="application/pdf", headers={"Content-Disposition": disposition})


@router.get("/{paper_id}/pdf/annotated")
def download_annotated_pdf(
    paper_id: str,
    download: bool = Query(default=True),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_user),
):
    paper = db.query(Paper).filter(Paper.id == paper_id).first()
    if not paper or not paper.pdf_document or not paper.pdf_document.annotated_path:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No highlighted PDF has been generated for this publication.",
        )
    path = Path(paper.pdf_document.annotated_path)
    if not path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Annotated PDF missing from storage.")
    slug = safe_filename(paper.title, paper.id)
    disposition = f'attachment; filename="{slug}_highlighted.pdf"' if download else f'inline; filename="{slug}_highlighted.pdf"'
    return FileResponse(str(path), media_type="application/pdf", headers={"Content-Disposition": disposition})
