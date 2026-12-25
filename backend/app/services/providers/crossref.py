from __future__ import annotations

from typing import Any

import httpx

from app.services.providers.base import (
    AcademicProviderAdapter,
    NormalizedAuthor,
    NormalizedPaper,
    ProviderSearchResult,
    normalize_doi,
    strip_xml_tags,
)


def _extract_date(item: dict[str, Any]) -> tuple[int | None, str | None]:
    for key in ("published-print", "published-online", "issued", "created"):
        part = item.get(key) or {}
        date_parts = part.get("date-parts") or []
        if date_parts and isinstance(date_parts[0], list) and date_parts[0]:
            nums = date_parts[0]
            year = int(nums[0]) if nums[0] else None
            if year and len(nums) >= 3:
                return year, f"{year:04d}-{int(nums[1]):02d}-{int(nums[2]):02d}"
            if year and len(nums) == 2:
                return year, f"{year:04d}-{int(nums[1]):02d}"
            return year, f"{year:04d}" if year else None
    return None, None


class CrossrefAdapter(AcademicProviderAdapter):
    provider_id = "crossref"
    name = "Crossref"
    base_url = "https://api.crossref.org"
    description = "Authoritative DOI registration agency with verified bibliographic metadata and publisher links."
    requires_api_key = False
    supports_full_text_discovery = True
    rate_limit_rpm = 300
    notes = "Public API works without a key. Optional CROSSREF_MAILTO enables the polite pool."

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
        filters: list[str] = []
        if date_from:
            filters.append(f"from-pub-date:{date_from}")
        if date_to:
            filters.append(f"until-pub-date:{date_to}")
        if open_access_only:
            # Crossref exposes license filters; we still verify PDF/OA status strictly
            filters.append("has-full-text:true")

        params: dict[str, Any] = {
            "query.bibliographic": query,
            "rows": max(1, min(limit, 40)),
        }
        if filters:
            params["filter"] = ",".join(filters)
        if self.settings.crossref_mailto:
            params["mailto"] = self.settings.crossref_mailto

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

        message = data.get("message") or {}
        items = message.get("items") or []
        papers: list[NormalizedPaper] = []

        for idx, item in enumerate(items):
            titles = item.get("title") or []
            title = strip_xml_tags(titles[0]) if titles else None
            if not title:
                continue

            doi = normalize_doi(item.get("DOI"))
            year, pub_date = _extract_date(item)
            containers = item.get("container-title") or []
            journal = strip_xml_tags(containers[0]) if containers else None
            abstract = strip_xml_tags(item.get("abstract"))

            authors: list[NormalizedAuthor] = []
            for auth in item.get("author") or []:
                org_name = (auth.get("name") or "").strip()
                if org_name:
                    authors.append(NormalizedAuthor(full_name=org_name, family_name=org_name, is_corporate=True))
                else:
                    given = (auth.get("given") or "").strip() or None
                    family = (auth.get("family") or "").strip() or None
                    full = " ".join(p for p in [given, family] if p).strip()
                    if full:
                        authors.append(
                            NormalizedAuthor(
                                full_name=full,
                                family_name=family,
                                given_name=given,
                                orcid=auth.get("ORCID"),
                            )
                        )

            licenses = item.get("license") or []
            oa_license = None
            is_oa = False
            for lic in licenses:
                url = (lic.get("URL") or "").lower()
                if "creativecommons.org" in url or "open" in url:
                    oa_license = lic.get("URL")
                    is_oa = True
                    break

            pdf_url = None
            for link in item.get("link") or []:
                ctype = (link.get("content-type") or "").lower()
                lurl = link.get("URL")
                if lurl and "pdf" in ctype and is_oa:
                    pdf_url = lurl
                    break

            if open_access_only and not is_oa:
                continue

            access_status = (
                "open_access_full_text"
                if (is_oa and pdf_url)
                else ("metadata_or_abstract_only" if abstract else "paid_unavailable" if not is_oa else "metadata_or_abstract_only")
            )

            source_url = item.get("URL") or (f"https://doi.org/{doi}" if doi else None)
            raw_score = float(item.get("score") or max(0.2, 1.0 - idx * 0.04))

            papers.append(
                NormalizedPaper(
                    title=title,
                    provider=self.provider_id,
                    doi=doi,
                    abstract=abstract,
                    publication_year=year,
                    publication_date=pub_date,
                    journal=journal,
                    publisher=item.get("publisher"),
                    volume=item.get("volume"),
                    issue=item.get("issue"),
                    pages=item.get("page"),
                    publication_type=item.get("type") or "journal-article",
                    language=item.get("language"),
                    citation_count=item.get("is-referenced-by-count"),
                    is_open_access=is_oa,
                    access_status=access_status,
                    oa_license=oa_license,
                    source_url=source_url,
                    pdf_url=pdf_url,
                    authors=authors,
                    provider_ids={"crossref_doi": doi} if doi else {},
                    matched_queries=[query],
                    raw_score=raw_score,
                )
            )

        total = int(message.get("total-results") or len(papers))
        return ProviderSearchResult(
            provider_id=self.provider_id,
            provider_name=self.name,
            ok=True,
            papers=papers,
            status_code=200,
            total_found=total,
        )
