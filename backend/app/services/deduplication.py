from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from app.services.providers.base import NormalizedAuthor, NormalizedPaper, normalize_doi, normalize_title

_ACCESS_PRIORITY = {
    "open_access_full_text": 4,
    "institutional_access_available": 3,
    "metadata_or_abstract_only": 2,
    "paid_unavailable": 1,
}


@dataclass
class MergedPaper:
    title: str
    normalized_title: str
    doi: str | None = None
    abstract: str | None = None
    publication_year: int | None = None
    publication_date: str | None = None
    journal: str | None = None
    publisher: str | None = None
    volume: str | None = None
    issue: str | None = None
    pages: str | None = None
    publication_type: str = "journal-article"
    language: str | None = None
    citation_count: int | None = None
    is_open_access: bool = False
    access_status: str = "metadata_or_abstract_only"
    oa_license: str | None = None
    source_url: str | None = None
    pdf_url: str | None = None
    authors: list[NormalizedAuthor] = field(default_factory=list)
    provider_ids: dict[str, Any] = field(default_factory=dict)
    source_providers: list[str] = field(default_factory=list)
    matched_queries: list[str] = field(default_factory=list)
    raw_score: float = 0.0


def _author_last_names(authors: list[NormalizedAuthor]) -> set[str]:
    names: set[str] = set()
    for a in authors:
        val = (a.family_name or a.full_name.split()[-1] if a.full_name else "").lower().strip()
        if val:
            names.add(val)
    return names


def _titles_match(norm_a: str, norm_b: str) -> bool:
    if not norm_a or not norm_b:
        return False
    if norm_a == norm_b:
        return True
    # High token Jaccard overlap for minor subtitle/punctuation differences
    ta = set(norm_a.split())
    tb = set(norm_b.split())
    if len(ta) < 4 or len(tb) < 4:
        return False
    overlap = len(ta & tb) / max(len(ta | tb), 1)
    return overlap >= 0.90


def _merge_into(target: MergedPaper, incoming: NormalizedPaper) -> None:
    if incoming.provider not in target.source_providers:
        target.source_providers.append(incoming.provider)
    for q in incoming.matched_queries:
        if q and q not in target.matched_queries:
            target.matched_queries.append(q)

    # Merge provider IDs
    for k, v in (incoming.provider_ids or {}).items():
        if v and k not in target.provider_ids:
            target.provider_ids[k] = v

    if not target.doi and incoming.doi:
        target.doi = normalize_doi(incoming.doi)

    # Prefer longer, richer abstract
    if incoming.abstract and (not target.abstract or len(incoming.abstract) > len(target.abstract)):
        target.abstract = incoming.abstract

    # Prefer more complete author list (or same length with ORCIDs)
    if incoming.authors:
        if not target.authors or len(incoming.authors) > len(target.authors):
            target.authors = incoming.authors

    # Fill missing bibliographic fields
    for field_name in (
        "publication_year",
        "publication_date",
        "journal",
        "publisher",
        "volume",
        "issue",
        "pages",
        "language",
        "oa_license",
        "source_url",
    ):
        if getattr(target, field_name) is None and getattr(incoming, field_name) is not None:
            setattr(target, field_name, getattr(incoming, field_name))

    # Prefer specific publication date over year-only
    if incoming.publication_date and (not target.publication_date or len(incoming.publication_date) > len(target.publication_date)):
        target.publication_date = incoming.publication_date

    # Prefer higher citation count
    if incoming.citation_count is not None:
        if target.citation_count is None or incoming.citation_count > target.citation_count:
            target.citation_count = incoming.citation_count

    # Prefer legal OA full-text URL
    if incoming.is_open_access:
        target.is_open_access = True
    if incoming.pdf_url and not target.pdf_url:
        target.pdf_url = incoming.pdf_url
    elif incoming.pdf_url and "europepmc.org" in incoming.pdf_url and "europepmc.org" not in (target.pdf_url or ""):
        # Europe PMC direct PDF renders reliably
        target.pdf_url = incoming.pdf_url

    if _ACCESS_PRIORITY.get(incoming.access_status, 0) > _ACCESS_PRIORITY.get(target.access_status, 0):
        target.access_status = incoming.access_status

    if target.pdf_url and target.is_open_access:
        target.access_status = "open_access_full_text"

    # Prefer non-default publication type
    if target.publication_type == "journal-article" and incoming.publication_type and incoming.publication_type != "journal-article":
        target.publication_type = incoming.publication_type

    target.raw_score = max(target.raw_score, incoming.raw_score)


def deduplicate_papers(papers: list[NormalizedPaper]) -> list[MergedPaper]:
    merged: list[MergedPaper] = []
    by_doi: dict[str, MergedPaper] = {}
    by_title: dict[str, list[MergedPaper]] = {}

    for paper in papers:
        doi = normalize_doi(paper.doi)
        norm_title = normalize_title(paper.title)
        if not norm_title:
            continue

        match: MergedPaper | None = None
        if doi and doi in by_doi:
            match = by_doi[doi]
        else:
            # Check exact normalized title or near-identical title with compatible author/year
            candidates = by_title.get(norm_title, [])
            if not candidates:
                for existing in merged:
                    if _titles_match(existing.normalized_title, norm_title):
                        candidates.append(existing)
            incoming_authors = _author_last_names(paper.authors)
            for cand in candidates:
                cand_authors = _author_last_names(cand.authors)
                year_ok = (
                    cand.publication_year is None
                    or paper.publication_year is None
                    or abs(cand.publication_year - paper.publication_year) <= 1
                )
                author_ok = (
                    not incoming_authors
                    or not cand_authors
                    or bool(incoming_authors & cand_authors)
                )
                if year_ok and author_ok:
                    match = cand
                    break

        if match is not None:
            _merge_into(match, paper)
            if doi and doi not in by_doi:
                by_doi[doi] = match
        else:
            created = MergedPaper(
                title=paper.title.strip(),
                normalized_title=norm_title,
                doi=doi,
                abstract=paper.abstract,
                publication_year=paper.publication_year,
                publication_date=paper.publication_date,
                journal=paper.journal,
                publisher=paper.publisher,
                volume=paper.volume,
                issue=paper.issue,
                pages=paper.pages,
                publication_type=paper.publication_type or "journal-article",
                language=paper.language,
                citation_count=paper.citation_count,
                is_open_access=paper.is_open_access,
                access_status=paper.access_status,
                oa_license=paper.oa_license,
                source_url=paper.source_url,
                pdf_url=paper.pdf_url,
                authors=list(paper.authors),
                provider_ids=dict(paper.provider_ids or {}),
                source_providers=[paper.provider],
                matched_queries=list(paper.matched_queries or []),
                raw_score=paper.raw_score,
            )
            merged.append(created)
            if doi:
                by_doi[doi] = created
            by_title.setdefault(norm_title, []).append(created)

    return merged
