from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any


@dataclass
class AuthorInfo:
    full_name: str
    family_name: str | None = None
    given_name: str | None = None
    is_corporate: bool = False


@dataclass
class BibliographicRecord:
    title: str
    authors: list[AuthorInfo] = field(default_factory=list)
    year: int | None = None
    publication_date: str | None = None
    journal: str | None = None
    publisher: str | None = None
    volume: str | None = None
    issue: str | None = None
    pages: str | None = None
    doi: str | None = None
    source_url: str | None = None
    publication_type: str = "journal-article"
    year_suffix: str = ""  # e.g., "a", "b" for same author + same year disambiguation


@dataclass
class FormattedCitation:
    style: str
    parenthetical: str
    narrative: str
    reference_entry: str
    doi_url: str | None
    warnings: list[str]


def _initials(given: str | None, dotted: bool = True, spaced: bool = True) -> str:
    if not given:
        return ""
    parts = re.split(r"[\s]+", given.strip())
    out: list[str] = []
    for p in parts:
        if not p:
            continue
        if "-" in p:
            hy = [f"{s[0].upper()}." if dotted else s[0].upper() for s in p.split("-") if s]
            out.append("-".join(hy))
        else:
            out.append(f"{p[0].upper()}." if dotted else p[0].upper())
    return (" " if spaced else "").join(out)


def _author_surname(author: AuthorInfo) -> str:
    if author.is_corporate:
        return author.full_name.strip()
    if author.family_name:
        return author.family_name.strip()
    parts = author.full_name.strip().split()
    return parts[-1] if parts else "Unknown"


def _author_given(author: AuthorInfo) -> str | None:
    if author.is_corporate:
        return None
    if author.given_name:
        return author.given_name.strip()
    parts = author.full_name.strip().split()
    if len(parts) > 1:
        return " ".join(parts[:-1])
    return None


def _doi_url(doi: str | None) -> str | None:
    if not doi:
        return None
    clean = re.sub(r"^https?://(dx\.)?doi\.org/", "", doi.strip(), flags=re.IGNORECASE)
    return f"https://doi.org/{clean}" if clean else None


def _clean_title(title: str) -> str:
    return re.sub(r"\s+", " ", (title or "Untitled")).strip().rstrip(".")


def _collect_warnings(rec: BibliographicRecord) -> list[str]:
    warnings: list[str] = []
    if not rec.authors:
        warnings.append("Missing author information; title used in citation position.")
    if not rec.year:
        warnings.append("Missing publication year; marked as n.d. (no date).")
    if rec.publication_type == "journal-article":
        if not rec.journal:
            warnings.append("Missing journal name.")
        if not rec.volume:
            warnings.append("Missing volume number.")
        if not rec.pages:
            warnings.append("Missing page range or article number.")
    if not rec.doi and not rec.source_url:
        warnings.append("No DOI or persistent URL verified.")
    return warnings


def _format_apa7(rec: BibliographicRecord) -> FormattedCitation:
    warnings = _collect_warnings(rec)
    doi_link = _doi_url(rec.doi)
    year_str = f"{rec.year}{rec.year_suffix}" if rec.year else f"n.d.{rec.year_suffix}"
    title = _clean_title(rec.title)

    # In-text authors
    if not rec.authors:
        short_title = title if len(title) <= 45 else title[:42].rstrip() + "..."
        parenthetical = f'("{short_title}", {year_str})'
        narrative = f'"{short_title}" ({year_str})'
        ref_authors = f"{title}."
    else:
        n = len(rec.authors)
        if n == 1:
            s0 = _author_surname(rec.authors[0])
            parenthetical = f"({s0}, {year_str})"
            narrative = f"{s0} ({year_str})"
        elif n == 2:
            s0, s1 = _author_surname(rec.authors[0]), _author_surname(rec.authors[1])
            parenthetical = f"({s0} & {s1}, {year_str})"
            narrative = f"{s0} and {s1} ({year_str})"
        else:
            s0 = _author_surname(rec.authors[0])
            parenthetical = f"({s0} et al., {year_str})"
            narrative = f"{s0} et al. ({year_str})"

        # Reference list authors (APA 7: up to 20 authors; 21+ uses first 19 ... last)
        formatted_list: list[str] = []
        for a in rec.authors:
            if a.is_corporate:
                formatted_list.append(a.full_name.strip())
            else:
                fam = _author_surname(a)
                init = _initials(_author_given(a), dotted=True, spaced=True)
                formatted_list.append(f"{fam}, {init}" if init else fam)

        if len(formatted_list) == 1:
            ref_authors = formatted_list[0]
            if not ref_authors.endswith("."):
                ref_authors += "."
        elif len(formatted_list) == 2:
            ref_authors = f"{formatted_list[0]}, & {formatted_list[1]}"
            if not ref_authors.endswith("."):
                ref_authors += "."
        elif len(formatted_list) <= 20:
            ref_authors = ", ".join(formatted_list[:-1]) + f", & {formatted_list[-1]}"
            if not ref_authors.endswith("."):
                ref_authors += "."
        else:
            ref_authors = ", ".join(formatted_list[:19]) + f", . . . {formatted_list[-1]}"
            if not ref_authors.endswith("."):
                ref_authors += "."

    # Body by publication type
    locator = doi_link or rec.source_url or ""
    if not rec.authors:
        parts = [f"{title}. ({year_str})."]
    else:
        parts = [f"{ref_authors} ({year_str}). {title}."]

    if rec.publication_type == "book":
        if rec.publisher:
            parts.append(f"{rec.publisher}.")
    elif rec.publication_type == "report":
        if rec.publisher:
            parts.append(f"{rec.publisher}.")
    else:
        journal_bit = ""
        if rec.journal:
            journal_bit = f"*{rec.journal}*"
            if rec.volume:
                journal_bit += f", *{rec.volume}*"
                if rec.issue:
                    journal_bit += f"({rec.issue})"
            if rec.pages:
                journal_bit += f", {rec.pages}"
            journal_bit += "."
            parts.append(journal_bit)
        elif rec.publisher:
            parts.append(f"{rec.publisher}.")

    if locator:
        parts.append(locator)

    return FormattedCitation(
        style="apa7",
        parenthetical=parenthetical,
        narrative=narrative,
        reference_entry=" ".join(p for p in parts if p).strip(),
        doi_url=doi_link,
        warnings=warnings,
    )


def _format_ieee(rec: BibliographicRecord, ref_index: int = 1) -> FormattedCitation:
    warnings = _collect_warnings(rec)
    doi_link = _doi_url(rec.doi)
    title = _clean_title(rec.title)
    author_strs: list[str] = []
    for a in rec.authors:
        if a.is_corporate:
            author_strs.append(a.full_name.strip())
        else:
            init = _initials(_author_given(a), dotted=True, spaced=True)
            fam = _author_surname(a)
            author_strs.append(f"{init} {fam}".strip())

    if len(author_strs) > 6:
        authors_part = f"{author_strs[0]} et al."
    elif len(author_strs) == 2:
        authors_part = f"{author_strs[0]} and {author_strs[1]}"
    elif len(author_strs) > 2:
        authors_part = ", ".join(author_strs[:-1]) + f", and {author_strs[-1]}"
    elif author_strs:
        authors_part = author_strs[0]
    else:
        authors_part = ""

    segments: list[str] = []
    if authors_part:
        segments.append(f"{authors_part},")
    segments.append(f'"{title},"')
    if rec.journal:
        j = f"*{rec.journal}*"
        if rec.volume:
            j += f", vol. {rec.volume}"
        if rec.issue:
            j += f", no. {rec.issue}"
        if rec.pages:
            j += f", pp. {rec.pages}"
        if rec.year:
            j += f", {rec.year}"
        segments.append(j + ".")
    elif rec.publisher:
        segments.append(f"{rec.publisher}, {rec.year or 'n.d.'}.")
    else:
        segments.append(f"{rec.year or 'n.d.'}.")
    if rec.doi:
        segments.append(f"doi: {rec.doi}.")
    elif rec.source_url:
        segments.append(f"[Online]. Available: {rec.source_url}")

    lead_surname = _author_surname(rec.authors[0]) if rec.authors else title[:30]
    return FormattedCitation(
        style="ieee",
        parenthetical=f"[{ref_index}]",
        narrative=f"{lead_surname}{' et al.' if len(rec.authors) > 2 else ''} [{ref_index}]",
        reference_entry=f"[{ref_index}] " + " ".join(segments).strip(),
        doi_url=doi_link,
        warnings=warnings,
    )


def _format_mla(rec: BibliographicRecord) -> FormattedCitation:
    warnings = _collect_warnings(rec)
    doi_link = _doi_url(rec.doi)
    title = _clean_title(rec.title)

    if not rec.authors:
        parenthetical = f'("{title[:35]}")'
        narrative = f'"{title[:35]}"'
        ref_authors = ""
    elif len(rec.authors) == 1:
        s0 = _author_surname(rec.authors[0])
        g0 = _author_given(rec.authors[0])
        parenthetical = f"({s0})"
        narrative = s0
        ref_authors = f"{s0}, {g0}." if g0 else f"{s0}."
    elif len(rec.authors) == 2:
        s0, g0 = _author_surname(rec.authors[0]), _author_given(rec.authors[0])
        s1, g1 = _author_surname(rec.authors[1]), _author_given(rec.authors[1])
        parenthetical = f"({s0} and {s1})"
        narrative = f"{s0} and {s1}"
        first = f"{s0}, {g0}" if g0 else s0
        second = f"{g1} {s1}".strip() if g1 else s1
        ref_authors = f"{first}, and {second}."
    else:
        s0, g0 = _author_surname(rec.authors[0]), _author_given(rec.authors[0])
        parenthetical = f"({s0} et al.)"
        narrative = f"{s0} et al."
        ref_authors = f"{s0}, {g0}, et al." if g0 else f"{s0}, et al."

    parts = [p for p in [ref_authors, f'"{title}."'] if p]
    container_bits: list[str] = []
    if rec.journal:
        container_bits.append(f"*{rec.journal}*")
    if rec.volume:
        container_bits.append(f"vol. {rec.volume}")
    if rec.issue:
        container_bits.append(f"no. {rec.issue}")
    container_bits.append(str(rec.year) if rec.year else "n.d.")
    if rec.pages:
        container_bits.append(f"pp. {rec.pages}")
    parts.append(", ".join(container_bits) + ".")
    if doi_link:
        parts.append(f"{doi_link}.")
    elif rec.source_url:
        parts.append(f"{rec.source_url}.")

    return FormattedCitation(
        style="mla",
        parenthetical=parenthetical,
        narrative=narrative,
        reference_entry=" ".join(parts).strip(),
        doi_url=doi_link,
        warnings=warnings,
    )


def _format_chicago(rec: BibliographicRecord) -> FormattedCitation:
    warnings = _collect_warnings(rec)
    doi_link = _doi_url(rec.doi)
    title = _clean_title(rec.title)
    year_str = f"{rec.year}{rec.year_suffix}" if rec.year else "n.d."

    if not rec.authors:
        parenthetical = f'("{title[:35]}" {year_str})'
        narrative = f'"{title[:35]}" ({year_str})'
        ref_authors = ""
    elif len(rec.authors) == 1:
        s0, g0 = _author_surname(rec.authors[0]), _author_given(rec.authors[0])
        parenthetical = f"({s0} {year_str})"
        narrative = f"{s0} ({year_str})"
        ref_authors = f"{s0}, {g0}." if g0 else f"{s0}."
    elif len(rec.authors) <= 3:
        s_names = [_author_surname(a) for a in rec.authors]
        parenthetical = f"({', '.join(s_names[:-1])} and {s_names[-1]} {year_str})"
        narrative = f"{', '.join(s_names[:-1])} and {s_names[-1]} ({year_str})"
        first = f"{_author_surname(rec.authors[0])}, {_author_given(rec.authors[0]) or ''}".strip(", ")
        rest = [f"{_author_given(a) or ''} {_author_surname(a)}".strip() for a in rec.authors[1:]]
        ref_authors = f"{first}, {', '.join(rest[:-1] + ['and ' + rest[-1]])}." if len(rest) > 1 else f"{first}, and {rest[0]}."
    else:
        s0, g0 = _author_surname(rec.authors[0]), _author_given(rec.authors[0])
        parenthetical = f"({s0} et al. {year_str})"
        narrative = f"{s0} et al. ({year_str})"
        first = f"{s0}, {g0}" if g0 else s0
        rest = [f"{_author_given(a) or ''} {_author_surname(a)}".strip() for a in rec.authors[1:10]]
        ref_authors = f"{first}, {', '.join(rest)}."

    parts = [p for p in [ref_authors, f"{year_str}.", f'"{title}."'] if p]
    if rec.journal:
        j = f"*{rec.journal}*"
        if rec.volume:
            j += f" {rec.volume}"
        if rec.issue:
            j += f", no. {rec.issue}"
        if rec.pages:
            j += f": {rec.pages}"
        parts.append(j + ".")
    elif rec.publisher:
        parts.append(f"{rec.publisher}.")
    if doi_link:
        parts.append(f"{doi_link}.")
    elif rec.source_url:
        parts.append(f"{rec.source_url}.")

    return FormattedCitation(
        style="chicago",
        parenthetical=parenthetical,
        narrative=narrative,
        reference_entry=" ".join(parts).strip(),
        doi_url=doi_link,
        warnings=warnings,
    )


def _format_harvard(rec: BibliographicRecord) -> FormattedCitation:
    warnings = _collect_warnings(rec)
    doi_link = _doi_url(rec.doi)
    title = _clean_title(rec.title)
    year_str = f"{rec.year}{rec.year_suffix}" if rec.year else "n.d."

    if not rec.authors:
        parenthetical = f"({title[:35]}, {year_str})"
        narrative = f"{title[:35]} ({year_str})"
        ref_authors = ""
    elif len(rec.authors) == 1:
        s0 = _author_surname(rec.authors[0])
        init = _initials(_author_given(rec.authors[0]), dotted=True, spaced=False)
        parenthetical = f"({s0}, {year_str})"
        narrative = f"{s0} ({year_str})"
        ref_authors = f"{s0}, {init}" if init else s0
    elif len(rec.authors) == 2:
        s0, s1 = _author_surname(rec.authors[0]), _author_surname(rec.authors[1])
        parenthetical = f"({s0} and {s1}, {year_str})"
        narrative = f"{s0} and {s1} ({year_str})"
        fmt = [f"{_author_surname(a)}, {_initials(_author_given(a), True, False)}".strip(", ") for a in rec.authors]
        ref_authors = f"{fmt[0]} and {fmt[1]}"
    else:
        s0 = _author_surname(rec.authors[0])
        parenthetical = f"({s0} et al., {year_str})"
        narrative = f"{s0} et al. ({year_str})"
        fmt = [f"{_author_surname(a)}, {_initials(_author_given(a), True, False)}".strip(", ") for a in rec.authors]
        ref_authors = ", ".join(fmt[:-1]) + f" and {fmt[-1]}"

    parts = [p for p in [ref_authors, f"({year_str})", f"'{title}',"] if p]
    if rec.journal:
        j = f"*{rec.journal}*"
        if rec.volume:
            j += f", {rec.volume}"
        if rec.issue:
            j += f"({rec.issue})"
        if rec.pages:
            j += f", pp. {rec.pages}"
        parts.append(j + ".")
    elif rec.publisher:
        parts.append(f"{rec.publisher}.")
    if doi_link:
        parts.append(f"doi: {rec.doi}.")
    elif rec.source_url:
        parts.append(f"Available at: {rec.source_url}.")

    return FormattedCitation(
        style="harvard",
        parenthetical=parenthetical,
        narrative=narrative,
        reference_entry=" ".join(parts).strip(),
        doi_url=doi_link,
        warnings=warnings,
    )


def format_citation(rec: BibliographicRecord, style: str = "apa7", ref_index: int = 1) -> FormattedCitation:
    st = (style or "apa7").lower().strip()
    if st == "apa7":
        return _format_apa7(rec)
    if st == "ieee":
        return _format_ieee(rec, ref_index=ref_index)
    if st == "mla":
        return _format_mla(rec)
    if st == "chicago":
        return _format_chicago(rec)
    if st == "harvard":
        return _format_harvard(rec)
    return _format_apa7(rec)


def assign_year_suffixes(records: list[tuple[str, BibliographicRecord]]) -> dict[str, str]:
    """Assign APA 7 'a', 'b', 'c' suffixes when the exact same lead author & year appear multiple times."""
    groups: dict[tuple[str, int | None], list[str]] = {}
    for key, rec in records:
        if not rec.year:
            continue
        lead = _author_surname(rec.authors[0]).lower() if rec.authors else _clean_title(rec.title).lower()[:30]
        group_key = (lead, rec.year)
        groups.setdefault(group_key, []).append(key)

    suffixes: dict[str, str] = {}
    for _, ids in groups.items():
        if len(ids) > 1:
            for idx, item_id in enumerate(ids):
                suffixes[item_id] = chr(ord("a") + (idx % 26))
    return suffixes


def format_bibtex(rec: BibliographicRecord, cite_key: str | None = None) -> str:
    lead = re.sub(r"[^a-zA-Z]", "", _author_surname(rec.authors[0])) if rec.authors else "ref"
    year = str(rec.year) if rec.year else "nd"
    key = cite_key or f"{lead.lower()}{year}"
    entry_type = {
        "book": "book",
        "proceedings-article": "inproceedings",
        "report": "techreport",
    }.get(rec.publication_type, "article")

    lines = [f"@{entry_type}{{{key},"]
    lines.append(f"  title = {{{_clean_title(rec.title)}}},")
    if rec.authors:
        author_val = " and ".join(a.full_name for a in rec.authors)
        lines.append(f"  author = {{{author_val}}},")
    if rec.year:
        lines.append(f"  year = {{{rec.year}}},")
    if rec.journal:
        field_name = "booktitle" if entry_type == "inproceedings" else "journal"
        lines.append(f"  {field_name} = {{{rec.journal}}},")
    if rec.volume:
        lines.append(f"  volume = {{{rec.volume}}},")
    if rec.issue:
        lines.append(f"  number = {{{rec.issue}}},")
    if rec.pages:
        lines.append(f"  pages = {{{rec.pages}}},")
    if rec.publisher:
        lines.append(f"  publisher = {{{rec.publisher}}},")
    if rec.doi:
        lines.append(f"  doi = {{{rec.doi}}},")
    if rec.source_url:
        lines.append(f"  url = {{{rec.source_url}}},")
    lines.append("}")
    return "\n".join(lines)


def format_ris(rec: BibliographicRecord) -> str:
    ty = {
        "book": "BOOK",
        "proceedings-article": "CONF",
        "report": "RPRT",
    }.get(rec.publication_type, "JOUR")
    lines = [f"TY  - {ty}", f"TI  - {_clean_title(rec.title)}"]
    for a in rec.authors:
        if a.is_corporate:
            lines.append(f"AU  - {a.full_name}")
        else:
            fam = _author_surname(a)
            giv = _author_given(a)
            lines.append(f"AU  - {fam}, {giv}" if giv else f"AU  - {fam}")
    if rec.year:
        lines.append(f"PY  - {rec.year}")
    if rec.journal:
        lines.append(f"JO  - {rec.journal}")
    if rec.volume:
        lines.append(f"VL  - {rec.volume}")
    if rec.issue:
        lines.append(f"IS  - {rec.issue}")
    if rec.pages:
        if "-" in rec.pages:
            sp, ep = rec.pages.split("-", 1)
            lines.append(f"SP  - {sp.strip()}")
            lines.append(f"EP  - {ep.strip()}")
        else:
            lines.append(f"SP  - {rec.pages}")
    if rec.publisher:
        lines.append(f"PB  - {rec.publisher}")
    if rec.doi:
        lines.append(f"DO  - {rec.doi}")
    if rec.source_url:
        lines.append(f"UR  - {rec.source_url}")
    lines.append("ER  - ")
    return "\n".join(lines)
