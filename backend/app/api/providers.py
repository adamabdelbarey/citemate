from fastapi import APIRouter

from app.config import get_settings
from app.services.llm_client import LLMClient
from app.services.providers.registry import GOOGLE_SCHOLAR_NOTICE, get_all_providers

router = APIRouter(prefix="/api/providers", tags=["providers"])


@router.get("")
def list_providers():
    settings = get_settings()
    llm = LLMClient()
    providers = [p.get_status() for p in get_all_providers()]
    return {
        "providers": providers,
        "google_scholar": GOOGLE_SCHOLAR_NOTICE,
        "llm": {
            "configured": llm.is_available(),
            "provider": llm.active_provider,
            "model": llm.active_model,
            "mode_label": (
                f"LLM semantic verification ({llm.active_provider})"
                if llm.is_available()
                else "Deterministic lexical analysis (set OPENAI_API_KEY, GEMINI_API_KEY, ANTHROPIC_API_KEY, or OLLAMA_BASE_URL to enable LLM verification)"
            ),
        },
        "pdf_processing": {
            "pymupdf": True,
            "grobid_configured": bool(settings.grobid_url),
            "ocr_fallback_enabled": settings.enable_ocr_fallback,
        },
    }
