from app.services.citation_service import (
    AuthorInfo,
    BibliographicRecord,
    assign_year_suffixes,
    format_bibtex,
    format_citation,
    format_ris,
)


def test_apa7_single_two_and_three_plus_authors():
    one = BibliographicRecord(
        title="Attention and memory",
        authors=[AuthorInfo("Elena Rostova", family_name="Rostova", given_name="Elena")],
        year=2022,
        journal="Psychological Review",
        volume="129",
        issue="2",
        pages="210-235",
        doi="10.1037/rev0000123",
    )
    c1 = format_citation(one, "apa7")
    assert c1.parenthetical == "(Rostova, 2022)"
    assert c1.narrative == "Rostova (2022)"
    assert "Rostova, E. (2022). Attention and memory." in c1.reference_entry
    assert "https://doi.org/10.1037/rev0000123" in c1.reference_entry

    two = BibliographicRecord(
        title="Sleep and cognition",
        authors=[
            AuthorInfo("Elena Rostova", family_name="Rostova", given_name="Elena"),
            AuthorInfo("David Kim", family_name="Kim", given_name="David"),
        ],
        year=2023,
        journal="Nature Reviews",
    )
    c2 = format_citation(two, "apa7")
    assert c2.parenthetical == "(Rostova & Kim, 2023)"
    assert c2.narrative == "Rostova and Kim (2023)"

    three = BibliographicRecord(
        title="Climate tipping points",
        authors=[
            AuthorInfo("Elena Rostova", family_name="Rostova", given_name="Elena"),
            AuthorInfo("David Kim", family_name="Kim", given_name="David"),
            AuthorInfo("Sara Patel", family_name="Patel", given_name="Sara"),
        ],
        year=2024,
        journal="Science",
        volume="384",
        pages="10-15",
    )
    c3 = format_citation(three, "apa7")
    assert c3.parenthetical == "(Rostova et al., 2024)"
    assert c3.narrative == "Rostova et al. (2024)"
    assert "& Patel, S." in c3.reference_entry


def test_apa7_missing_date_and_corporate_author_warnings():
    corp = BibliographicRecord(
        title="Global health guidelines",
        authors=[AuthorInfo("World Health Organization", is_corporate=True)],
        year=None,
        publication_type="report",
        publisher="WHO Press",
    )
    c = format_citation(corp, "apa7")
    assert "(World Health Organization, n.d.)" == c.parenthetical
    assert any("Missing publication year" in w for w in c.warnings)


def test_apa7_disambiguation_suffixes():
    r1 = BibliographicRecord(
        title="Paper one",
        authors=[AuthorInfo("Ada Lovelace", family_name="Lovelace", given_name="Ada")],
        year=2024,
    )
    r2 = BibliographicRecord(
        title="Paper two",
        authors=[AuthorInfo("Ada Lovelace", family_name="Lovelace", given_name="Ada")],
        year=2024,
    )
    suffixes = assign_year_suffixes([("id1", r1), ("id2", r2)])
    assert suffixes["id1"] == "a"
    assert suffixes["id2"] == "b"


def test_all_styles_and_exports():
    rec = BibliographicRecord(
        title="Structured Evidence Extraction",
        authors=[AuthorInfo("Marcus Chen", family_name="Chen", given_name="Marcus")],
        year=2025,
        journal="Journal of Documentation",
        volume="81",
        issue="4",
        pages="512-530",
        doi="10.1108/JD-01-2025-0010",
    )
    assert format_citation(rec, "ieee", ref_index=3).parenthetical == "[3]"
    assert "Chen" in format_citation(rec, "mla").parenthetical
    assert "(Chen 2025)" == format_citation(rec, "chicago").parenthetical
    assert "(Chen, 2025)" == format_citation(rec, "harvard").parenthetical
    bib = format_bibtex(rec)
    assert "@article{" in bib and "10.1108/JD-01-2025-0010" in bib
    ris = format_ris(rec)
    assert "TY  - JOUR" in ris and "DO  - 10.1108/JD-01-2025-0010" in ris
