from __future__ import annotations

import asyncio
import logging
import re
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any

import httpx

from app.config import get_settings

logger = logging.getLogger(__name__)


def normalize_doi(raw: str | None) -> str | None:
    if not raw:
        return None
    doi = raw.strip()
    doi = re.sub(r"^https?://(dx\.)?doi\.org/", "", doi, flags=re.IGNORECASE)
    doi = doi.strip().lower()
    if not doi or not doi.startswith("10."):
        return None
    return doi


def normalize_title(title: str | None) -> str:
    if not title:
        return ""
    cleaned = re.sub(r"<[^>]+>", " ", title)
    cleaned = re.sub(r"[^a-z0-9\s]", " ", cleaned.lower())
    return re.sub(r"\s+", " ", cleaned).strip()


def strip_xml_tags(text: str | None) -> str | None:
    if not text:
        return None
    cleaned = re.sub(r"<[^>]+>", " ", text)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned or None


def split_author_name(full_name: str) -> tuple[str | None, str | None]:
    name = (full_name or "").strip()
    if not name:
        return None, None
    if "," in name:
        parts = [p.strip() for p in name.split(",", 1)]
        return (parts[0] or None), (parts[1] or None)
    tokens = name.split()
    if len(tokens) == 1:
        return tokens[0], None
    return tokens[-1], " ".join(tokens[:-1])


@dataclass
class NormalizedAuthor:
    full_name: str
    family_name: str | None = None
    given_name: str | None = None
    is_corporate: bool = False
    orcid: str | None = None


@dataclass
class NormalizedPaper:
    title: str
    provider: str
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
    matched_queries: list[str] = field(default_factory=list)
    raw_score: float = 0.0


@dataclass
class ProviderSearchResult:
    provider_id: str
    provider_name: str
    ok: bool
    papers: list[NormalizedPaper] = field(default_factory=list)
    error: str | None = None
    status_code: int | None = None
    total_found: int = 0
    rate_limited: bool = False


class AcademicProviderAdapter(ABC):
    provider_id: str
    name: str
    base_url: str
    description: str
    requires_api_key: bool = False
    supports_full_text_discovery: bool = True
    rate_limit_rpm: int = 60
    notes: str = ""

    def __init__(self) -> None:
        self.settings = get_settings()

    @abstractmethod
    def is_configured(self) -> bool:
        return True

    @abstractmethod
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
        raise NotImplementedError

    async def get_by_doi(self, doi: str, client: httpx.AsyncClient | None = None) -> NormalizedPaper | None:
        return None

    def get_status(self) -> dict[str, Any]:
        configured = self.is_configured()
        return {
            "id": self.provider_id,
            "name": self.name,
            "base_url": self.base_url,
            "description": self.description,
            "requires_api_key": self.requires_api_key,
            "configured": configured,
            "operational": configured,
            "supports_full_text_discovery": self.supports_full_text_discovery,
            "rate_limit_rpm": self.rate_limit_rpm,
            "notes": self.notes,
        }

    async def _request_json(
        self,
        url: str,
        *,
        params: dict[str, Any] | None = None,
        headers: dict[str, str] | None = None,
        client: httpx.AsyncClient | None = None,
        retries: int = 2,
    ) -> tuple[dict[str, Any] | None, int | None, str | None, bool]:
        """Perform HTTP GET with bounded retries and polite backoff."""
        req_headers = {"User-Agent": self.settings.user_agent, "Accept": "application/json"}
        if headers:
            req_headers.update(headers)

        owns_client = client is None
        http_client = client or httpx.AsyncClient(timeout=self.settings.http_timeout_seconds, follow_redirects=True)
        try:
            last_error: str | None = None
            last_status: int | None = None
            rate_limited = False
            for attempt in range(retries + 1):
                try:
                    resp = await http_client.get(url, params=params, headers=req_headers)
                    last_status = resp.status_code
                    if resp.status_code == 200:
                        return resp.json(), 200, None, False
                    if resp.status_code == 429:
                        rate_limited = True
                        last_error = f"Rate limited (HTTP 429) by {self.name}"
                        if attempt < retries:
                            retry_after = resp.headers.get("Retry-After")
                            delay = float(retry_after) if retry_after and retry_after.isdigit() else (1.5 * (attempt + 1))
                            await asyncio.sleep(min(delay, 4.0))
                            continue
                        return None, 429, last_error, True
                    if resp.status_code >= 500 and attempt < retries:
                        last_error = f"{self.name} server error (HTTP {resp.status_code})"
                        await asyncio.sleep(0.8 * (attempt + 1))
                        continue
                    return None, resp.status_code, f"{self.name} returned HTTP {resp.status_code}", False
                except httpx.TimeoutException:
                    last_error = f"{self.name} request timed out"
                    if attempt < retries:
                        await asyncio.sleep(0.6 * (attempt + 1))
                        continue
                except httpx.HTTPError as exc:
                    last_error = f"{self.name} network error: {exc}"
                    if attempt < retries:
                        await asyncio.sleep(0.6 * (attempt + 1))
                        continue
                except ValueError as exc:
                    return None, last_status, f"{self.name} returned invalid JSON: {exc}", False
            return None, last_status, last_error or f"{self.name} request failed", rate_limited
        finally:
            if owns_client:
                await http_client.aclose()
