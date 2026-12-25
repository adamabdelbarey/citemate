from __future__ import annotations

import logging
import re
from dataclasses import dataclass
from pathlib import Path

import pymupdf as fitz  # PyMuPDF

from app.config import get_settings

logger = logging.getLogger(__name__)

# Muted, scholarly highlight colors (RGB 0..1 for PyMuPDF, Hex for UI)
CLASSIFICATION_COLORS = {
    "DIRECT_SUPPORT": ((0.13, 0.72, 0.45), "#22B873"),   # emerald
    "PARTIAL_SUPPORT": ((0.32, 0.47, 0.96), "#5279F5"),  # accent blue
}


@dataclass
class AnnotationTarget:
    passage_id: str
    exact_text: str
    page_number: int | None
    classification: str
    claim_id: str | None = None
    explanation: str | None = None


@dataclass
class LocatedPassage:
    page_number: int
    rects: list[dict]  # {"x0", "y0", "x1", "y1", "page", "page_width", "page_height", "nx0", "ny0", "nx1", "ny1"}
    verified: bool


def _hex_for(classification: str) -> str:
    return CLASSIFICATION_COLORS.get(classification, CLASSIFICATION_COLORS["PARTIAL_SUPPORT"])[1]


def _rgb_for(classification: str) -> tuple[float, float, float]:
    return CLASSIFICATION_COLORS.get(classification, CLASSIFICATION_COLORS["PARTIAL_SUPPORT"])[0]


def _merge_line_rects(rects: list[fitz.Rect]) -> list[fitz.Rect]:
    """Merge adjacent horizontal rects on the same line into clean highlighter strips."""
    if not rects:
        return []
    sorted_rects = sorted(rects, key=lambda r: (round(r.y0 / 4.0), r.x0))
    merged: list[fitz.Rect] = []
    for r in sorted_rects:
        if r.is_empty or r.width < 1 or r.height < 1:
            continue
        if merged:
            prev = merged[-1]
            same_line = abs(prev.y0 - r.y0) <= 5.0 and abs(prev.y1 - r.y1) <= 6.0
            close_x = r.x0 <= prev.x1 + 14.0
            if same_line and close_x:
                merged[-1] = fitz.Rect(min(prev.x0, r.x0), min(prev.y0, r.y0), max(prev.x1, r.x1), max(prev.y1, r.y1))
                continue
        merged.append(fitz.Rect(r))
    return merged


def _search_phrase_on_page(page: fitz.Page, text: str) -> list[fitz.Rect]:
    """Find exact bounding rects for a passage on a PyMuPDF page without matching whole pages."""
    clean = re.sub(r"\s+", " ", (text or "")).strip()
    if len(clean) < 12:
        return []

    # 1. Exact full passage search (best accuracy)
    # PyMuPDF search_for handles line breaks inside the phrase well.
    flags = getattr(fitz, "TEXT_DEHYPHENATE", 0) | getattr(fitz, "TEXT_PRESERVE_WHITESPACE", 0)
    hits = page.search_for(clean, flags=flags)
    if hits:
        return _merge_line_rects(hits)

    # 2. Try first and last anchor sentences/clauses (long enough to be unique)
    words = clean.split()
    if len(words) > 12:
        collected: list[fitz.Rect] = []
        # Split passage into non-overlapping 8-12 word chunks and match sequentially
        chunk_size = 10
        chunks = [" ".join(words[i : i + chunk_size]) for i in range(0, len(words), chunk_size) if len(words[i : i + chunk_size]) >= 5]
        matched_chunks = 0
        for ch in chunks:
            ch_hits = page.search_for(ch, flags=flags)
            if ch_hits:
                collected.extend(ch_hits)
                matched_chunks += 1
        # Require at least 2 matching chunks or >= 60% of chunks to avoid stray matches
        if chunks and matched_chunks >= max(1, int(len(chunks) * 0.55)):
            merged = _merge_line_rects(collected)
            if merged:
                return merged

    # 3. Try a shorter distinctive substring (first 7 words if >= 35 chars)
    if len(words) >= 6:
        lead = " ".join(words[:8])
        if len(lead) >= 30:
            hits = page.search_for(lead, flags=flags)
            if hits:
                return _merge_line_rects(hits)

    return []


def locate_passage_in_pdf(pdf_path: Path, exact_text: str, preferred_page: int | None = None) -> LocatedPassage | None:
    """Locate exact PDF coordinates for an extracted passage. Never highlights whole pages."""
    if not pdf_path.exists() or not exact_text:
        return None
    with fitz.open(str(pdf_path)) as doc:
        page_order: list[int] = []
        if preferred_page and 1 <= preferred_page <= len(doc):
            page_order.append(preferred_page - 1)
            # Check neighbors in case paragraph spanned pages
            if preferred_page - 2 >= 0:
                page_order.append(preferred_page - 2)
            if preferred_page < len(doc):
                page_order.append(preferred_page)
        for i in range(len(doc)):
            if i not in page_order:
                page_order.append(i)

        for p_idx in page_order:
            page = doc[p_idx]
            pw, ph = float(page.rect.width), float(page.rect.height)
            if pw <= 0 or ph <= 0:
                continue
            rects = _search_phrase_on_page(page, exact_text)
            if not rects:
                continue

            # Sanity guard: refuse highlights covering > 65% of an entire page unless text is huge
            area = sum(r.width * r.height for r in rects)
            if area / (pw * ph) > 0.65 and len(exact_text) < 1800:
                continue

            serialized = [
                {
                    "x0": round(float(r.x0), 2),
                    "y0": round(float(r.y0), 2),
                    "x1": round(float(r.x1), 2),
                    "y1": round(float(r.y1), 2),
                    "nx0": round(float(r.x0) / pw, 5),
                    "ny0": round(float(r.y0) / ph, 5),
                    "nx1": round(float(r.x1) / pw, 5),
                    "ny1": round(float(r.y1) / ph, 5),
                    "page": p_idx + 1,
                    "page_width": round(pw, 2),
                    "page_height": round(ph, 2),
                }
                for r in rects
            ]
            return LocatedPassage(page_number=p_idx + 1, rects=serialized, verified=True)
    return None


def generate_annotated_pdf(
    original_pdf_path: Path,
    paper_id: str,
    targets: list[AnnotationTarget],
) -> tuple[Path | None, list[dict]]:
    """Create a downloadable annotated PDF preserving all original content.

    Returns (annotated_pdf_path, annotation_records).
    """
    if not original_pdf_path.exists():
        return None, []

    settings = get_settings()
    out_path = settings.storage_path / "annotated" / f"{paper_id}_annotated.pdf"
    records: list[dict] = []

    with fitz.open(str(original_pdf_path)) as doc:
        applied_count = 0
        for target in targets:
            located = locate_passage_in_pdf(original_pdf_path, target.exact_text, preferred_page=target.page_number)
            color_hex = _hex_for(target.classification)
            rgb = _rgb_for(target.classification)

            if not located or not located.rects:
                records.append({
                    "passage_id": target.passage_id,
                    "claim_id": target.claim_id,
                    "classification": target.classification,
                    "page_number": target.page_number or 1,
                    "rects": [],
                    "highlight_color": color_hex,
                    "note_text": target.explanation,
                    "applied_to_pdf": False,
                })
                continue

            page_idx = located.page_number - 1
            if 0 <= page_idx < len(doc):
                page = doc[page_idx]
                fitz_rects = [
                    fitz.Rect(r["x0"], r["y0"], r["x1"], r["y1"]) for r in located.rects
                ]
                try:
                    annot = page.add_highlight_annot(fitz_rects)
                    annot.set_colors(stroke=rgb)
                    annot.set_opacity(0.32)
                    claim_label = f"Claim {target.claim_id[:8]}" if target.claim_id else "Claim"
                    note_body = (
                        f"CiteMate Evidence Verification\n"
                        f"{claim_label} | Classification: {target.classification}\n\n"
                        f"{(target.explanation or '')[:600]}"
                    )
                    annot.set_info(title="CiteMate", content=note_body)
                    annot.update()
                    applied_count += 1
                    records.append({
                        "passage_id": target.passage_id,
                        "claim_id": target.claim_id,
                        "classification": target.classification,
                        "page_number": located.page_number,
                        "rects": located.rects,
                        "highlight_color": color_hex,
                        "note_text": note_body,
                        "applied_to_pdf": True,
                    })
                except Exception as exc:
                    logger.warning("Failed to add highlight annotation: %s", exc)
                    records.append({
                        "passage_id": target.passage_id,
                        "claim_id": target.claim_id,
                        "classification": target.classification,
                        "page_number": located.page_number,
                        "rects": located.rects,
                        "highlight_color": color_hex,
                        "note_text": target.explanation,
                        "applied_to_pdf": False,
                    })

        if applied_count > 0:
            doc.save(str(out_path), garbage=3, deflate=True)
            return out_path, records
    return None, records
