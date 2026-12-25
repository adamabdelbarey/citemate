from pathlib import Path

import pymupdf

from app.services.annotation_service import (
    AnnotationTarget,
    generate_annotated_pdf,
    locate_passage_in_pdf,
)
from app.services.pdf_service import extract_pdf_structure


def _build_fixture_pdf(path: Path) -> Path:
    doc = pymupdf.open()

    # Page 1: Introduction
    p1 = doc.new_page(width=595, height=842)
    p1.insert_text((60, 72), "Introduction", fontsize=14)
    p1.insert_textbox(
        pymupdf.Rect(60, 96, 535, 320),
        "Sleep plays an important biological role in memory consolidation and cognitive performance. "
        "Earlier observational reports suggested mixed associations across age groups and experimental protocols. "
        "Here we evaluate whether structured aerobic exercise improves sleep quality in adult cohorts.",
        fontsize=11,
    )

    # Page 2: Results (exact target passage)
    p2 = doc.new_page(width=595, height=842)
    p2.insert_text((60, 72), "Results", fontsize=14)
    target_sentence = (
        "Participants assigned to moderate aerobic exercise showed a statistically significant "
        "reduction in sleep latency compared with the non-active control group."
    )
    p2.insert_textbox(
        pymupdf.Rect(60, 96, 535, 420),
        "Across the 12-week randomized trial, 184 adults completed baseline and follow-up assessments. "
        + target_sentence
        + " However, no significant difference was observed in total REM duration between conditions.",
        fontsize=11,
    )

    doc.save(str(path))
    doc.close()
    return path


def test_pdf_extraction_coordinate_mapping_and_annotation(tmp_path: Path):
    pdf_path = _build_fixture_pdf(tmp_path / "sample_study.pdf")

    extracted = extract_pdf_structure(pdf_path)
    assert extracted.page_count == 2
    assert not extracted.is_scanned
    assert len(extracted.paragraphs) >= 2
    assert any(p.section_heading == "Results" and p.page_number == 2 for p in extracted.paragraphs)

    target_passage = (
        "Participants assigned to moderate aerobic exercise showed a statistically significant "
        "reduction in sleep latency compared with the non-active control group."
    )
    located = locate_passage_in_pdf(pdf_path, target_passage, preferred_page=2)
    assert located is not None
    assert located.verified is True
    assert located.page_number == 2
    assert len(located.rects) >= 1

    # Verify highlight covers only the passage area, NOT the whole page
    page_area = located.rects[0]["page_width"] * located.rects[0]["page_height"]
    highlight_area = sum((r["x1"] - r["x0"]) * (r["y1"] - r["y0"]) for r in located.rects)
    assert 0 < highlight_area < page_area * 0.25

    # Generate annotated PDF with 2 highlights
    annot_path, records = generate_annotated_pdf(
        pdf_path,
        paper_id="test_fixture_paper",
        targets=[
            AnnotationTarget(
                passage_id="p_support",
                exact_text=target_passage,
                page_number=2,
                classification="DIRECT_SUPPORT",
                claim_id="claim_001",
                explanation="Directly reports reduced sleep latency.",
            ),
            AnnotationTarget(
                passage_id="p_null",
                exact_text="However, no significant difference was observed in total REM duration between conditions.",
                page_number=2,
                classification="CONTRADICTS",
                claim_id="claim_002",
                explanation="Reports null effect on REM duration.",
            ),
        ],
    )
    assert annot_path is not None and annot_path.exists()
    assert len(records) == 2
    assert all(r["applied_to_pdf"] for r in records)

    # Re-open annotated PDF and verify real PDF highlight annotations are embedded
    with pymupdf.open(str(annot_path)) as out_doc:
        assert len(out_doc) == 2
        page2 = out_doc[1]
        p2_annots = list(page2.annots() or [])
        assert len(p2_annots) == 2
        for annot in p2_annots:
            assert annot.type[0] == pymupdf.PDF_ANNOT_HIGHLIGHT
            info = annot.info
            assert "CiteMate" in (info.get("title") or "")
            assert "Claim" in (info.get("content") or "")

    # Clean up generated artifact from storage
    annot_path.unlink(missing_ok=True)
