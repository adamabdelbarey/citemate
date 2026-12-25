from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timezone
from pathlib import Path

import httpx
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import SessionLocal
from app.models.evidence import Citation, EvidencePassage, EvidenceVerification
from app.models.paper import Paper, PaperAuthor
from app.models.pdf import PDFAnnotation, PDFDocument
from app.models.query import Claim, QueryPaperMatch, ResearchQuery, SearchConfiguration
from app.models.user import User
from app.services.annotation_service import AnnotationTarget, generate_annotated_pdf, locate_passage_in_pdf
from app.services.citation_service import (
    AuthorInfo,
    BibliographicRecord,
    assign_year_suffixes,
    format_citation,
)
from app.services.deduplication import MergedPaper, deduplicate_papers
from app.services.evidence_engine import (
    scan_full_paper_for_support,
    score_text_relevance,
    screen_papers_with_gemini,
)
from app.services.llm_client import LLMClient
from app.services.pdf_service import (
    ExtractedParagraph,
    download_open_access_pdf,
    extract_pdf_structure,
    try_grobid_extract,
)
from app.services.providers.base import NormalizedPaper
from app.services.providers.registry import get_operational_providers
from app.services.query_engine import analyze_claim, split_claims
from app.services.security import decrypt_secret

logger = logging.getLogger(__name__)

_STRENGTH_RANK = {
    "DIRECT_SUPPORT": 2,
    "PARTIAL_SUPPORT": 1,
}


def _append_log(db: Session, query: ResearchQuery, percent: int, stage: str, detail: str | None = None) -> None:
    query.progress_percent = percent
    query.progress_stage = stage
    entries = list(query.progress_log or [])
    entries.append({
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "stage": stage,
        "percent": percent,
        "detail": detail,
    })
    query.progress_log = entries
    db.commit()


def _resolve_dates(config: SearchConfiguration) -> tuple[str | None, str | None]:
    if config.date_mode == "custom":
        return config.date_from or None, config.date_to or None
    if config.date_mode == "recent":
        current_year = datetime.now(timezone.utc).year
        return f"{current_year - 3}-01-01", None
    return None, None


def _upsert_paper(db: Session, merged: MergedPaper, institutional_access: str) -> Paper:
    existing: Paper | None = None
    if merged.doi:
        existing = db.query(Paper).filter(Paper.doi == merged.doi).first()
    if not existing:
        existing = (
            db.query(Paper)
            .filter(Paper.normalized_title == merged.normalized_title)
            .first()
        )

    access_status = merged.access_status
    if access_status == "paid_unavailable" and institutional_access == "yes":
        access_status = "institutional_access_available"

    warnings: list[str] = []
    if not merged.authors:
        warnings.append("Author metadata incomplete.")
    if not merged.publication_year:
        warnings.append("Publication date unavailable.")
    if not merged.doi:
        warnings.append("No DOI verified from source databases.")

    if existing:
        # Enrich missing fields without destroying previously extracted records
        if not existing.abstract and merged.abstract:
            existing.abstract = merged.abstract
        if not existing.pdf_url and merged.pdf_url:
            existing.pdf_url = merged.pdf_url
        if not existing.journal and merged.journal:
            existing.journal = merged.journal
        if not existing.publisher and merged.publisher:
            existing.publisher = merged.publisher
        if not existing.volume and merged.volume:
            existing.volume = merged.volume
        if not existing.issue and merged.issue:
            existing.issue = merged.issue
        if not existing.pages and merged.pages:
            existing.pages = merged.pages
        if not existing.publication_year and merged.publication_year:
            existing.publication_year = merged.publication_year
        if merged.is_open_access:
            existing.is_open_access = True
        if existing.pdf_url and existing.is_open_access:
            existing.access_status = "open_access_full_text"
        elif existing.access_status == "paid_unavailable" and institutional_access == "yes":
            existing.access_status = "institutional_access_available"
        merged_pids = dict(existing.provider_ids or {})
        merged_pids.update(merged.provider_ids or {})
        existing.provider_ids = merged_pids
        if merged.citation_count is not None and (existing.citation_count is None or merged.citation_count > existing.citation_count):
            existing.citation_count = merged.citation_count
        if not existing.authors and merged.authors:
            for pos, auth in enumerate(merged.authors):
                db.add(PaperAuthor(
                    paper_id=existing.id,
                    full_name=auth.full_name,
                    family_name=auth.family_name,
                    given_name=auth.given_name,
                    is_corporate=auth.is_corporate,
                    orcid=auth.orcid,
                    position=pos,
                ))
        db.flush()
        return existing

    paper = Paper(
        doi=merged.doi,
        normalized_title=merged.normalized_title,
        title=merged.title,
        abstract=merged.abstract,
        publication_year=merged.publication_year,
        publication_date=merged.publication_date,
        journal=merged.journal,
        publisher=merged.publisher,
        volume=merged.volume,
        issue=merged.issue,
        pages=merged.pages,
        publication_type=merged.publication_type or "journal-article",
        language=merged.language,
        citation_count=merged.citation_count,
        is_open_access=merged.is_open_access,
        access_status=access_status,
        oa_license=merged.oa_license,
        source_url=merged.source_url,
        pdf_url=merged.pdf_url,
        provider_ids=merged.provider_ids or {},
        metadata_warnings=warnings,
    )
    db.add(paper)
    db.flush()

    for pos, auth in enumerate(merged.authors):
        db.add(PaperAuthor(
            paper_id=paper.id,
            full_name=auth.full_name,
            family_name=auth.family_name,
            given_name=auth.given_name,
            is_corporate=auth.is_corporate,
            orcid=auth.orcid,
            position=pos,
        ))
    db.flush()
    return paper


def _paper_to_bib_record(paper: Paper, year_suffix: str = "") -> BibliographicRecord:
    return BibliographicRecord(
        title=paper.title,
        authors=[
            AuthorInfo(
                full_name=a.full_name,
                family_name=a.family_name,
                given_name=a.given_name,
                is_corporate=a.is_corporate,
            )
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
        publication_type=paper.publication_type or "journal-article",
        year_suffix=year_suffix,
    )


async def run_research_pipeline(query_id: str, selected_statements: list[str] | None = None) -> None:
    """Execute the full academic discovery, PDF extraction, evidence verification,
    PDF annotation, and citation generation pipeline.
    """
    settings = get_settings()
    db: Session = SessionLocal()

    try:
        query = db.query(ResearchQuery).filter(ResearchQuery.id == query_id).first()
        if not query or not query.configuration:
            logger.error("ResearchQuery %s not found or missing configuration", query_id)
            return

        # Resolve per-user encrypted Gemini API key if present
        user_gemini_key: str | None = None
        owner = db.query(User).filter(User.id == query.user_id).first()
        if owner and owner.encrypted_gemini_key:
            user_gemini_key = decrypt_secret(owner.encrypted_gemini_key)
        llm = LLMClient(gemini_api_key=user_gemini_key)

        config = query.configuration
        query.status = "running"
        query.verification_method = f"llm_verified:{llm.active_provider}" if llm.is_available() else "deterministic_heuristic"
        _append_log(db, query, 5, "Understanding research intention", f"Intention: {query.intention}")

        # 1. Split & analyze claims
        claim_texts = split_claims(query.raw_input, selected_statements=selected_statements)
        if not claim_texts:
            query.status = "failed"
            query.error_message = "No valid claims or research questions found in input."
            db.commit()
            return

        analyzed_claims = []
        db_claims: list[Claim] = []
        for idx, ctext in enumerate(claim_texts):
            analyzed = await analyze_claim(ctext, query.intention, llm=llm)
            analyzed_claims.append(analyzed)
            claim_obj = Claim(
                query_id=query.id,
                text=analyzed.original_claim,
                order_index=idx,
                concepts=analyzed.concepts,
                entities=analyzed.entities,
                search_queries=analyzed.search_queries,
                ambiguities=analyzed.ambiguities,
            )
            db.add(claim_obj)
            db.flush()
            db_claims.append(claim_obj)
        db.commit()

        all_search_queries: list[str] = []
        for ac in analyzed_claims:
            for sq in ac.search_queries:
                if sq.lower() not in {x.lower() for x in all_search_queries}:
                    all_search_queries.append(sq)
        # Bound query fan-out for polite API usage
        active_search_queries = all_search_queries[:4]

        _append_log(
            db,
            query,
            15,
            "Generated scholarly search queries",
            f"Prepared {len(active_search_queries)} search queries across {len(db_claims)} claim(s) ({analyzed_claims[0].method}).",
        )

        # 2. Query academic databases
        selected_ids = config.selected_databases if config.database_mode == "specific" else None
        providers = get_operational_providers(selected_ids)
        if not providers:
            query.status = "failed"
            query.error_message = "No operational academic databases selected or configured."
            db.commit()
            return

        date_from, date_to = _resolve_dates(config)
        oa_only = config.access_filter == "open_only"
        per_provider_limit = max(4, min(config.max_papers_per_provider or 12, 25))

        raw_papers: list[NormalizedPaper] = []
        provider_statuses: dict[str, dict] = {}

        async with httpx.AsyncClient(timeout=settings.http_timeout_seconds, follow_redirects=True) as client:
            for p_idx, provider in enumerate(providers):
                p_papers: list[NormalizedPaper] = []
                p_errors: list[str] = []
                p_rate_limited = False
                p_total_found = 0

                # Use up to 2 diverse queries per provider to balance recall & API politeness
                q_slice = active_search_queries[:2] if provider.provider_id != "semantic_scholar" else active_search_queries[:1]
                tasks = [
                    provider.search(
                        sq,
                        limit=per_provider_limit,
                        date_from=date_from,
                        date_to=date_to,
                        open_access_only=oa_only,
                        client=client,
                    )
                    for sq in q_slice
                ]
                results = await asyncio.gather(*tasks, return_exceptions=True)
                for res in results:
                    if isinstance(res, Exception):
                        p_errors.append(str(res))
                        continue
                    if res.ok:
                        p_papers.extend(res.papers)
                        p_total_found = max(p_total_found, res.total_found)
                    else:
                        if res.error:
                            p_errors.append(res.error)
                        if res.rate_limited:
                            p_rate_limited = True

                raw_papers.extend(p_papers)
                provider_statuses[provider.provider_id] = {
                    "name": provider.name,
                    "ok": len(p_papers) > 0 or not p_errors,
                    "returned": len(p_papers),
                    "total_found": p_total_found,
                    "rate_limited": p_rate_limited,
                    "error": "; ".join(p_errors) if p_errors else None,
                }
                pct = 20 + int(((p_idx + 1) / len(providers)) * 25)
                status_note = f"Returned {len(p_papers)} records" if not p_errors else f"{len(p_papers)} records ({p_errors[0]})"
                _append_log(db, query, pct, f"Searched {provider.name}", status_note)

            query.provider_statuses = provider_statuses
            query.total_raw_results = len(raw_papers)

            # 3. Deduplicate & rank candidate papers
            merged_list = deduplicate_papers(raw_papers)

            # Strict post-filter for date range & open access in case a provider ignores a query param
            filtered: list[MergedPaper] = []
            for mp in merged_list:
                if date_from and mp.publication_year:
                    if mp.publication_year < int(date_from[:4]):
                        continue
                if date_to and mp.publication_year:
                    if mp.publication_year > int(date_to[:4]):
                        continue
                if oa_only and not (mp.is_open_access or mp.pdf_url):
                    continue
                filtered.append(mp)

            primary_claim_text = " ".join(c.text for c in db_claims)

            def _score_merged(mp: MergedPaper) -> float:
                combined = f"{mp.title} {mp.abstract or ''}"
                lex = score_text_relevance(primary_claim_text, combined)
                multi_db_bonus = min(0.15, (len(mp.source_providers) - 1) * 0.08)
                oa_bonus = 0.08 if mp.pdf_url else 0.0
                return min(1.0, lex * 0.78 + multi_db_bonus + oa_bonus + min(0.08, mp.raw_score * 0.03))

            filtered.sort(key=_score_merged, reverse=True)
            # Pre-screen candidate pool with Gemini 3.5 Flash-Lite to drop superficially similar / off-topic papers
            screen_pool = filtered[:32]
            if llm.is_available() and screen_pool:
                kept_indices = await screen_papers_with_gemini(
                    primary_claim_text,
                    [{"title": mp.title, "abstract": mp.abstract or ""} for mp in screen_pool],
                    llm,
                )
                screened = [mp for i, mp in enumerate(screen_pool) if i in kept_indices]
                if screened:
                    selected_merged = screened[:20]
                    _append_log(
                        db,
                        query,
                        50,
                        "Filtered candidates for exact claim fit",
                        f"Kept {len(selected_merged)} tightly relevant papers out of {len(screen_pool)} unique hits.",
                    )
                else:
                    selected_merged = screen_pool[:16]
                    _append_log(
                        db,
                        query,
                        50,
                        "Merged and deduplicated publications",
                        f"{len(raw_papers)} raw hits merged into {len(selected_merged)} candidates for full-text scan.",
                    )
            else:
                selected_merged = screen_pool[:20]
                _append_log(
                    db,
                    query,
                    50,
                    "Merged and deduplicated publications",
                    f"{len(raw_papers)} raw hits merged into {len(selected_merged)} candidates for full-text scan.",
                )

            query.total_deduplicated = len(selected_merged)

            # Persist papers
            persisted: list[tuple[Paper, MergedPaper, float]] = []
            for mp in selected_merged:
                p_obj = _upsert_paper(db, mp, config.institutional_access)
                persisted.append((p_obj, mp, _score_merged(mp)))
            db.commit()

            # 4. Legal PDF download, FULL-TEXT line-by-line scanning, support/partial verification & annotation
            max_pdfs = max(0, min(config.max_pdfs_to_analyze or 10, 12))
            want_pdf_annotation = (
                not config.output_preferences
                or "highlighted_pdfs" in config.output_preferences
                or "original_papers" in config.output_preferences
            )
            pdfs_analyzed = 0
            classification_counts: dict[str, int] = {
                "DIRECT_SUPPORT": 0,
                "PARTIAL_SUPPORT": 0,
            }
            kept_papers: list[tuple[Paper, MergedPaper, float]] = []

            total_p = max(len(persisted), 1)
            for idx, (paper, mp, rel_score) in enumerate(persisted):
                paragraphs: list[ExtractedParagraph] = []
                pdf_doc = db.query(PDFDocument).filter(PDFDocument.paper_id == paper.id).first()

                # Attempt legal OA PDF fetch for candidates with a PDF URL (MDPI, Europe PMC, OpenAlex, etc.)
                if paper.pdf_url and paper.is_open_access and pdfs_analyzed < max_pdfs:
                    local_path, sha, size_bytes, dl_err = await download_open_access_pdf(
                        paper.pdf_url, paper.id, client=client
                    )
                    if not pdf_doc:
                        pdf_doc = PDFDocument(paper_id=paper.id, original_url=paper.pdf_url)
                        db.add(pdf_doc)
                    if local_path:
                        try:
                            extracted = await try_grobid_extract(local_path)
                            if not extracted:
                                extracted = extract_pdf_structure(local_path)
                            paragraphs = extracted.paragraphs
                            pdf_doc.local_path = str(local_path)
                            pdf_doc.sha256 = sha
                            pdf_doc.file_size_bytes = size_bytes
                            pdf_doc.page_count = extracted.page_count
                            pdf_doc.is_scanned = extracted.is_scanned
                            pdf_doc.ocr_applied = extracted.ocr_applied
                            pdf_doc.extraction_engine = extracted.extraction_engine
                            pdf_doc.sections_meta = extracted.sections_meta
                            pdf_doc.download_status = "downloaded"
                            pdf_doc.error_message = extracted.warning
                            if paragraphs:
                                pdfs_analyzed += 1
                        except Exception as exc:
                            pdf_doc.download_status = "failed"
                            pdf_doc.error_message = f"PDF parsing failed: {exc}"
                    else:
                        pdf_doc.download_status = "unavailable"
                        pdf_doc.error_message = dl_err
                    db.flush()
                elif not pdf_doc and not paper.pdf_url:
                    pdf_doc = PDFDocument(
                        paper_id=paper.id,
                        original_url=None,
                        download_status="unavailable",
                        error_message="No legal open-access PDF URL exposed by source databases.",
                    )
                    db.add(pdf_doc)
                    db.flush()

                # Full line-by-line scan for DIRECT_SUPPORT or PARTIAL_SUPPORT only
                annotation_targets: list[AnnotationTarget] = []
                best_classification: str | None = None
                best_status = "unverified"
                matched_any_passage = False

                for claim_obj in db_claims:
                    found_matches = await scan_full_paper_for_support(
                        claim_obj.text,
                        paragraphs,
                        abstract=paper.abstract,
                        llm=llm,
                        max_matches=4 if paragraphs else 2,
                    )
                    for fm in found_matches:
                        cand = fm.passage
                        ver = fm.verification
                        if ver.classification not in ("DIRECT_SUPPORT", "PARTIAL_SUPPORT"):
                            continue

                        matched_any_passage = True
                        coords: list[dict] = []
                        coords_verified = False
                        page_num = cand.page_number
                        if (
                            cand.source_type == "pdf_full_text"
                            and pdf_doc
                            and pdf_doc.local_path
                        ):
                            located = locate_passage_in_pdf(
                                Path(pdf_doc.local_path),
                                cand.exact_text,
                                preferred_page=cand.page_number,
                            )
                            if located and located.rects:
                                coords = located.rects
                                coords_verified = True
                                page_num = located.page_number

                        passage_obj = EvidencePassage(
                            paper_id=paper.id,
                            query_id=query.id,
                            source_type=cand.source_type,
                            exact_text=cand.exact_text,
                            surrounding_context=cand.surrounding_context,
                            section_heading=cand.section_heading,
                            page_number=page_num,
                            coordinates=coords,
                            coordinates_verified=coords_verified,
                            extraction_method=cand.extraction_method,
                        )
                        db.add(passage_obj)
                        db.flush()

                        ver_obj = EvidenceVerification(
                            claim_id=claim_obj.id,
                            passage_id=passage_obj.id,
                            paper_id=paper.id,
                            classification=ver.classification,
                            relationship_type=ver.relationship_type,
                            study_type=ver.study_type,
                            confidence=ver.confidence,
                            explanation=ver.explanation,
                            limitations=ver.limitations,
                            verification_status=ver.verification_status,
                            verification_method=ver.verification_method,
                            model_name=ver.model_name,
                        )
                        db.add(ver_obj)
                        db.flush()

                        if best_classification is None or _STRENGTH_RANK.get(ver.classification, 0) > _STRENGTH_RANK.get(best_classification, 0):
                            best_classification = ver.classification
                        if ver.verification_status == "verified_full_text":
                            best_status = "full_text_verified"
                        elif cand.source_type == "pdf_full_text" and best_status != "full_text_verified":
                            best_status = "full_text_extracted"
                        elif best_status == "unverified" and ver.verification_status == "abstract_only":
                            best_status = "abstract_only"

                        if cand.source_type == "pdf_full_text":
                            annotation_targets.append(
                                AnnotationTarget(
                                    passage_id=passage_obj.id,
                                    exact_text=cand.exact_text,
                                    page_number=page_num,
                                    classification=ver.classification,
                                    claim_id=claim_obj.id,
                                    explanation=ver.explanation,
                                )
                            )

                # STRICT FIT RULE: Drop papers that yielded NO DIRECT_SUPPORT or PARTIAL_SUPPORT evidence
                if not matched_any_passage or best_classification not in ("DIRECT_SUPPORT", "PARTIAL_SUPPORT"):
                    db.commit()
                    continue

                # Generate annotated PDF if we have full-text highlights
                if want_pdf_annotation and pdf_doc and pdf_doc.local_path and annotation_targets:
                    try:
                        annot_path, annot_records = generate_annotated_pdf(
                            Path(pdf_doc.local_path), paper.id, annotation_targets
                        )
                        if annot_path:
                            pdf_doc.annotated_path = str(annot_path)
                        db.query(PDFAnnotation).filter(PDFAnnotation.pdf_document_id == pdf_doc.id).delete()
                        for rec in annot_records:
                            db.add(PDFAnnotation(
                                pdf_document_id=pdf_doc.id,
                                passage_id=rec["passage_id"],
                                claim_id=rec["claim_id"],
                                classification=rec["classification"],
                                page_number=rec["page_number"],
                                rects=rec["rects"],
                                highlight_color=rec["highlight_color"],
                                note_text=rec["note_text"],
                                applied_to_pdf=rec["applied_to_pdf"],
                            ))
                    except Exception as exc:
                        logger.warning("Annotation failed for paper %s: %s", paper.id, exc)

                classification_counts[best_classification] = classification_counts.get(best_classification, 0) + 1
                kept_papers.append((paper, mp, rel_score))

                existing_match = (
                    db.query(QueryPaperMatch)
                    .filter(QueryPaperMatch.query_id == query.id, QueryPaperMatch.paper_id == paper.id)
                    .first()
                )
                if not existing_match:
                    db.add(QueryPaperMatch(
                        query_id=query.id,
                        paper_id=paper.id,
                        relevance_score=round(rel_score, 4),
                        evidence_strength=best_classification,
                        verification_status=best_status,
                        source_providers=mp.source_providers,
                        matched_queries=mp.matched_queries,
                        rank=len(kept_papers),
                    ))

                if idx % 2 == 0 or idx == len(persisted) - 1:
                    pct = 55 + int(((idx + 1) / total_p) * 35)
                    _append_log(
                        db,
                        query,
                        pct,
                        "Scanning full papers line by line",
                        f"Checked {idx + 1}/{len(persisted)} candidates — kept {len(kept_papers)} supporting papers ({pdfs_analyzed} OA PDFs scanned).",
                    )
                else:
                    db.commit()

            # 5. Generate formatted citations with author-year disambiguation
            bib_pairs = [(p.id, _paper_to_bib_record(p)) for p, _, _ in kept_papers]
            suffixes = assign_year_suffixes(bib_pairs)
            styles = config.citation_styles or ["apa7", "ieee", "mla", "chicago", "harvard"]
            for rank_idx, (paper, _, _) in enumerate(kept_papers, start=1):
                rec = _paper_to_bib_record(paper, year_suffix=suffixes.get(paper.id, ""))
                for style in styles:
                    fc = format_citation(rec, style=style, ref_index=rank_idx)
                    existing_cit = (
                        db.query(Citation)
                        .filter(Citation.paper_id == paper.id, Citation.style == style)
                        .first()
                    )
                    if existing_cit:
                        existing_cit.parenthetical = fc.parenthetical
                        existing_cit.narrative = fc.narrative
                        existing_cit.reference_entry = fc.reference_entry
                        existing_cit.doi_url = fc.doi_url
                        existing_cit.warnings = fc.warnings
                    else:
                        db.add(Citation(
                            paper_id=paper.id,
                            style=style,
                            parenthetical=fc.parenthetical,
                            narrative=fc.narrative,
                            reference_entry=fc.reference_entry,
                            doi_url=fc.doi_url,
                            warnings=fc.warnings,
                        ))

            query.total_deduplicated = len(kept_papers)
            query.total_verified_pdfs = pdfs_analyzed
            method_note = (
                f"Scanned full available text line by line using {llm.active_provider} ({llm.active_model}). Only direct and partial supporting sources are returned."
                if llm.is_available()
                else "No Gemini API key configured; scanned full available text line by line using strict lexical matching. Add your Gemini key for Gemini 3.5 Flash-Lite semantic verification."
            )
            query.analysis_summary = {
                "classification_counts": classification_counts,
                "pdfs_analyzed": pdfs_analyzed,
                "abstract_only_count": max(0, len(kept_papers) - pdfs_analyzed),
                "filtered_out_count": max(0, len(persisted) - len(kept_papers)),
                "summary_note": method_note,
                "supporting_found": classification_counts.get("DIRECT_SUPPORT", 0) + classification_counts.get("PARTIAL_SUPPORT", 0),
            }
            query.status = "completed"
            query.completed_at = datetime.now(timezone.utc)
            _append_log(
                db,
                query,
                100,
                "Completed",
                f"Kept {len(kept_papers)} supporting / partial-supporting sources ({len(persisted) - len(kept_papers)} non-fitting papers filtered out).",
            )

    except Exception as exc:
        logger.exception("Research pipeline failed for query %s", query_id)
        try:
            query = db.query(ResearchQuery).filter(ResearchQuery.id == query_id).first()
            if query:
                query.status = "failed"
                query.error_message = str(exc)
                _append_log(db, query, query.progress_percent, "Failed", str(exc))
        except Exception:
            pass
    finally:
        db.close()
