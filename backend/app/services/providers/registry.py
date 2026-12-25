from __future__ import annotations

from app.services.providers.base import AcademicProviderAdapter
from app.services.providers.crossref import CrossrefAdapter
from app.services.providers.elsevier import ElsevierAdapter
from app.services.providers.europe_pmc import EuropePMCAdapter
from app.services.providers.ieee import IEEEXploreAdapter
from app.services.providers.mdpi import MDPIAdapter
from app.services.providers.openalex import OpenAlexAdapter
from app.services.providers.semantic_scholar import SemanticScholarAdapter
from app.services.providers.un_stats import UNStatsAdapter


def get_all_providers() -> list[AcademicProviderAdapter]:
    return [
        OpenAlexAdapter(),
        MDPIAdapter(),
        UNStatsAdapter(),
        CrossrefAdapter(),
        EuropePMCAdapter(),
        SemanticScholarAdapter(),
        IEEEXploreAdapter(),
        ElsevierAdapter(),
    ]


def get_provider_map() -> dict[str, AcademicProviderAdapter]:
    return {p.provider_id: p for p in get_all_providers()}


def get_operational_providers(selected_ids: list[str] | None = None) -> list[AcademicProviderAdapter]:
    all_providers = get_all_providers()
    operational = [p for p in all_providers if p.is_configured()]
    if selected_ids:
        wanted = set(selected_ids)
        return [p for p in operational if p.provider_id in wanted]
    return operational


GOOGLE_SCHOLAR_NOTICE = {
    "supported": False,
    "reason": (
        "Google Scholar does not provide an official public search API, and scraping it violates "
        "its terms of service and is unreliable. CiteMate integrates directly with open and "
        "verified academic & statistical APIs instead: OpenAlex, MDPI (Open Access), UN Stats & World Bank, "
        "Crossref, Europe PMC / PubMed, and Semantic Scholar (plus optional IEEE Xplore and Elsevier/ScienceDirect with API keys)."
    ),
}
