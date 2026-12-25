from __future__ import annotations

import re
import time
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

_STOP = {
    "the", "and", "for", "that", "this", "with", "from", "are", "was", "were", "have", "has", "had",
    "not", "but", "what", "when", "where", "which", "who", "how", "why", "can", "could", "will",
    "would", "may", "might", "into", "about", "after", "before", "between", "under", "over", "more",
    "most", "less", "than", "then", "also", "been", "being", "their", "there", "these", "those",
    "does", "did", "done", "its", "our", "they", "them", "some", "many", "much", "each", "both",
    "rate", "global", "country", "countries", "data", "statistics", "report", "study",
}

# Lightweight in-memory TTL cache for official UN SDG Series & World Bank Indicator catalogs
_CACHE_TTL_SEC = 3600
_un_series_cache: tuple[float, list[dict[str, Any]]] | None = None
_wb_indicators_cache: tuple[float, list[dict[str, Any]]] | None = None


def _tokens(text: str) -> set[str]:
    return {t for t in re.findall(r"[a-z0-9]{3,}", (text or "").lower()) if t not in _STOP}


class UNStatsAdapter(AcademicProviderAdapter):
    provider_id = "un_stats"
    name = "UN Stats & Official Data"
    base_url = "https://unstats.un.org/SDGAPI/v1"
    description = "Verified official statistical datasets & institutional reports from UN Statistics Division, World Bank Open Data, WHO, OECD, and Eurostat."
    requires_api_key = False
    supports_full_text_discovery = True
    rate_limit_rpm = 120
    notes = "Combines UN SDG Statistics API, World Bank Indicators API v2, and open-access institutional reports."

    def is_configured(self) -> bool:
        return True

    async def _load_un_series(self, client: httpx.AsyncClient) -> list[dict[str, Any]]:
        global _un_series_cache
        now = time.time()
        if _un_series_cache and (now - _un_series_cache[0]) < _CACHE_TTL_SEC:
            return _un_series_cache[1]
        data, _, _, _ = await self._request_json(
            "https://unstats.un.org/SDGAPI/v1/sdg/Series/List",
            client=client,
            retries=1,
        )
        if isinstance(data, list):
            _un_series_cache = (now, data)
            return data
        return []

    async def _load_wb_indicators(self, client: httpx.AsyncClient) -> list[dict[str, Any]]:
        global _wb_indicators_cache
        now = time.time()
        if _wb_indicators_cache and (now - _wb_indicators_cache[0]) < _CACHE_TTL_SEC:
            return _wb_indicators_cache[1]
        data, _, _, _ = await self._request_json(
            "https://api.worldbank.org/v2/indicator",
            params={"format": "json", "per_page": 1000, "source": "2"},
            client=client,
            retries=1,
        )
        if isinstance(data, list) and len(data) >= 2 and isinstance(data[1], list):
            _wb_indicators_cache = (now, data[1])
            return data[1]
        return []

    async def search(
        self,
        query: str,
        *,
        limit: int = 8,
        date_from: str | None = None,
        date_to: str | None = None,
        open_access_only: bool = False,
        client: httpx.AsyncClient | None = None,
    ) -> ProviderSearchResult:
        owns_client = client is None
        http_client = client or httpx.AsyncClient(timeout=self.settings.http_timeout_seconds, follow_redirects=True)
        q_tokens = _tokens(query)
        papers: list[NormalizedPaper] = []

        try:
            # 1. Official UN Statistics Division SDG Series
            try:
                series_list = await self._load_un_series(http_client)
                scored_un: list[tuple[float, dict[str, Any]]] = []
                for s in series_list:
                    desc = str(s.get("description") or "")
                    code = str(s.get("code") or "")
                    if not desc or not q_tokens:
                        continue
                    s_tokens = _tokens(desc)
                    overlap = len(q_tokens & s_tokens)
                    if overlap >= 2 or (len(q_tokens) <= 2 and overlap >= 1):
                        score = overlap / max(len(q_tokens), 1)
                        if score >= 0.35:
                            scored_un.append((score, s))
                scored_un.sort(key=lambda x: x[0], reverse=True)

                for score, s in scored_un[: min(3, limit)]:
                    code = str(s.get("code") or "")
                    desc = str(s.get("description") or "").strip()
                    goals = ", ".join(str(g) for g in (s.get("goal") or []))
                    indicators = ", ".join(str(i) for i in (s.get("indicator") or []))
                    release = str(s.get("release") or "")
                    year_match = re.search(r"(20\d{2})", release)
                    pub_year = int(year_match.group(1)) if year_match else None

                    # Fetch quick global summary data point if available
                    sample_summary = ""
                    data_resp, _, _, _ = await self._request_json(
                        "https://unstats.un.org/SDGAPI/v1/sdg/Series/Data",
                        params={"seriesCode": code, "areaCode": "1", "pageSize": 3},
                        client=http_client,
                        retries=0,
                    )
                    if isinstance(data_resp, dict):
                        rows = data_resp.get("data") or []
                        snippets = []
                        for row in rows[:3]:
                            yr = row.get("timePeriodStart")
                            val = row.get("value")
                            area = row.get("geoAreaName") or "World"
                            unit = (row.get("attributes") or {}).get("Units") or ""
                            if yr and val is not None:
                                snippets.append(f"{area} ({yr}): {val} {unit}".strip())
                        if snippets:
                            sample_summary = " Official UN Statistics observations: " + "; ".join(snippets) + "."

                    abstract = (
                        f"Official United Nations Statistics Division SDG dataset series {code} "
                        f"(Goal {goals or 'N/A'}, Indicator {indicators or 'N/A'}). "
                        f"Measures: {desc}.{sample_summary}"
                    )
                    papers.append(
                        NormalizedPaper(
                            title=f"UN Statistics SDG Series {code}: {desc}",
                            provider=self.provider_id,
                            doi=None,
                            abstract=abstract,
                            publication_year=pub_year,
                            journal="UN SDG Global Database",
                            publisher="United Nations Statistics Division",
                            publication_type="report",
                            is_open_access=True,
                            access_status="metadata_or_abstract_only",
                            oa_license="open-data",
                            source_url=f"https://unstats.un.org/sdgs/dataportal/database",
                            pdf_url=None,
                            authors=[NormalizedAuthor(full_name="United Nations Statistics Division", is_corporate=True)],
                            provider_ids={"un_sdg_series": code},
                            matched_queries=[query],
                            raw_score=min(1.0, 0.55 + score * 0.45),
                        )
                    )
            except Exception:
                pass

            # 2. World Bank Open Data API v2 (official country-level UN/WB/WHO/UNESCO stats)
            try:
                wb_list = await self._load_wb_indicators(http_client)
                scored_wb: list[tuple[float, dict[str, Any]]] = []
                for ind in wb_list:
                    name = str(ind.get("name") or "")
                    note = str(ind.get("sourceNote") or "")
                    if not name or not q_tokens:
                        continue
                    t_name = _tokens(name)
                    overlap = len(q_tokens & t_name)
                    if overlap >= 2:
                        score = overlap / max(len(q_tokens), 1)
                        if score >= 0.40:
                            scored_wb.append((score, ind))
                scored_wb.sort(key=lambda x: x[0], reverse=True)

                for score, ind in scored_wb[: min(2, limit)]:
                    ind_id = str(ind.get("id") or "")
                    name = str(ind.get("name") or "").strip()
                    source_org = str(ind.get("sourceOrganization") or "World Bank / UN Statistical System").strip()
                    source_note = str(ind.get("sourceNote") or "").strip()[:500]

                    # Fetch latest global WLD observations
                    wb_obs_text = ""
                    obs_data, _, _, _ = await self._request_json(
                        f"https://api.worldbank.org/v2/country/WLD/indicator/{ind_id}",
                        params={"format": "json", "per_page": 5},
                        client=http_client,
                        retries=0,
                    )
                    pub_year = None
                    if isinstance(obs_data, list) and len(obs_data) >= 2 and isinstance(obs_data[1], list):
                        vals = []
                        for row in obs_data[1]:
                            if row.get("value") is not None:
                                yr = row.get("date")
                                if not pub_year and yr and str(yr).isdigit():
                                    pub_year = int(yr)
                                val = row["value"]
                                fmt_val = f"{val:,.2f}" if isinstance(val, (int, float)) else str(val)
                                vals.append(f"World ({yr}): {fmt_val}")
                            if len(vals) >= 3:
                                break
                        if vals:
                            wb_obs_text = " Recent official values: " + "; ".join(vals) + "."

                    papers.append(
                        NormalizedPaper(
                            title=f"World Bank Indicator ({ind_id}): {name}",
                            provider=self.provider_id,
                            doi=None,
                            abstract=f"{source_note}{wb_obs_text} Source organization: {source_org}.",
                            publication_year=pub_year,
                            journal="World Development Indicators",
                            publisher="World Bank Open Data",
                            publication_type="report",
                            is_open_access=True,
                            access_status="metadata_or_abstract_only",
                            oa_license="cc-by-4.0",
                            source_url=f"https://data.worldbank.org/indicator/{ind_id}",
                            pdf_url=None,
                            authors=[NormalizedAuthor(full_name="World Bank", is_corporate=True)],
                            provider_ids={"world_bank_indicator": ind_id},
                            matched_queries=[query],
                            raw_score=min(1.0, 0.50 + score * 0.45),
                        )
                    )
            except Exception:
                pass

            # 3. Official Institutional Open-Access Reports via OpenAlex (UN, WHO, OECD, World Bank, Eurostat, IPCC, IEA)
            filters = ["type:report", "is_oa:true"]
            if date_from:
                filters.append(f"from_publication_date:{date_from if len(date_from)==10 else date_from+'-01-01'}")
            if date_to:
                filters.append(f"to_publication_date:{date_to if len(date_to)==10 else date_to+'-12-31'}")

            rep_data, _, _, _ = await self._request_json(
                "https://api.openalex.org/works",
                params={
                    "search": f"{query}",
                    "filter": ",".join(filters),
                    "per-page": max(2, min(limit, 6)),
                    "sort": "relevance_score:desc",
                },
                client=http_client,
                retries=1,
            )
            if isinstance(rep_data, dict):
                for idx, item in enumerate(rep_data.get("results") or []):
                    title = (item.get("display_name") or item.get("title") or "").strip()
                    if not title:
                        continue
                    best_oa = item.get("best_oa_location") or {}
                    primary_loc = item.get("primary_location") or {}
                    source = (primary_loc.get("source") or {}) if isinstance(primary_loc, dict) else {}
                    pdf_url = best_oa.get("pdf_url") if isinstance(best_oa, dict) else None
                    doi = normalize_doi(item.get("doi"))
                    authors: list[NormalizedAuthor] = []
                    for auth in item.get("authorships") or []:
                        ao = auth.get("author") or {}
                        nm = (ao.get("display_name") or "").strip()
                        if nm:
                            fam, giv = split_author_name(nm)
                            authors.append(NormalizedAuthor(full_name=nm, family_name=fam, given_name=giv))
                    papers.append(
                        NormalizedPaper(
                            title=title,
                            provider=self.provider_id,
                            doi=doi,
                            abstract=_reconstruct_abstract(item.get("abstract_inverted_index")),
                            publication_year=item.get("publication_year"),
                            publication_date=item.get("publication_date"),
                            journal=(source.get("display_name") if isinstance(source, dict) else None),
                            publisher=(source.get("host_organization_name") if isinstance(source, dict) else None),
                            publication_type="report",
                            citation_count=item.get("cited_by_count"),
                            is_open_access=True,
                            access_status="open_access_full_text" if pdf_url else "metadata_or_abstract_only",
                            source_url=(primary_loc.get("landing_page_url") if isinstance(primary_loc, dict) else None) or (f"https://doi.org/{doi}" if doi else item.get("id")),
                            pdf_url=pdf_url,
                            authors=authors,
                            provider_ids={"openalex_report": item.get("id")},
                            matched_queries=[query],
                            raw_score=float(item.get("relevance_score") or max(0.35, 0.9 - idx * 0.08)),
                        )
                    )

            return ProviderSearchResult(
                provider_id=self.provider_id,
                provider_name=self.name,
                ok=True,
                papers=papers[:limit],
                status_code=200,
                total_found=len(papers),
            )
        finally:
            if owns_client:
                await http_client.aclose()
