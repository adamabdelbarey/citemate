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


class SemanticScholarAdapter(AcademicProviderAdapter):
    provider_id = "semantic_scholar"
    name = "Semantic Scholar"
    base_url = "https://api.semanticscholar.org/graph/v1"
    description = "AI-indexed academic corpus spanning computer science, medicine, and multidisciplinary research."
    requires_api_key = False
    supports_full_text_discovery = True
    rate_limit_rpm = 60
    notes = "Works publicly with strict shared rate limits. Optional SEMANTIC_SCHOLAR_API_KEY raises limits."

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
        fields = "paperId,title,abstract,year,publicationDate,venue,journal,authors,externalIds,openAccessPdf,isOpenAccess,citationCount,url,publicationTypes"
        params: dict[str, Any] = {
            "query": query,
            "limit": max(1, min(limit, 30)),
            "fields": fields,
        }
        if date_from or date_to:
            start = (date_from or "1900")[:4]
            end = (date_to or "2026")[:4]
            params["year"] = f"{start}-{end}"
        if open_access_only:
            params["openAccessPdf"] = ""

        headers: dict[str, str] = {}
        if self.settings.semantic_scholar_api_key:
            headers["x-api-key"] = self.settings.semantic_scholar_api_key

        data, status_code, error, rate_limited = await self._request_json(
            f"{self.base_url}/paper/search",
            params=params,
            headers=headers,
            client=client,
            retries=1,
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

        items = data.get("data") or []
        papers: list[NormalizedPaper] = []

        for idx, item in enumerate(items):
            title = (item.get("title") or "").strip()
            if not title:
                continue

            ext_ids = item.get("externalIds") or {}
            doi = normalize_doi(ext_ids.get("DOI"))
            oa_pdf = item.get("openAccessPdf") or {}
            pdf_url = oa_pdf.get("url") if isinstance(oa_pdf, dict) else None
            is_oa = bool(item.get("isOpenAccess")) or bool(pdf_url)

            if open_access_only and not is_oa:
                continue

            access_status = (
                "open_access_full_text"
                if pdf_url
                else ("metadata_or_abstract_only" if item.get("abstract") else "paid_unavailable")
            )

            authors: list[NormalizedAuthor] = []
            for auth in item.get("authors") or []:
                name = (auth.get("name") or "").strip()
                if not name:
                    continue
                fam, giv = split_author_name(name)
                authors.append(NormalizedAuthor(full_name=name, family_name=fam, given_name=giv))

            journal_obj = item.get("journal") or {}
            journal = (journal_obj.get("name") if isinstance(journal_obj, dict) else None) or item.get("venue") or None
            pages = journal_obj.get("pages") if isinstance(journal_obj, dict) else None
            volume = journal_obj.get("volume") if isinstance(journal_obj, dict) else None

            pub_types = item.get("publicationTypes") or []
            pub_type = "journal-article"
            if any("Review" in t for t in pub_types):
                pub_type = "journal-article"
            elif any("Conference" in t for t in pub_types):
                pub_type = "proceedings-article"
            elif any("Book" in t for t in pub_types):
                pub_type = "book"

            provider_ids: dict[str, Any] = {}
            if item.get("paperId"):
                provider_ids["semantic_scholar"] = item["paperId"]
            if ext_ids.get("ArXiv"):
                provider_ids["arxiv"] = ext_ids["ArXiv"]
            if ext_ids.get("PubMed"):
                provider_ids["pmid"] = ext_ids["PubMed"]

            papers.append(
                NormalizedPaper(
                    title=title,
                    provider=self.provider_id,
                    doi=doi,
                    abstract=item.get("abstract"),
                    publication_year=item.get("year"),
                    publication_date=item.get("publicationDate"),
                    journal=journal,
                    volume=str(volume) if volume else None,
                    pages=pages,
                    publication_type=pub_type,
                    citation_count=item.get("citationCount"),
                    is_open_access=is_oa,
                    access_status=access_status,
                    source_url=item.get("url") or (f"https://doi.org/{doi}" if doi else None),
                    pdf_url=pdf_url,
                    authors=authors,
                    provider_ids=provider_ids,
                    matched_queries=[query],
                    raw_score=max(0.25, 1.0 - idx * 0.04),
                )
            )

        total = int(data.get("total") or len(papers))
        return ProviderSearchResult(
            provider_id=self.provider_id,
            provider_name=self.name,
            ok=True,
            papers=papers,
            status_code=200,
            total_found=total,
        )
