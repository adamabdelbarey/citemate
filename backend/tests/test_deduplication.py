from app.services.deduplication import deduplicate_papers
from app.services.providers.base import NormalizedAuthor, NormalizedPaper, normalize_doi


def test_normalize_doi():
    assert normalize_doi("https://doi.org/10.1038/s41586-023-06291-2") == "10.1038/s41586-023-06291-2"
    assert normalize_doi("http://dx.doi.org/10.1000/ABC") == "10.1000/abc"
    assert normalize_doi("invalid") is None


def test_deduplicate_by_doi_merges_best_metadata():
    p1 = NormalizedPaper(
        title="Exercise and Depression: A Meta-Analysis",
        provider="crossref",
        doi="10.1001/jama.2024.0001",
        publication_year=2024,
        journal="JAMA",
        authors=[NormalizedAuthor(full_name="Jane Doe", family_name="Doe", given_name="Jane")],
        is_open_access=False,
        access_status="metadata_or_abstract_only",
        provider_ids={"crossref_doi": "10.1001/jama.2024.0001"},
    )
    p2 = NormalizedPaper(
        title="Exercise and Depression: A Meta-Analysis.",
        provider="openalex",
        doi="https://doi.org/10.1001/JAMA.2024.0001",
        abstract="This comprehensive systematic review evaluates aerobic exercise interventions across randomized controlled trials.",
        publication_year=2024,
        authors=[
            NormalizedAuthor(full_name="Jane Doe", family_name="Doe", given_name="Jane"),
            NormalizedAuthor(full_name="John Smith", family_name="Smith", given_name="John"),
        ],
        is_open_access=True,
        access_status="open_access_full_text",
        pdf_url="https://europepmc.org/backend/ptpmcrender.fcgi?accid=PMC123456&blobtype=pdf",
        provider_ids={"openalex": "W12345"},
    )

    merged = deduplicate_papers([p1, p2])
    assert len(merged) == 1
    m = merged[0]
    assert set(m.source_providers) == {"crossref", "openalex"}
    assert m.doi == "10.1001/jama.2024.0001"
    assert m.is_open_access is True
    assert m.access_status == "open_access_full_text"
    assert m.pdf_url and "PMC123456" in m.pdf_url
    assert len(m.authors) == 2
    assert m.abstract and "randomized" in m.abstract
    assert "openalex" in m.provider_ids and "crossref_doi" in m.provider_ids


def test_deduplicate_by_title_and_author_keeps_distinct_papers():
    a = NormalizedPaper(
        title="Neural Mechanisms of Sleep Consolidation in Humans",
        provider="openalex",
        publication_year=2023,
        authors=[NormalizedAuthor(full_name="Alice Chen", family_name="Chen", given_name="Alice")],
    )
    b = NormalizedPaper(
        title="Neural mechanisms of sleep consolidation in humans!",
        provider="europe_pmc",
        publication_year=2023,
        authors=[NormalizedAuthor(full_name="Alice Chen", family_name="Chen", given_name="Alice")],
        doi="10.1016/j.neuron.2023.01.002",
    )
    c = NormalizedPaper(
        title="Effects of Caffeine on Working Memory",
        provider="openalex",
        publication_year=2023,
        authors=[NormalizedAuthor(full_name="Bob Martin", family_name="Martin", given_name="Bob")],
    )

    merged = deduplicate_papers([a, b, c])
    assert len(merged) == 2
    assert any(m.doi == "10.1016/j.neuron.2023.01.002" for m in merged)
