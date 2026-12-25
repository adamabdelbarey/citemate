from __future__ import annotations

import hashlib
import ipaddress
import logging
import re
import socket
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urlparse

import pymupdf as fitz  # PyMuPDF
import httpx

from app.config import get_settings

logger = logging.getLogger(__name__)


@dataclass
class ExtractedParagraph:
    text: str
    page_number: int  # 1-indexed
    section_heading: str | None = None
    bbox: tuple[float, float, float, float] | None = None  # x0, y0, x1, y1
    page_width: float = 0.0
    page_height: float = 0.0
    extraction_method: str = "pymupdf"


@dataclass
class ExtractedDocument:
    page_count: int
    paragraphs: list[ExtractedParagraph] = field(default_factory=list)
    sections_meta: list[dict] = field(default_factory=list)
    is_scanned: bool = False
    ocr_applied: bool = False
    extraction_engine: str = "pymupdf"
    warning: str | None = None


def _is_safe_public_url(url: str) -> bool:
    """Block non-HTTP(S) schemes and private/loopback/link-local addresses (SSRF guard)."""
    try:
        parsed = urlparse(url)
        if parsed.scheme not in ("http", "https"):
            return False
        host = parsed.hostname
        if not host:
            return False
        if host.lower() in ("localhost", "127.0.0.1", "::1", "0.0.0.0"):
            return False
        try:
            infos = socket.getaddrinfo(host, None)
            for info in infos:
                ip_str = info[4][0]
                ip_obj = ipaddress.ip_address(ip_str)
                if ip_obj.is_private or ip_obj.is_loopback or ip_obj.is_link_local or ip_obj.is_multicast or ip_obj.is_reserved:
                    return False
        except socket.gaierror:
            return False
        return True
    except Exception:
        return False


async def download_open_access_pdf(
    pdf_url: str,
    paper_id: str,
    *,
    client: httpx.AsyncClient | None = None,
) -> tuple[Path | None, str | None, int | None, str | None]:
    """Legally fetch an open-access PDF into storage/pdfs/.

    Returns: (local_path, sha256, file_size_bytes, error_message)
    """
    settings = get_settings()
    if not pdf_url or not _is_safe_public_url(pdf_url):
        return None, None, None, "PDF URL is missing or rejected by security policy."

    max_bytes = settings.max_pdf_download_mb * 1024 * 1024
    dest = settings.storage_path / "pdfs" / f"{paper_id}.pdf"
    if dest.exists() and dest.stat().st_size > 1024:
        raw = dest.read_bytes()
        if raw.startswith(b"%PDF"):
            return dest, hashlib.sha256(raw).hexdigest(), len(raw), None

    owns_client = client is None
    http_client = client or httpx.AsyncClient(
        timeout=25.0,
        follow_redirects=True,
        max_redirects=5,
        headers={
            "User-Agent": settings.user_agent,
            "Accept": "application/pdf,*/*;q=0.8",
        },
    )
    try:
        async with http_client.stream("GET", pdf_url) as resp:
            if resp.status_code != 200:
                return None, None, None, f"Publisher or repository returned HTTP {resp.status_code}."
            final_url = str(resp.url)
            if not _is_safe_public_url(final_url):
                return None, None, None, "Redirect target blocked by security policy."

            content_type = (resp.headers.get("content-type") or "").lower()
            chunks: list[bytes] = []
            total = 0
            async for chunk in resp.aiter_bytes(chunk_size=65536):
                total += len(chunk)
                if total > max_bytes:
                    return None, None, None, f"PDF exceeds configured size limit ({settings.max_pdf_download_mb} MB)."
                chunks.append(chunk)

            data = b"".join(chunks)
            if not data or not data[:1024].lstrip().startswith(b"%PDF"):
                # Some servers return HTML login/paywall pages instead of a PDF
                return None, None, None, f"Remote resource is not a downloadable PDF (content-type: {content_type or 'unknown'})."

            dest.write_bytes(data)
            sha = hashlib.sha256(data).hexdigest()
            return dest, sha, len(data), None
    except httpx.TimeoutException:
        return None, None, None, "Timed out while downloading PDF."
    except httpx.HTTPError as exc:
        return None, None, None, f"Failed to download PDF: {exc}"
    finally:
        if owns_client:
            await http_client.aclose()


_HEADING_RE = re.compile(
    r"^(?:\d+(?:\.\d+)*\.?\s+)?"
    r"(abstract|introduction|background|related work|methods|methodology|materials and methods|"
    r"results|findings|discussion|limitations|conclusions?|acknowledg[e]?ments?|references|bibliography|table\s+\d+|figure\s+\d+)$",
    flags=re.IGNORECASE,
)


def _looks_like_heading(text: str) -> bool:
    clean = text.strip()
    if not clean or len(clean) > 90 or clean.endswith("."):
        return False
    if _HEADING_RE.match(clean):
        return True
    if re.match(r"^\d+(\.\d+)*\s+[A-Z][A-Za-z0-9\s\-:]{2,60}$", clean):
        return True
    return False


def _clean_pdf_text(text: str) -> str:
    # Fix line-break hyphenations like "inter-\nvention" -> "intervention"
    t = re.sub(r"(\w)-\s*\n\s*(\w)", r"\1\2", text)
    t = re.sub(r"\s+", " ", t).strip()
    return t


async def try_grobid_extract(pdf_path: Path) -> ExtractedDocument | None:
    """Optional GROBID TEI extraction when GROBID_URL is configured."""
    settings = get_settings()
    if not settings.grobid_url:
        return None
    url = settings.grobid_url.rstrip("/") + "/api/processFulltextDocument"
    try:
        async with httpx.AsyncClient(timeout=45.0) as client:
            with pdf_path.open("rb") as f:
                resp = await client.post(
                    url,
                    files={"input": (pdf_path.name, f, "application/pdf")},
                    data={"consolidateHeader": "0", "teiCoordinates": "p"},
                )
            if resp.status_code != 200:
                return None
            tei_xml = resp.text
    except Exception as exc:
        logger.warning("GROBID extraction unavailable: %s", exc)
        return None

    try:
        ns = {"tei": "http://www.tei-c.org/ns/1.0"}
        root = ET.fromstring(tei_xml)
        paragraphs: list[ExtractedParagraph] = []
        sections_meta: list[dict] = []
        for div in root.findall(".//tei:body/tei:div", ns):
            head_el = div.find("tei:head", ns)
            heading = "".join(head_el.itertext()).strip() if head_el is not None else None
            if heading:
                sections_meta.append({"heading": heading, "engine": "grobid"})
            for p_el in div.findall("tei:p", ns):
                text = re.sub(r"\s+", " ", "".join(p_el.itertext())).strip()
                if len(text) < 40:
                    continue
                # Extract page hint from TEI coords if present
                page_num = 1
                coords = p_el.attrib.get("coords", "")
                if coords:
                    first_part = coords.split(";")[0].split(",")[0]
                    if first_part.isdigit():
                        page_num = int(first_part)
                paragraphs.append(
                    ExtractedParagraph(
                        text=text,
                        page_number=page_num,
                        section_heading=heading,
                        extraction_method="grobid",
                    )
                )
        if paragraphs:
            with fitz.open(str(pdf_path)) as doc:
                page_count = len(doc)
            return ExtractedDocument(
                page_count=page_count,
                paragraphs=paragraphs,
                sections_meta=sections_meta,
                extraction_engine="grobid",
            )
    except Exception as exc:
        logger.warning("Failed to parse GROBID TEI XML: %s", exc)
    return None


def extract_pdf_structure(pdf_path: Path) -> ExtractedDocument:
    """Extract pages, sections, and paragraphs from a PDF using PyMuPDF."""
    settings = get_settings()
    with fitz.open(str(pdf_path)) as doc:
        page_count = len(doc)
        if page_count > settings.max_pdf_pages:
            max_p = settings.max_pdf_pages
            warning = f"PDF has {page_count} pages; analyzed first {max_p} pages due to limit."
        else:
            max_p = page_count
            warning = None

        paragraphs: list[ExtractedParagraph] = []
        sections_meta: list[dict] = []
        current_heading: str | None = None
        total_chars = 0
        stop_at_references = False

        for page_idx in range(max_p):
            page = doc[page_idx]
            page_num = page_idx + 1
            pw = float(page.rect.width)
            ph = float(page.rect.height)
            blocks = page.get_text("blocks", sort=True)

            for block in blocks:
                if len(block) < 5:
                    continue
                x0, y0, x1, y1, raw_text = block[0], block[1], block[2], block[3], block[4]
                block_type = block[6] if len(block) > 6 else 0
                if block_type != 0 or not isinstance(raw_text, str):
                    continue
                cleaned = _clean_pdf_text(raw_text)
                total_chars += len(cleaned)
                if not cleaned:
                    continue

                if _looks_like_heading(cleaned):
                    current_heading = cleaned
                    sections_meta.append({"heading": cleaned, "page": page_num})
                    if re.match(r"^(?:\d+\.?\s+)?(references|bibliography)$", cleaned, flags=re.IGNORECASE):
                        stop_at_references = True
                    continue

                # Skip reference-list entries for evidence passages
                if stop_at_references:
                    continue
                # Ignore tiny running headers/footers/page numbers
                if len(cleaned) < 40:
                    continue

                paragraphs.append(
                    ExtractedParagraph(
                        text=cleaned,
                        page_number=page_num,
                        section_heading=current_heading,
                        bbox=(float(x0), float(y0), float(x1), float(y1)),
                        page_width=pw,
                        page_height=ph,
                        extraction_method="pymupdf",
                    )
                )

        is_scanned = page_count > 0 and total_chars < 150
        ocr_applied = False
        if is_scanned and settings.enable_ocr_fallback:
            try:
                import pytesseract
                from PIL import Image
                import io

                ocr_paragraphs: list[ExtractedParagraph] = []
                for page_idx in range(min(max_p, 15)):
                    page = doc[page_idx]
                    pix = page.get_pixmap(dpi=200)
                    img = Image.open(io.BytesIO(pix.tobytes("png")))
                    txt = pytesseract.image_to_string(img)
                    for chunk in re.split(r"\n\s*\n", txt):
                        cleaned = _clean_pdf_text(chunk)
                        if len(cleaned) >= 40:
                            ocr_paragraphs.append(
                                ExtractedParagraph(
                                    text=cleaned,
                                    page_number=page_idx + 1,
                                    page_width=float(page.rect.width),
                                    page_height=float(page.rect.height),
                                    extraction_method="ocr",
                                )
                            )
                if ocr_paragraphs:
                    paragraphs = ocr_paragraphs
                    ocr_applied = True
                    warning = "Scanned PDF detected; OCR fallback applied to first 15 pages."
            except Exception as exc:
                warning = f"Scanned PDF detected; OCR fallback unavailable ({exc})."
        elif is_scanned:
            warning = "PDF appears to be scanned with little embedded text; enable OCR fallback to analyze."

        return ExtractedDocument(
            page_count=page_count,
            paragraphs=paragraphs,
            sections_meta=sections_meta,
            is_scanned=is_scanned,
            ocr_applied=ocr_applied,
            extraction_engine="ocr" if ocr_applied else "pymupdf",
            warning=warning,
        )


def extract_text_from_uploaded_file(file_path: Path) -> str:
    """Extract plain text from uploaded PDF, TXT, or MD files for statement selection."""
    suffix = file_path.suffix.lower()
    if suffix == ".pdf":
        parts: list[str] = []
        with fitz.open(str(file_path)) as doc:
            for page in doc[:40]:
                parts.append(page.get_text("text"))
        return "\n".join(parts)
    if suffix in (".txt", ".md", ".csv"):
        return file_path.read_text(encoding="utf-8", errors="ignore")
    raise ValueError(f"Unsupported file format: {suffix}. Please upload a PDF, TXT, or MD file.")
