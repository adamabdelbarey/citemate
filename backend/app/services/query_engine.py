from __future__ import annotations

import re
from dataclasses import dataclass, field

from app.services.llm_client import LLMClient
from app.services.security import sanitize_untrusted_text

_STOPWORDS = {
    "the", "and", "for", "that", "this", "with", "from", "are", "was", "were", "have", "has", "had",
    "not", "but", "what", "when", "where", "which", "who", "whom", "how", "why", "can", "could",
    "will", "would", "shall", "should", "may", "might", "must", "into", "about", "after", "before",
    "between", "under", "over", "above", "below", "such", "more", "most", "less", "very", "than",
    "then", "also", "been", "being", "their", "there", "these", "those", "does", "did", "done",
    "its", "our", "your", "they", "them", "some", "many", "much", "each", "both", "only", "even",
    "study", "studies", "research", "paper", "papers", "show", "shows", "shown", "claim", "whether",
    "find", "sources", "evidence", "using", "based", "among", "during", "through", "within", "without",
}

_SYNONYM_MAP = {
    "sleep": ["sleep deprivation", "circadian"],
    "exercise": ["physical activity", "aerobic training"],
    "depression": ["depressive symptoms", "major depressive disorder"],
    "anxiety": ["anxiety symptoms", "generalized anxiety"],
    "memory": ["cognitive function", "recall"],
    "vaccine": ["vaccination", "immunization"],
    "cancer": ["malignancy", "oncology", "carcinoma"],
    "diabetes": ["type 2 diabetes", "glycemic control"],
    "climate": ["climate change", "global warming"],
    "coffee": ["caffeine", "coffee consumption"],
    "microplastics": ["nanoplastics", "plastic particles"],
    "social media": ["social networking", "digital media"],
    "antibiotic": ["antimicrobial", "antibiotic resistance"],
    "ai": ["artificial intelligence", "machine learning"],
    "llm": ["large language model", "foundation model"],
}


@dataclass
class AnalyzedClaim:
    original_claim: str
    concepts: list[str] = field(default_factory=list)
    entities: list[str] = field(default_factory=list)
    keywords: list[str] = field(default_factory=list)
    search_queries: list[str] = field(default_factory=list)
    ambiguities: list[str] = field(default_factory=list)
    method: str = "deterministic_heuristic"


def split_claims(raw_input: str, selected_statements: list[str] | None = None) -> list[str]:
    if selected_statements:
        cleaned = [s.strip() for s in selected_statements if s and s.strip()]
        if cleaned:
            return cleaned[:10]

    text = (raw_input or "").strip()
    if not text:
        return []

    # Respect explicit multi-line bullet/numbered claims when present
    lines = [re.sub(r"^\s*([-*•]|\d+[.)])\s*", "", ln).strip() for ln in text.splitlines()]
    non_empty = [ln for ln in lines if len(ln) >= 8]
    if len(non_empty) > 1 and len(non_empty) <= 8:
        return non_empty

    # Single claim / question / topic
    return [re.sub(r"\s+", " ", text)]


def extract_document_statements(text: str, max_statements: int = 60) -> list[str]:
    """Split uploaded document text into selectable candidate statements."""
    normalized = re.sub(r"\s+", " ", text or "").strip()
    if not normalized:
        return []
    raw_sentences = re.split(r"(?<=[.!?])\s+(?=[A-Z0-9])", normalized)
    statements: list[str] = []
    for sent in raw_sentences:
        s = sent.strip()
        if 35 <= len(s) <= 450:
            statements.append(s)
        if len(statements) >= max_statements:
            break
    return statements


def _deterministic_analyze(claim_text: str, intention: str) -> AnalyzedClaim:
    lower = claim_text.lower()
    tokens = re.findall(r"[a-zA-Z0-9][a-zA-Z0-9\-']{2,}", claim_text)
    keywords: list[str] = []
    seen: set[str] = set()
    for tok in tokens:
        t = tok.lower()
        if t in _STOPWORDS or t.isdigit() or t in seen:
            continue
        seen.add(t)
        keywords.append(tok)

    # Extract simple scientific entities (capitalized multi-word phrases or acronyms)
    entities = list(dict.fromkeys(re.findall(r"\b(?:[A-Z]{2,6}|[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+)\b", claim_text)))

    # Key concepts: top domain terms + detected bigrams
    concepts = keywords[:8]

    core_query = " ".join(keywords[:7]).strip() or claim_text[:120]
    queries: list[str] = [core_query]

    # Add synonym-expanded query if available
    expansions: list[str] = []
    for term, syns in _SYNONYM_MAP.items():
        if term in lower:
            expansions.extend(syns[:1])
    if expansions:
        alt_query = f"{' '.join(keywords[:5])} {' '.join(expansions[:2])}".strip()
        if alt_query != core_query:
            queries.append(alt_query)

    # Precision-focused query expansion for supporting evidence (no null/contradict bias)
    if intention == "question":
        queries.append(f"{' '.join(keywords[:6])} systematic review".strip())
    elif intention == "topic":
        queries.append(f"{' '.join(keywords[:6])} review".strip())
    else:
        queries.append(f"{' '.join(keywords[:6])} empirical evidence effect".strip())

    # Deduplicate while preserving order
    unique_queries: list[str] = []
    for q in queries:
        qn = q.strip()
        if qn and qn.lower() not in {x.lower() for x in unique_queries}:
            unique_queries.append(qn)

    ambiguities: list[str] = []
    if re.search(r"\b(always|never|proves|all|everyone|cures|causes)\b", lower):
        ambiguities.append("Claim uses strong absolute or causal phrasing; check population, dosage, and study design limits.")
    if len(keywords) < 3:
        ambiguities.append("Input is broad; results may cover multiple subtopics unless narrowed further.")

    return AnalyzedClaim(
        original_claim=claim_text,
        concepts=concepts,
        entities=entities[:8],
        keywords=keywords[:12],
        search_queries=unique_queries[:4],
        ambiguities=ambiguities,
        method="deterministic_heuristic",
    )


async def analyze_claim(claim_text: str, intention: str, llm: LLMClient | None = None) -> AnalyzedClaim:
    client = llm or LLMClient()
    if not client.is_available():
        return _deterministic_analyze(claim_text, intention)

    system_prompt = (
        "You are an academic research query planner. Do NOT alter the meaning of the user's claim. "
        "Extract scientific concepts, entities, keywords, potential ambiguities, and generate 3 to 4 "
        "diverse scholarly database search queries appropriate for the user's research intention. "
        "Respond strictly as JSON with keys: concepts (string[]), entities (string[]), "
        "keywords (string[]), search_queries (string[]), ambiguities (string[])."
    )
    safe_claim = sanitize_untrusted_text(claim_text, max_chars=1500)
    user_prompt = (
        f"Research intention: {intention}\n"
        f"User input (preserve meaning verbatim):\n{safe_claim}\n\n"
        "Generate highly specific technical/domain queries that retrieve papers directly supporting "
        "or closely substantiating this exact claim (avoid overly broad single-word queries)."
    )
    result = await client.complete_json(system_prompt=system_prompt, user_prompt=user_prompt, max_tokens=700)
    if not result:
        return _deterministic_analyze(claim_text, intention)

    queries = [str(q).strip() for q in (result.get("search_queries") or []) if str(q).strip()]
    if not queries:
        return _deterministic_analyze(claim_text, intention)

    return AnalyzedClaim(
        original_claim=claim_text,
        concepts=[str(x) for x in (result.get("concepts") or [])][:10],
        entities=[str(x) for x in (result.get("entities") or [])][:10],
        keywords=[str(x) for x in (result.get("keywords") or [])][:15],
        search_queries=queries[:4],
        ambiguities=[str(x) for x in (result.get("ambiguities") or [])][:5],
        method=f"llm:{client.active_provider}",
    )
