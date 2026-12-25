from __future__ import annotations

import asyncio
import uuid
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import PlainTextResponse
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models.evidence import Citation, EvidencePassage, EvidenceVerification
from app.models.paper import Paper
from app.models.pdf import PDFAnnotation, PDFDocument
from app.models.query import Claim, QueryPaperMatch, ResearchQuery, SearchConfiguration
from app.models.user import User
from app.schemas.api import CreateResearchRequest, ResearchStatusResponse
from app.services.pdf_service import extract_text_from_uploaded_file
from app.services.pipeline import run_research_pipeline
from app.services.query_engine import extract_document_statements
from app.services.report_export import (
    export_query_bibtex,
    export_query_csv,
    export_query_markdown,
    export_query_ris,
)
from app.services.security import get_current_user, safe_filename

router = APIRouter(prefix="/api/research", tags=["research"])


def _serialize_paper_result(
    db: Session,
    match: QueryPaperMatch,
    query_id: str,
) -> dict:
    paper: Paper = match.paper
    pdf_doc = paper.pdf_document

    verifications = (
        db.query(EvidenceVerification)
        .join(Claim, EvidenceVerification.claim_id == Claim.id)
        .filter(Claim.query_id == query_id, EvidenceVerification.paper_id == paper.id)
        .all()
    )

    evidence_items = []
    for v in verifications:
        p = v.passage
        evidence_items.append({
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
            "model_name": v.model_name,
        })

    citations = {
        c.style: {
            "parenthetical": c.parenthetical,
            "narrative": c.narrative,
            "reference_entry": c.reference_entry,
            "doi_url": c.doi_url,
            "warnings": c.warnings or [],
        }
        for c in paper.citations
    }

    has_original_pdf = bool(pdf_doc and pdf_doc.local_path and Path(pdf_doc.local_path).exists())
    has_annotated_pdf = bool(pdf_doc and pdf_doc.annotated_path and Path(pdf_doc.annotated_path).exists())

    return {
        "paper_id": paper.id,
        "rank": match.rank,
        "title": paper.title,
        "authors": [
            {
                "full_name": a.full_name,
                "family_name": a.family_name,
                "given_name": a.given_name,
                "is_corporate": a.is_corporate,
            }
            for a in paper.authors
        ],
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
        "citation_count": paper.citation_count,
        "abstract": paper.abstract,
        "is_open_access": paper.is_open_access,
        "access_status": paper.access_status,
        "oa_license": paper.oa_license,
        "source_url": paper.source_url,
        "pdf_url": paper.pdf_url,
        "relevance_score": match.relevance_score,
        "evidence_strength": match.evidence_strength,
        "verification_status": match.verification_status,
        "source_providers": match.source_providers or [],
        "matched_queries": match.matched_queries or [],
        "metadata_warnings": paper.metadata_warnings or [],
        "evidence": evidence_items,
        "citations": citations,
        "pdf": {
            "download_status": pdf_doc.download_status if pdf_doc else "unavailable",
            "page_count": pdf_doc.page_count if pdf_doc else None,
            "is_scanned": pdf_doc.is_scanned if pdf_doc else False,
            "ocr_applied": pdf_doc.ocr_applied if pdf_doc else False,
            "extraction_engine": pdf_doc.extraction_engine if pdf_doc else None,
            "has_original_pdf": has_original_pdf,
            "has_annotated_pdf": has_annotated_pdf,
            "annotation_count": len(pdf_doc.annotations) if pdf_doc else 0,
            "applied_annotation_count": sum(1 for a in pdf_doc.annotations if a.applied_to_pdf) if pdf_doc else 0,
            "error_message": pdf_doc.error_message if pdf_doc else None,
        },
    }


@router.post("/upload-document")
async def upload_document(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    settings = get_settings()
    filename = safe_filename(file.filename or "upload.pdf")
    suffix = Path(filename).suffix.lower()
    if suffix not in (".pdf", ".txt", ".md"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported file type. Upload a PDF, TXT, or Markdown file.",
        )

    data = await file.read()
    max_bytes = settings.max_upload_mb * 1024 * 1024
    if len(data) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds {settings.max_upload_mb} MB limit.",
        )
    if suffix == ".pdf" and not data[:1024].lstrip().startswith(b"%PDF"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file does not appear to be a valid PDF.",
        )

    save_path = settings.storage_path / "uploads" / f"{uuid.uuid4()}_{filename}"
    save_path.write_bytes(data)
    try:
        text = extract_text_from_uploaded_file(save_path)
    finally:
        # Clean up temporary upload immediately after extracting selectable text
        save_path.unlink(missing_ok=True)

    statements = extract_document_statements(text)
    return {
        "filename": file.filename or filename,
        "character_count": len(text),
        "statements": statements,
    }


@router.post("", status_code=status.HTTP_202_ACCEPTED)
async def create_research_query(
    payload: CreateResearchRequest,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.date_mode == "custom" and not payload.date_from and not payload.date_to:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide at least a start or end date when using a custom publication date range.",
        )

    title = (payload.title or "").strip()
    if not title:
        snippet = payload.raw_input.strip().splitlines()[0].strip()
        title = snippet[:88] + ("..." if len(snippet) > 88 else "")

    query = ResearchQuery(
        user_id=current_user.id,
        project_id=payload.project_id,
        title=title,
        intention=payload.intention,
        raw_input=payload.raw_input.strip(),
        uploaded_filename=payload.uploaded_filename,
        status="pending",
        progress_percent=0,
        progress_stage="Queued",
        progress_log=[],
    )
    db.add(query)
    db.flush()

    config = SearchConfiguration(
        query_id=query.id,
        date_mode=payload.date_mode,
        date_from=payload.date_from if payload.date_mode == "custom" else None,
        date_to=payload.date_to if payload.date_mode == "custom" else None,
        database_mode=payload.database_mode,
        selected_databases=payload.selected_databases if payload.database_mode == "specific" else [],
        access_filter=payload.access_filter,
        institutional_access=payload.institutional_access,
        output_preferences=payload.output_preferences,
        citation_styles=payload.citation_styles,
        max_papers_per_provider=payload.max_papers_per_provider,
        max_pdfs_to_analyze=payload.max_pdfs_to_analyze,
    )
    db.add(config)
    db.commit()
    db.refresh(query)

    # Launch pipeline in background using the current event loop
    background_tasks.add_task(run_research_pipeline, query.id, payload.selected_statements)

    return {
        "id": query.id,
        "title": query.title,
        "status": query.status,
        "intention": query.intention,
        "created_at": query.created_at,
    }


@router.get("")
def list_my_queries(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    queries = (
        db.query(ResearchQuery)
        .filter(ResearchQuery.user_id == current_user.id)
        .order_by(ResearchQuery.created_at.desc())
        .limit(50)
        .all()
    )
    return [
        {
            "id": q.id,
            "title": q.title,
            "project_id": q.project_id,
            "intention": q.intention,
            "status": q.status,
            "progress_percent": q.progress_percent,
            "total_deduplicated": q.total_deduplicated,
            "total_verified_pdfs": q.total_verified_pdfs,
            "verification_method": q.verification_method,
            "created_at": q.created_at,
            "completed_at": q.completed_at,
        }
        for q in queries
    ]


@router.get("/{query_id}/status", response_model=ResearchStatusResponse)
def get_research_status(
    query_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = (
        db.query(ResearchQuery)
        .filter(ResearchQuery.id == query_id, ResearchQuery.user_id == current_user.id)
        .first()
    )
    if not query:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Research search not found.")
    return ResearchStatusResponse(
        id=query.id,
        title=query.title,
        status=query.status,
        progress_percent=query.progress_percent,
        progress_stage=query.progress_stage,
        progress_log=query.progress_log or [],
        provider_statuses=query.provider_statuses or {},
        total_raw_results=query.total_raw_results,
        total_deduplicated=query.total_deduplicated,
        total_verified_pdfs=query.total_verified_pdfs,
        verification_method=query.verification_method,
        error_message=query.error_message,
    )


@router.get("/{query_id}")
def get_research_results(
    query_id: str,
    classification: str | None = Query(default=None),
    provider: str | None = Query(default=None),
    access_status: str | None = Query(default=None),
    publication_type: str | None = Query(default=None),
    year_from: int | None = Query(default=None),
    year_to: int | None = Query(default=None),
    sort: str = Query(default="relevance"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = (
        db.query(ResearchQuery)
        .filter(ResearchQuery.id == query_id, ResearchQuery.user_id == current_user.id)
        .first()
    )
    if not query:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Research search not found.")

    cfg = query.configuration
    matches_q = db.query(QueryPaperMatch).filter(QueryPaperMatch.query_id == query.id)
    matches = matches_q.all()

    results = [
        _serialize_paper_result(db, m, query.id)
        for m in matches
        if m.evidence_strength in ("DIRECT_SUPPORT", "PARTIAL_SUPPORT")
    ]
    # Also ensure only supporting/partial passages appear inside each paper card
    for r in results:
        r["evidence"] = [
            ev for ev in r["evidence"] if ev["classification"] in ("DIRECT_SUPPORT", "PARTIAL_SUPPORT")
        ]

    if classification and classification != "ALL":
        results = [r for r in results if r["evidence_strength"] == classification]
    if provider and provider != "ALL":
        results = [r for r in results if provider in (r["source_providers"] or [])]
    if access_status and access_status != "ALL":
        results = [r for r in results if r["access_status"] == access_status]
    if publication_type and publication_type != "ALL":
        results = [r for r in results if r["publication_type"] == publication_type]
    if year_from is not None:
        results = [r for r in results if r["publication_year"] and r["publication_year"] >= year_from]
    if year_to is not None:
        results = [r for r in results if r["publication_year"] and r["publication_year"] <= year_to]

    if sort == "date_desc":
        results.sort(key=lambda r: (r["publication_year"] or 0, r["relevance_score"]), reverse=True)
    elif sort == "date_asc":
        results.sort(key=lambda r: (r["publication_year"] or 9999, -r["relevance_score"]))
    else:
        results.sort(key=lambda r: r["relevance_score"], reverse=True)

    return {
        "id": query.id,
        "title": query.title,
        "project_id": query.project_id,
        "intention": query.intention,
        "raw_input": query.raw_input,
        "uploaded_filename": query.uploaded_filename,
        "status": query.status,
        "progress_percent": query.progress_percent,
        "progress_stage": query.progress_stage,
        "progress_log": query.progress_log or [],
        "provider_statuses": query.provider_statuses or {},
        "analysis_summary": query.analysis_summary or {},
        "verification_method": query.verification_method,
        "total_raw_results": query.total_raw_results,
        "total_deduplicated": query.total_deduplicated,
        "total_verified_pdfs": query.total_verified_pdfs,
        "error_message": query.error_message,
        "created_at": query.created_at,
        "completed_at": query.completed_at,
        "configuration": {
            "date_mode": cfg.date_mode,
            "date_from": cfg.date_from,
            "date_to": cfg.date_to,
            "database_mode": cfg.database_mode,
            "selected_databases": cfg.selected_databases,
            "access_filter": cfg.access_filter,
            "institutional_access": cfg.institutional_access,
            "output_preferences": cfg.output_preferences,
            "citation_styles": cfg.citation_styles,
        } if cfg else None,
        "claims": [
            {
                "id": c.id,
                "text": c.text,
                "concepts": c.concepts,
                "entities": c.entities,
                "search_queries": c.search_queries,
                "ambiguities": c.ambiguities,
            }
            for c in sorted(query.claims, key=lambda x: x.order_index)
        ],
        "results": results,
    }


@router.get("/{query_id}/export/{fmt}")
def export_research_report(
    query_id: str,
    fmt: str,
    style: str = Query(default="apa7"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = (
        db.query(ResearchQuery)
        .filter(ResearchQuery.id == query_id, ResearchQuery.user_id == current_user.id)
        .first()
    )
    if not query:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Research search not found.")

    fmt_low = fmt.lower()
    slug = safe_filename(query.title, "citemate-report")
    if fmt_low == "markdown" or fmt_low == "md":
        content = export_query_markdown(db, query, style=style)
        return PlainTextResponse(
            content,
            media_type="text/markdown; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{slug}.md"'},
        )
    if fmt_low == "bibtex" or fmt_low == "bib":
        content = export_query_bibtex(db, query)
        return PlainTextResponse(
            content,
            media_type="application/x-bibtex; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{slug}.bib"'},
        )
    if fmt_low == "ris":
        content = export_query_ris(db, query)
        return PlainTextResponse(
            content,
            media_type="application/x-research-info-systems; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{slug}.ris"'},
        )
    if fmt_low == "csv":
        content = export_query_csv(db, query, style=style)
        return PlainTextResponse(
            content,
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{slug}.csv"'},
        )
    raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Supported export formats: markdown, bibtex, ris, csv.")


@router.delete("/{query_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_research_query(
    query_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = (
        db.query(ResearchQuery)
        .filter(ResearchQuery.id == query_id, ResearchQuery.user_id == current_user.id)
        .first()
    )
    if not query:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Research search not found.")
    db.delete(query)
    db.commit()
