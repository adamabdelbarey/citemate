from __future__ import annotations

from typing import Any

import httpx

from app.services.providers.base import (
    AcademicProviderAdapter,
    NormalizedAuthor,
    NormalizedPaper,
    ProviderSearchResult,
    normalize_doi,
    split_author_name,
)


def _reconstruct_abstract(inverted_index: dict[str, list[int]] | None) -> str | None:
    if not inverted_index or not isinstance(inverted_index, dict):
        return None
    position_map: dict[int, str] = {}
    for word, positions in inverted_index.items():
        if not isinstance(positions, list):
            continue
        for pos in positions:
            if isinstance(pos, int):
                position_map[pos] = word
    if not position_map:
        return None
    max_pos = max(position_map.keys())
    words = [position_map.get(i, "") for i in range(max_pos + 1)]
    text = " ".join(w for w in words if w).strip()
    return text or None


def _map_type(oa_type: str | None) -> str:
    mapping = {
        "article": "journal-article",
        "review": "journal-article",
        "book": "book",
        "book-chapter": "book-chapter",
        "proceedings-article": "proceedings-article",
        "report": "report",
        "dissertation": "dissertation",
        "preprint": "preprint",
    }
    return mapping.get((oa_type or "").lower(), oa_type or "journal-article")


class OpenAlexAdapter(AcademicProviderAdapter):
    provider_id = "openalex"
    name = "OpenAlex"
    base_url = "https://api.openalex.org"
    description = "Open scholarly catalog of 250M+ works, citations, abstracts, and open-access PDF locations."
    requires_api_key = False
    supports_full_text_discovery = True
    rate_limit_rpm = 600
    notes = "Public API works without a key. Optional OPENALEX_MAILTO enables the polite pool."

    def is_configured(self) -> bool:
        return True

    async def search(
        self,
        query: str,
        *,
        limit: int = 12,
        date_from: str | None = None,
        date_to: str | None = None,
        open_access_only: bool = False,
        client: httpx.AsyncClient | None = None,
    ) -> ProviderSearchResult:
        filters: list[str] = ["has_doi:true|is_oa:true"]
        # Use valid OpenAlex filter syntax
        filters = []
        if date_from:
            iso_from = date_from if len(date_from) == 10 else f"{date_from}-01-01"
            filters.append(f"from_publication_date:{iso_from}")
        if date_to:
            iso_to = date_to if len(date_to) == 10 else f"{date_to}-12-31"
            filters.append(f"to_publication_date:{iso_to}")
        if open_access_only:
            filters.append("is_oa:true")

        params: dict[str, Any] = {
            "search": query,
            "per-page": max(1, min(limit, 50)),
            "sort": "relevance_score:desc",
        }
        if filters:
            params["filter"] = ",".join(filters)
        if self.settings.openalex_mailto:
            params["mailto"] = self.settings.openalex_mailto

        data, status_code, error, rate_limited = await self._request_json(
            f"{self.base_url}/works",
            params=params,
            client=client,
        )
        if not data:
            return ProviderSearchResult(
                provider_id=self.provider_id,
                provider_name=self.name,
                ok=False,
                error=error,
                status_code=status_code,
                rate_limited=rate_limited,
            )

        results = data.get("results") or []
        papers: list[NormalizedPaper] = []
        for idx, item in enumerate(results):
            title = (item.get("display_name") or item.get("title") or "").strip()
            if not title:
                continue
            doi = normalize_doi(item.get("doi"))
            oa_info = item.get("open_access") or {}
            best_oa = item.get("best_oa_location") or {}
            primary_loc = item.get("primary_location") or {}
            source = (primary_loc.get("source") or {}) if isinstance(primary_loc, dict) else {}

            pdf_url = best_oa.get("pdf_url") if isinstance(best_oa, dict) else None
            if not pdf_url and isinstance(primary_loc, dict):
                pdf_url = primary_loc.get("pdf_url")
            if not pdf_url:
                for loc in item.get("locations") or []:
                    if isinstance(loc, dict) and loc.get("is_oa") and loc.get("pdf_url"):
                        pdf_url = loc["pdf_url"]
                        break

            is_oa = bool(oa_info.get("is_oa")) or bool(pdf_url)
            if pdf_url and is_oa:
                access_status = "open_access_full_text"
            elif is_oa:
                access_status = "metadata_or_abstract_only"
            elif oa_info.get("oa_status") == "closed":
                access_status = "paid_unavailable"
            else:
                access_status = "metadata_or_abstract_only"

            source_url = (
                (primary_loc.get("landing_page_url") if isinstance(primary_loc, dict) else None)
                or (best_oa.get("landing_page_url") if isinstance(best_oa, dict) else None)
                or (f"https://doi.org/{doi}" if doi else item.get("id"))
            )

            biblio = item.get("biblio") or {}
            first_page = biblio.get("first_page")
            last_page = biblio.get("last_page")
            pages = f"{first_page}-{last_page}" if first_page and last_page else (first_page or None)

            authors: list[NormalizedAuthor] = []
            for auth in item.get("authorships") or []:
                author_obj = auth.get("author") or {}
                name = (author_obj.get("display_name") or "").strip()
                if not name:
                    continue
                fam, giv = split_author_name(name)
                authors.append(
                    NormalizedAuthor(
                        full_name=name,
                        family_name=fam,
                        given_name=giv,
                        orcid=author_obj.get("orcid"),
                    )
                )

            abstract = _reconstruct_abstract(item.get("abstract_inverted_index"))
            publisher = (source.get("host_organization_name") or None) if isinstance(source, dict) else None
            journal = (source.get("display_name") or None) if isinstance(source, dict) else None
            license_val = (best_oa.get("license") or None) if isinstance(best_oa, dict) else None

            raw_score = item.get("relevance_score")
            if raw_score is None:
                raw_score = max(0.2, 1.0 - (idx * 0.04))

            papers.append(
                NormalizedPaper(
                    title=title,
                    provider=self.provider_id,
                    doi=doi,
                    abstract=abstract,
                    publication_year=item.get("publication_year"),
                    publication_date=item.get("publication_date"),
                    journal=journal,
                    publisher=publisher,
                    volume=biblio.get("volume"),
                    issue=biblio.get("issue"),
                    pages=pages,
                    publication_type=_map_type(item.get("type")),
                    language=item.get("language"),
                    citation_count=item.get("cited_by_count"),
                    is_open_access=is_oa,
                    access_status=access_status,
                    oa_license=license_val,
                    source_url=source_url,
                    pdf_url=pdf_url,
                    authors=authors,
                    provider_ids={"openalex": item.get("id")},
                    matched_queries=[query],
                    raw_score=float(raw_score),
                )
            )

        total = int((data.get("meta") or {}).get("count") or len(papers))
        return ProviderSearchResult(
            provider_id=self.provider_id,
            provider_name=self.name,
            ok=True,
            papers=papers,
            status_code=200,
            total_found=total,
        )
