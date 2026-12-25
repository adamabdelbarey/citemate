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


class IEEEXploreAdapter(AcademicProviderAdapter):
    provider_id = "ieee"
    name = "IEEE Xplore"
    base_url = "https://ieeexploreapi.ieee.org/api/v1/search/articles"
    description = "Engineering, computer science, and electronics literature via the official IEEE Xplore API."
    requires_api_key = True
    supports_full_text_discovery = False
    rate_limit_rpm = 120
    notes = "Requires IEEE_XPLORE_API_KEY in environment configuration. Not enabled without credentials."

    def is_configured(self) -> bool:
        return bool(self.settings.ieee_xplore_api_key)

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
                error="IEEE Xplore API key (IEEE_XPLORE_API_KEY) is not configured.",
            )

        params: dict[str, Any] = {
            "apikey": self.settings.ieee_xplore_api_key,
            "querytext": query,
            "max_records": max(1, min(limit, 25)),
        }
        if date_from and len(date_from) >= 4:
            params["start_year"] = date_from[:4]
        if date_to and len(date_to) >= 4:
            params["end_year"] = date_to[:4]

        data, status_code, error, rate_limited = await self._request_json(
            self.base_url,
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

        articles = data.get("articles") or []
        papers: list[NormalizedPaper] = []
        for idx, item in enumerate(articles):
            title = (item.get("title") or "").strip()
            if not title:
                continue
            doi = normalize_doi(item.get("doi"))
            is_oa = str(item.get("access_type", "")).upper() == "OPEN_ACCESS"
            if open_access_only and not is_oa:
                continue
            pdf_url = item.get("pdf_url") if is_oa else None

            authors: list[NormalizedAuthor] = []
            for auth in ((item.get("authors") or {}).get("authors")) or []:
                name = (auth.get("full_name") or "").strip()
                if not name:
                    continue
                fam, giv = split_author_name(name)
                authors.append(NormalizedAuthor(full_name=name, family_name=fam, given_name=giv))

            year_val = item.get("publication_year")
            year = int(year_val) if year_val and str(year_val).isdigit() else None

            papers.append(
                NormalizedPaper(
                    title=title,
                    provider=self.provider_id,
                    doi=doi,
                    abstract=item.get("abstract"),
                    publication_year=year,
                    publication_date=item.get("publication_date"),
                    journal=item.get("publication_title"),
                    publisher=item.get("publisher") or "IEEE",
                    volume=item.get("volume"),
                    issue=item.get("issue"),
                    pages=f"{item.get('start_page')}-{item.get('end_page')}" if item.get("start_page") and item.get("end_page") else item.get("start_page"),
                    publication_type="proceedings-article" if "conference" in (item.get("content_type") or "").lower() else "journal-article",
                    citation_count=item.get("citing_paper_count"),
                    is_open_access=is_oa,
                    access_status="open_access_full_text" if pdf_url else "institutional_access_available",
                    source_url=item.get("html_url") or (f"https://doi.org/{doi}" if doi else None),
                    pdf_url=pdf_url,
                    authors=authors,
                    provider_ids={"ieee": item.get("article_number")},
                    matched_queries=[query],
                    raw_score=max(0.25, 1.0 - idx * 0.04),
                )
            )

        return ProviderSearchResult(
            provider_id=self.provider_id,
            provider_name=self.name,
            ok=True,
            papers=papers,
            status_code=200,
            total_found=int(data.get("total_records") or len(papers)),
        )
