from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, EmailStr, Field


# --- Auth ---
class RegisterRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=200)
    password: str = Field(min_length=8, max_length=128)
    institution: str | None = Field(default=None, max_length=255)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserResponse(BaseModel):
    id: str
    email: str
    full_name: str
    institution: str | None = None
    has_institutional_access: bool = False
    default_citation_style: str = "apa7"
    preferred_theme: str = "system"
    has_gemini_key: bool = False
    gemini_key_hint: str | None = None
    gemini_onboarding_done: bool = False
    created_at: datetime


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class UpdateSettingsRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=200)
    institution: str | None = Field(default=None, max_length=255)
    has_institutional_access: bool | None = None
    default_citation_style: Literal["apa7", "ieee", "mla", "chicago", "harvard"] | None = None
    preferred_theme: Literal["light", "dark", "system"] | None = None


class SaveGeminiKeyRequest(BaseModel):
    api_key: str = Field(min_length=10, max_length=256)
    validate_live: bool = True


# --- Research Configuration & Launch ---
IntentionType = Literal["support", "verify", "contradict", "both", "topic", "question"]
DateModeType = Literal["any", "custom", "recent"]
DatabaseModeType = Literal["all", "specific"]
AccessFilterType = Literal["open_only", "paid_ok", "both"]
InstitutionalAccessType = Literal["yes", "no", "no_preference"]


class CreateResearchRequest(BaseModel):
    title: str | None = Field(default=None, max_length=255)
    project_id: str | None = None
    intention: IntentionType
    raw_input: str = Field(min_length=4, max_length=15000)
    selected_statements: list[str] | None = None
    uploaded_filename: str | None = None

    date_mode: DateModeType = "any"
    date_from: str | None = None
    date_to: str | None = None

    database_mode: DatabaseModeType = "all"
    selected_databases: list[str] = Field(default_factory=list)

    access_filter: AccessFilterType = "both"
    institutional_access: InstitutionalAccessType = "no_preference"

    output_preferences: list[str] = Field(default_factory=lambda: [
        "highlighted_pdfs",
        "exact_passages",
        "in_text_citations",
        "apa7_references",
        "evidence_summaries",
    ])
    citation_styles: list[str] = Field(default_factory=lambda: ["apa7", "ieee", "mla", "chicago", "harvard"])
    max_papers_per_provider: int = Field(default=10, ge=4, le=25)
    max_pdfs_to_analyze: int = Field(default=6, ge=0, le=12)


class ResearchStatusResponse(BaseModel):
    id: str
    title: str
    status: str
    progress_percent: int
    progress_stage: str
    progress_log: list[dict[str, Any]]
    provider_statuses: dict[str, Any]
    total_raw_results: int
    total_deduplicated: int
    total_verified_pdfs: int
    verification_method: str
    error_message: str | None = None


# --- Projects & Workspace ---
class CreateProjectRequest(BaseModel):
    title: str = Field(min_length=2, max_length=255)
    description: str | None = Field(default=None, max_length=2000)


class SavePaperToProjectRequest(BaseModel):
    paper_id: str
    query_id: str | None = None
    notes: str | None = None


class CreateNoteRequest(BaseModel):
    title: str | None = Field(default=None, max_length=255)
    content: str = Field(min_length=1, max_length=10000)
    paper_id: str | None = None
