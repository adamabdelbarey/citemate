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


class ElsevierAdapter(AcademicProviderAdapter):
    provider_id = "elsevier"
    name = "Elsevier / ScienceDirect"
    base_url = "https://api.elsevier.com/content/search/sciencedirect"
    description = "Peer-reviewed ScienceDirect journals and books via the official Elsevier API."
    requires_api_key = True
    supports_full_text_discovery = False
    rate_limit_rpm = 120
    notes = "Requires ELSEVIER_API_KEY (and optional ELSEVIER_INSTTOKEN for institutional access)."

    def is_configured(self) -> bool:
        return bool(self.settings.elsevier_api_key)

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
        if not self.is_configured():
            return ProviderSearchResult(
                provider_id=self.provider_id,
                provider_name=self.name,
                ok=False,
                error="Elsevier API key (ELSEVIER_API_KEY) is not configured.",
            )

        params: dict[str, Any] = {
            "query": query,
            "count": max(1, min(limit, 25)),
        }
        if date_from or date_to:
            start = (date_from or "1900")[:4]
            end = (date_to or "2026")[:4]
            params["date"] = f"{start}-{end}"

        headers = {"X-ELS-APIKey": self.settings.elsevier_api_key}
        if self.settings.elsevier_insttoken:
            headers["X-ELS-Insttoken"] = self.settings.elsevier_insttoken

        data, status_code, error, rate_limited = await self._request_json(
            self.base_url,
            params=params,
            headers=headers,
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

        search_results = data.get("search-results") or {}
        entries = search_results.get("entry") or []
        papers: list[NormalizedPaper] = []

        for idx, item in enumerate(entries):
            title = (item.get("dc:title") or "").strip()
            if not title:
                continue
            doi = normalize_doi(item.get("prism:doi"))
            is_oa = str(item.get("openaccess", "0")) == "1" or bool(item.get("openaccessArticle"))
            if open_access_only and not is_oa:
                continue

            cover_date = item.get("prism:coverDate")
            year = int(cover_date[:4]) if cover_date and cover_date[:4].isdigit() else None

            authors: list[NormalizedAuthor] = []
            creator = item.get("dc:creator")
            if creator:
                fam, giv = split_author_name(str(creator))
                authors.append(NormalizedAuthor(full_name=str(creator), family_name=fam, given_name=giv))

            source_url = item.get("prism:url") or (f"https://doi.org/{doi}" if doi else None)
            papers.append(
                NormalizedPaper(
                    title=title,
                    provider=self.provider_id,
                    doi=doi,
                    abstract=item.get("dc:description"),
                    publication_year=year,
                    publication_date=cover_date,
                    journal=item.get("prism:publicationName"),
                    publisher="Elsevier",
                    volume=item.get("prism:volume"),
                    pages=item.get("prism:pageRange"),
                    publication_type="journal-article",
                    is_open_access=is_oa,
                    access_status="open_access_full_text" if is_oa else "institutional_access_available",
                    source_url=source_url,
                    pdf_url=None,
                    authors=authors,
                    provider_ids={"elsevier_pii": item.get("pii")},
                    matched_queries=[query],
                    raw_score=max(0.25, 1.0 - idx * 0.04),
                )
            )

        total = int(search_results.get("opensearch:totalResults") or len(papers))
        return ProviderSearchResult(
            provider_id=self.provider_id,
            provider_name=self.name,
            ok=True,
            papers=papers,
            status_code=200,
            total_found=total,
        )
