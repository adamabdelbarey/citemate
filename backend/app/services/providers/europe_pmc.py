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
    strip_xml_tags,
)


class EuropePMCAdapter(AcademicProviderAdapter):
    provider_id = "europe_pmc"
    name = "Europe PMC / PubMed"
    base_url = "https://www.ebi.ac.uk/europepmc/webservices/rest"
    description = "Life sciences and biomedical index including PubMed, PubMed Central (PMC), and open-access PDFs."
    requires_api_key = False
    supports_full_text_discovery = True
    rate_limit_rpm = 300
    notes = "Free public REST API. Supplies legal open-access PMC PDF links where available."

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
        q_parts = [f"({query})"]
        if date_from or date_to:
            start = (date_from or "1900")[:4]
            end = (date_to or "2100")[:4]
            q_parts.append(f"PUB_YEAR:[{start} TO {end}]")
        if open_access_only:
            q_parts.append("OPEN_ACCESS:y")

        params: dict[str, Any] = {
            "query": " AND ".join(q_parts),
            "format": "json",
            "pageSize": max(1, min(limit, 50)),
            "resultType": "core",
        }

        data, status_code, error, rate_limited = await self._request_json(
            f"{self.base_url}/search",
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

        results = (data.get("resultList") or {}).get("result") or []
        papers: list[NormalizedPaper] = []

        for idx, item in enumerate(results):
            title = strip_xml_tags(item.get("title"))
            if not title:
                continue

            doi = normalize_doi(item.get("doi"))
            pmcid = item.get("pmcid")
            pmid = item.get("pmid")
            is_oa = str(item.get("isOpenAccess", "")).upper() == "Y"
            in_pmc = str(item.get("inPMC", "")).upper() == "Y"

            pdf_url = None
            if is_oa and pmcid:
                pdf_url = f"https://europepmc.org/backend/ptpmcrender.fcgi?accid={pmcid}&blobtype=pdf"
            else:
                ft_urls = ((item.get("fullTextUrlList") or {}).get("fullTextUrl")) or []
                for ft in ft_urls:
                    if (ft.get("documentStyle") or "").lower() == "pdf" and (ft.get("availabilityCode") or "").upper() in ("OA", "F"):
                        pdf_url = ft.get("url")
                        is_oa = True
                        break

            access_status = (
                "open_access_full_text"
                if pdf_url
                else ("metadata_or_abstract_only" if item.get("abstractText") else "paid_unavailable")
            )

            source_url = None
            if pmcid:
                source_url = f"https://europepmc.org/article/PMC/{pmcid}"
            elif pmid:
                source_url = f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/"
            elif doi:
                source_url = f"https://doi.org/{doi}"

            year = None
            raw_year = item.get("pubYear")
            if raw_year and str(raw_year).isdigit():
                year = int(raw_year)

            authors: list[NormalizedAuthor] = []
            author_list = ((item.get("authorList") or {}).get("author")) or []
            for auth in author_list:
                full = (auth.get("fullName") or "").strip()
                collective = (auth.get("collectiveName") or "").strip()
                if collective and not full:
                    authors.append(NormalizedAuthor(full_name=collective, family_name=collective, is_corporate=True))
                elif full:
                    fam = (auth.get("lastName") or "").strip() or None
                    giv = (auth.get("firstName") or "").strip() or None
                    if not fam:
                        fam, giv = split_author_name(full)
                    authors.append(NormalizedAuthor(full_name=full, family_name=fam, given_name=giv))

            journal_info = item.get("journalInfo") or {}
            journal_obj = journal_info.get("journal") or {}
            journal = journal_obj.get("title") or item.get("journalTitle")

            provider_ids: dict[str, Any] = {}
            if item.get("id"):
                provider_ids["europe_pmc"] = item.get("id")
            if pmid:
                provider_ids["pmid"] = pmid
            if pmcid:
                provider_ids["pmcid"] = pmcid
            if in_pmc:
                provider_ids["in_pmc"] = True

            papers.append(
                NormalizedPaper(
                    title=title,
                    provider=self.provider_id,
                    doi=doi,
                    abstract=strip_xml_tags(item.get("abstractText")),
                    publication_year=year,
                    publication_date=item.get("firstPublicationDate") or (f"{year}" if year else None),
                    journal=journal,
                    publisher=item.get("publisherName"),
                    volume=journal_info.get("volume"),
                    issue=journal_info.get("issue"),
                    pages=item.get("pageInfo"),
                    publication_type="journal-article",
                    language=item.get("language"),
                    citation_count=item.get("citedByCount"),
                    is_open_access=is_oa,
                    access_status=access_status,
                    oa_license=item.get("license"),
                    source_url=source_url,
                    pdf_url=pdf_url,
                    authors=authors,
                    provider_ids=provider_ids,
                    matched_queries=[query],
                    raw_score=max(0.25, 1.0 - idx * 0.04),
                )
            )

        total = int(data.get("hitCount") or len(papers))
        return ProviderSearchResult(
            provider_id=self.provider_id,
            provider_name=self.name,
            ok=True,
            papers=papers,
            status_code=200,
            total_found=total,
        )
