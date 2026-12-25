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
from app.services.providers.openalex import _reconstruct_abstract


# Official OpenAlex host organization ID for MDPI AG (all journals are open access with 10.3390 DOIs)
_MDPI_OPENALEX_ORG = "https://openalex.org/P4310310987"


class MDPIAdapter(AcademicProviderAdapter):
    provider_id = "mdpi"
    name = "MDPI (Open Access)"
    base_url = "https://api.openalex.org"
    description = "Gold open-access MDPI peer-reviewed journals (Buildings, Energies, Sustainability, Sensors, Applied Sciences, etc.) with legal PDFs."
    requires_api_key = False
    supports_full_text_discovery = True
    rate_limit_rpm = 300
    notes = "Queried legally via OpenAlex publisher index (P4310310987) with open-access PDF locations."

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
        filters: list[str] = [
            f"primary_location.source.host_organization:{_MDPI_OPENALEX_ORG}",
            "is_oa:true",
        ]
        if date_from:
            iso_from = date_from if len(date_from) == 10 else f"{date_from}-01-01"
            filters.append(f"from_publication_date:{iso_from}")
        if date_to:
            iso_to = date_to if len(date_to) == 10 else f"{date_to}-12-31"
            filters.append(f"to_publication_date:{iso_to}")

        params: dict[str, Any] = {
            "search": query,
            "per-page": max(1, min(limit, 30)),
            "filter": ",".join(filters),
            "sort": "relevance_score:desc",
        }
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
            best_oa = item.get("best_oa_location") or {}
            primary_loc = item.get("primary_location") or {}
            source = (primary_loc.get("source") or {}) if isinstance(primary_loc, dict) else {}

            pdf_url = (best_oa.get("pdf_url") if isinstance(best_oa, dict) else None) or (
                primary_loc.get("pdf_url") if isinstance(primary_loc, dict) else None
            )
            if not pdf_url:
                for loc in item.get("locations") or []:
                    if isinstance(loc, dict) and loc.get("is_oa") and loc.get("pdf_url"):
                        pdf_url = loc["pdf_url"]
                        break

            source_url = (
                (primary_loc.get("landing_page_url") if isinstance(primary_loc, dict) else None)
                or (f"https://doi.org/{doi}" if doi else item.get("id"))
            )
            # MDPI direct PDF convention when DOI is 10.3390 and pdf_url wasn't populated
            if not pdf_url and source_url and "mdpi.com/" in source_url and not source_url.endswith("/pdf"):
                pdf_url = source_url.rstrip("/") + "/pdf"

            biblio = item.get("biblio") or {}
            fp, lp = biblio.get("first_page"), biblio.get("last_page")
            pages = f"{fp}-{lp}" if fp and lp else (fp or None)

            authors: list[NormalizedAuthor] = []
            for auth in item.get("authorships") or []:
                ao = auth.get("author") or {}
                name = (ao.get("display_name") or "").strip()
                if not name:
                    continue
                fam, giv = split_author_name(name)
                authors.append(NormalizedAuthor(full_name=name, family_name=fam, given_name=giv, orcid=ao.get("orcid")))

            papers.append(
                NormalizedPaper(
                    title=title,
                    provider=self.provider_id,
                    doi=doi,
                    abstract=_reconstruct_abstract(item.get("abstract_inverted_index")),
                    publication_year=item.get("publication_year"),
                    publication_date=item.get("publication_date"),
                    journal=(source.get("display_name") if isinstance(source, dict) else None),
                    publisher="MDPI",
                    volume=biblio.get("volume"),
                    issue=biblio.get("issue"),
                    pages=pages,
                    publication_type="journal-article",
                    language=item.get("language"),
                    citation_count=item.get("cited_by_count"),
                    is_open_access=True,
                    access_status="open_access_full_text" if pdf_url else "metadata_or_abstract_only",
                    oa_license=(best_oa.get("license") if isinstance(best_oa, dict) else None) or "cc-by",
                    source_url=source_url,
                    pdf_url=pdf_url,
                    authors=authors,
                    provider_ids={"openalex": item.get("id"), "mdpi": doi or item.get("id")},
                    matched_queries=[query],
                    raw_score=float(item.get("relevance_score") or max(0.3, 1.0 - idx * 0.04)),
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
