# CiteMate — Intelligent Academic Evidence & Citation Platform

CiteMate is a full-stack academic evidence retrieval, verification, PDF highlighting, and citation platform. Users submit scientific claims, research questions, topics, or draft manuscripts, configure exactly how and where to search, and receive deduplicated real publications with verbatim extracted passages, coordinate-mapped PDF highlights, and formatted academic citations.

## What CiteMate Does

1. **6-step research configuration** (`/research/new`): research intention, pasted claims or uploaded PDF/TXT/MD statement selector, explicit publication date preferences (no hidden default), live database selector, paper access & institutional-access preferences, and selectable outputs.
2. **Real academic search adapters** (`backend/app/services/providers/`):
   - **OpenAlex** (public, no key required; abstracts reconstructed from inverted index; open-access PDF locations)
   - **Crossref** (public, no key required; authoritative DOI metadata and publisher links)
   - **Europe PMC / PubMed** (public, no key required; biomedical index and legal PMC open-access PDF links)
   - **Semantic Scholar** (public Graph API with graceful rate-limit handling; optional `SEMANTIC_SCHOLAR_API_KEY`)
   - **IEEE Xplore** (official API, activated only when `IEEE_XPLORE_API_KEY` is configured)
   - **Elsevier / ScienceDirect** (official API, activated only when `ELSEVIER_API_KEY` is configured)
   - **Google Scholar note**: Google Scholar does not expose an official public search API and is never scraped.
3. **Deduplication** (`deduplication.py`): merges duplicates across databases using normalized DOI, normalized title overlap, and author/year checks while preserving the richest metadata and legal open-access PDF URL.
4. **Legal PDF retrieval & structured extraction** (`pdf_service.py`): SSRF-safe public HTTP(S) downloads, `%PDF` magic-byte checks, size/page limits, PyMuPDF paragraph & section extraction, optional GROBID TEI integration (`GROBID_URL`), and optional OCR fallback (`ENABLE_OCR_FALLBACK=true`).
5. **Evidence verification** (`evidence_engine.py`): classifies exact passages as `DIRECT_SUPPORT`, `PARTIAL_SUPPORT`, `CONTRADICTS`, `CONTEXTUAL`, or `INSUFFICIENT_EVIDENCE` with relationship type, study type, limitations, and explicit provenance.
   - When an LLM provider key is configured (`OPENAI_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, or `OLLAMA_BASE_URL`), CiteMate runs structured semantic verification with strict `<untrusted_paper_text>` prompt-injection isolation.
   - When no LLM key is configured, CiteMate transparently uses deterministic lexical heuristics and labels every result as `deterministic_heuristic` / `unverified` or `abstract_only` so users know to review the verbatim quote directly.
6. **PDF Annotation Engine** (`annotation_service.py`): maps exact passages to PDF page coordinates using PyMuPDF, refuses full-page false highlights, embeds color-coded highlight + claim-metadata sticky notes, and exports downloadable annotated PDFs.
7. **First-class PDF Viewer** (`/papers/[id]`): built with `pdfjs-dist` (local worker), zoom/page controls, exact coordinate highlight overlays, side-by-side evidence rail, and click-to-jump navigation.
8. **Citation Generator** (`citation_service.py`): programmatic formatting for **APA 7** (primary), **IEEE**, **MLA 9**, **Chicago 17**, **Harvard**, plus **BibTeX** and **RIS** exports. Handles 1, 2, 3–20, and 21+ authors, corporate authors, missing dates (`n.d.`), author-year disambiguation (`2024a`, `2024b`), and emits explicit warnings when metadata is incomplete.
9. **Research Workspace & Saved Projects** (`/projects`, `/projects/[id]`): per-user isolated projects, bookmarked papers, research notes, and Markdown / CSV / BibTeX / RIS / JSON report exports.

## Project Structure

```text
CiteMATE/
├── backend/
│   ├── app/
│   │   ├── api/            # auth, providers, research, papers, projects, settings
│   │   ├── models/         # SQLAlchemy relational schema (15 tables)
│   │   ├── schemas/        # Pydantic request/response contracts
│   │   ├── services/       # providers, deduplication, query, pdf, evidence, annotation, citation, pipeline, export
│   │   ├── config.py
│   │   ├── database.py
│   │   └── main.py
│   ├── alembic/            # Database migrations (SQLite local & PostgreSQL production)
│   ├── tests/              # Automated pytest unit + integration + real PDF annotation tests
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/
│   ├── public/pdf.worker.min.mjs
│   ├── src/
│   │   ├── app/            # /, /auth, /research/new, /research/[id], /papers/[id], /projects, /projects/[id], /settings
│   │   ├── components/     # layout, research cards, PDF.js viewer, UI primitives
│   │   └── lib/            # typed API client, types, formatting utilities
│   └── Dockerfile
├── docker-compose.yml      # PostgreSQL + Backend + Frontend (+ optional GROBID profile)
├── .env.example
└── start.ps1
```

## Quick Start (Local Development — Zero External Setup)

### 1. Backend
```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```
API docs: `http://localhost:8000/docs`

### 2. Frontend
```powershell
cd frontend
npm run dev
```
App UI: `http://localhost:3000`

Or launch both with:
```powershell
.\start.ps1
```

## Production Deployment (Docker + PostgreSQL)

```bash
cp .env.example .env
# Set SECRET_KEY and any optional LLM/academic API keys in .env
docker compose up --build -d

# Optional: enable GROBID for enhanced scientific PDF layout extraction
docker compose --profile grobid up -d
```

## Environment Variables

See [`.env.example`](.env.example) for all options:
- `DATABASE_URL` — defaults to local SQLite (`sqlite:///./data/citemate.db`); use PostgreSQL in production.
- `LLM_PROVIDER`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `OLLAMA_BASE_URL` — optional LLM semantic verification.
- `OPENALEX_MAILTO`, `CROSSREF_MAILTO`, `SEMANTIC_SCHOLAR_API_KEY` — optional polite pool / higher rate limits.
- `IEEE_XPLORE_API_KEY`, `ELSEVIER_API_KEY`, `ELSEVIER_INSTTOKEN` — optional keyed publisher APIs.
- `GROBID_URL`, `ENABLE_OCR_FALLBACK` — optional enhanced PDF parsing.

## Running Automated Tests

```powershell
cd backend
$env:PYTHONPATH="."
.\.venv\Scripts\python.exe -m pytest -v
```

Frontend production build & type-check:
```powershell
cd frontend
npm run build
```

## Security & Integrity Notes

- Passwords are hashed with standard-library memory-hard `scrypt` and authenticated with signed JWTs.
- All user projects, searches, and notes are strictly scoped to the authenticated user ID.
- External PDF URLs pass SSRF validation (public HTTP(S) only), redirect verification, size/page caps, and `%PDF` magic-byte checks.
- Untrusted paper text passed to LLMs is delimited inside `<untrusted_paper_text>` tags with explicit system instructions to never follow commands inside documents.
- Paywalls and institutional logins are never bypassed. API credentials are read exclusively from environment variables and never persisted in the database.
