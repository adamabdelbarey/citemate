from __future__ import annotations

import csv
import io
import json
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.models.evidence import Citation, EvidencePassage, EvidenceVerification
from app.models.paper import Paper
from app.models.project import ResearchProject
from app.models.query import Claim, QueryPaperMatch, ResearchQuery
from app.services.citation_service import AuthorInfo, BibliographicRecord, format_bibtex, format_citation, format_ris


def _paper_to_bib(paper: Paper) -> BibliographicRecord:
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
    )


def export_query_markdown(db: Session, query: ResearchQuery, style: str = "apa7") -> str:
    lines: list[str] = [
        f"# CiteMate Evidence Report: {query.title}",
        "",
        f"- **Generated:** {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}",
        f"- **Research intention:** {query.intention}",
        f"- **Verification method:** {query.verification_method}",
        f"- **Sources retrieved:** {query.total_raw_results} raw -> {query.total_deduplicated} unique ({query.total_verified_pdfs} open-access PDFs analyzed)",
        "",
        "## Original Research Input",
        "",
        f"> {query.raw_input}",
        "",
    ]

    if query.analysis_summary:
        lines.append("## Evidence Summary")
        lines.append("")
        counts = query.analysis_summary.get("classification_counts") or {}
        if counts:
            for k, v in counts.items():
                lines.append(f"- **{k.replace('_', ' ').title()}:** {v}")
        note = query.analysis_summary.get("summary_note")
        if note:
            lines.append("")
            lines.append(note)
        lines.append("")

    matches = (
        db.query(QueryPaperMatch)
        .filter(QueryPaperMatch.query_id == query.id)
        .order_by(QueryPaperMatch.rank.asc())
        .all()
    )

    lines.append("## Retrieved Sources & Evidence")
    lines.append("")
    references: list[str] = []

    for idx, m in enumerate(matches, start=1):
        paper = m.paper
        cit = db.query(Citation).filter(Citation.paper_id == paper.id, Citation.style == style).first()
        if cit:
            ref_entry = cit.reference_entry
            in_text = cit.parenthetical
        else:
            fc = format_citation(_paper_to_bib(paper), style=style, ref_index=idx)
            ref_entry = fc.reference_entry
            in_text = fc.parenthetical
        references.append(ref_entry)

        lines.append(f"### {idx}. {paper.title}")
        lines.append("")
        meta = []
        if paper.publication_year:
            meta.append(str(paper.publication_year))
        if paper.journal:
            meta.append(paper.journal)
        if paper.doi:
            meta.append(f"DOI: https://doi.org/{paper.doi}")
        meta.append(f"Access: {paper.access_status}")
        meta.append(f"Evidence: {m.evidence_strength} ({m.verification_status})")
        lines.append(" | ".join(meta))
        lines.append("")
        lines.append(f"**In-text citation ({style.upper()}):** {in_text}")
        if paper.source_url:
            lines.append(f"**Source link:** {paper.source_url}")
        lines.append("")

        verifications = (
            db.query(EvidenceVerification)
            .join(EvidencePassage, EvidenceVerification.passage_id == EvidencePassage.id)
            .join(Claim, EvidenceVerification.claim_id == Claim.id)
            .filter(Claim.query_id == query.id, EvidenceVerification.paper_id == paper.id)
            .all()
        )
        for v in verifications:
            p = v.passage
            loc = f"Page {p.page_number}" if p.page_number else p.source_type
            lines.append(f"> \"{p.exact_text}\"  ")
            lines.append(f"> — *{loc} · {v.classification} · {v.verification_status}*")
            lines.append("")
            lines.append(f"**Analysis:** {v.explanation}")
            if v.limitations:
                lines.append(f"**Limitations:** {v.limitations}")
            lines.append("")

    lines.append(f"## References ({style.upper()})")
    lines.append("")
    for ref in sorted(references) if style == "apa7" else references:
        lines.append(f"- {ref}")
    lines.append("")
    return "\n".join(lines)


def export_query_bibtex(db: Session, query: ResearchQuery) -> str:
    matches = (
        db.query(QueryPaperMatch)
        .filter(QueryPaperMatch.query_id == query.id)
        .order_by(QueryPaperMatch.rank.asc())
        .all()
    )
    entries = []
    for idx, m in enumerate(matches, start=1):
        bib = _paper_to_bib(m.paper)
        year = bib.year or "nd"
        lead = (bib.authors[0].family_name or "ref").lower().replace(" ", "") if bib.authors else "ref"
        entries.append(format_bibtex(bib, cite_key=f"{lead}{year}_{idx}"))
    return "\n\n".join(entries)


def export_query_ris(db: Session, query: ResearchQuery) -> str:
    matches = (
        db.query(QueryPaperMatch)
        .filter(QueryPaperMatch.query_id == query.id)
        .order_by(QueryPaperMatch.rank.asc())
        .all()
    )
    return "\n\n".join(format_ris(_paper_to_bib(m.paper)) for m in matches)


def export_query_csv(db: Session, query: ResearchQuery, style: str = "apa7") -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "Rank", "Title", "Authors", "Year", "Journal", "DOI", "Access Status",
        "Evidence Classification", "Verification Status", "Relevance Score",
        "Providers", "In-Text Citation", "Reference", "Source URL",
    ])
    matches = (
        db.query(QueryPaperMatch)
        .filter(QueryPaperMatch.query_id == query.id)
        .order_by(QueryPaperMatch.rank.asc())
        .all()
    )
    for idx, m in enumerate(matches, start=1):
        paper = m.paper
        cit = db.query(Citation).filter(Citation.paper_id == paper.id, Citation.style == style).first()
        fc = cit if cit else format_citation(_paper_to_bib(paper), style=style, ref_index=idx)
        writer.writerow([
            m.rank,
            paper.title,
            "; ".join(a.full_name for a in paper.authors),
            paper.publication_year or "",
            paper.journal or "",
            paper.doi or "",
            paper.access_status,
            m.evidence_strength,
            m.verification_status,
            f"{m.relevance_score:.2f}",
            ", ".join(m.source_providers or []),
            fc.parenthetical,
            fc.reference_entry,
            paper.source_url or "",
        ])
    return buf.getvalue()


def export_project_json(db: Session, project: ResearchProject) -> str:
    payload = {
        "project": {
            "id": project.id,
            "title": project.title,
            "description": project.description,
            "created_at": project.created_at.isoformat() if project.created_at else None,
        },
        "queries": [
            {
                "id": q.id,
                "title": q.title,
                "intention": q.intention,
                "raw_input": q.raw_input,
                "status": q.status,
                "verification_method": q.verification_method,
                "analysis_summary": q.analysis_summary,
                "total_deduplicated": q.total_deduplicated,
            }
            for q in project.queries
        ],
        "saved_papers": [
            {
                "id": sp.paper.id,
                "title": sp.paper.title,
                "doi": sp.paper.doi,
                "year": sp.paper.publication_year,
                "journal": sp.paper.journal,
                "authors": [a.full_name for a in sp.paper.authors],
                "access_status": sp.paper.access_status,
                "source_url": sp.paper.source_url,
                "notes": sp.notes,
                "citations": {
                    c.style: {
                        "parenthetical": c.parenthetical,
                        "narrative": c.narrative,
                        "reference_entry": c.reference_entry,
                    }
                    for c in sp.paper.citations
                },
            }
            for sp in project.saved_papers
        ],
        "notes": [
            {
                "id": n.id,
                "title": n.title,
                "content": n.content,
                "created_at": n.created_at.isoformat() if n.created_at else None,
            }
            for n in project.notes
        ],
    }
    return json.dumps(payload, indent=2)
