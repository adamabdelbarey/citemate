from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.auth import _to_user_response
from app.config import get_settings
from app.database import get_db
from app.models.user import User
from app.schemas.api import SaveGeminiKeyRequest, UpdateSettingsRequest, UserResponse
from app.services.llm_client import LLMClient, validate_gemini_key
from app.services.providers.registry import get_all_providers
from app.services.security import decrypt_secret, encrypt_secret, get_current_user, mask_api_key

router = APIRouter(prefix="/api/settings", tags=["settings"])


@router.get("")
def get_settings_info(current_user: User = Depends(get_current_user)):
    settings = get_settings()
    user_gemini = decrypt_secret(current_user.encrypted_gemini_key) if current_user.encrypted_gemini_key else None
    llm = LLMClient(gemini_api_key=user_gemini)
    return {
        "user": _to_user_response(current_user),
        "environment": {
            "database_backend": "postgresql" if "postgres" in settings.resolved_database_url else "sqlite",
            "llm_configured": llm.is_available(),
            "llm_provider": llm.active_provider,
            "llm_model": llm.active_model,
            "server_gemini_configured": bool(settings.gemini_api_key),
            "user_gemini_configured": bool(current_user.encrypted_gemini_key),
            "grobid_configured": bool(settings.grobid_url),
            "ocr_fallback_enabled": settings.enable_ocr_fallback,
            "providers": [p.get_status() for p in get_all_providers()],
        },
    }


@router.patch("", response_model=UserResponse)
def update_settings(
    payload: UpdateSettingsRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()
    if payload.institution is not None:
        current_user.institution = payload.institution.strip() or None
    if payload.has_institutional_access is not None:
        current_user.has_institutional_access = payload.has_institutional_access
    if payload.default_citation_style is not None:
        current_user.default_citation_style = payload.default_citation_style
    if payload.preferred_theme is not None:
        current_user.preferred_theme = payload.preferred_theme
    db.commit()
    db.refresh(current_user)
    return _to_user_response(current_user)


@router.post("/gemini-key", response_model=UserResponse)
async def save_gemini_key(
    payload: SaveGeminiKeyRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    clean_key = payload.api_key.strip()
    if payload.validate_live:
        ok, err = await validate_gemini_key(clean_key)
        if not ok:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=err or "Invalid Gemini API key.")

    current_user.encrypted_gemini_key = encrypt_secret(clean_key)
    current_user.gemini_key_hint = mask_api_key(clean_key)
    current_user.gemini_onboarding_done = True
    db.commit()
    db.refresh(current_user)
    return _to_user_response(current_user)


@router.delete("/gemini-key", response_model=UserResponse)
def delete_gemini_key(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    current_user.encrypted_gemini_key = None
    current_user.gemini_key_hint = None
    db.commit()
    db.refresh(current_user)
    return _to_user_response(current_user)


@router.post("/onboarding-complete", response_model=UserResponse)
def mark_onboarding_complete(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    current_user.gemini_onboarding_done = True
    db.commit()
    db.refresh(current_user)
    return _to_user_response(current_user)
