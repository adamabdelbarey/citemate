from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "CiteMate"
    environment: str = "development"
    secret_key: str = "dev-only-change-in-production-citemate-secret-key-987654321"
    access_token_expire_minutes: int = 10080  # 7 days
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    database_url: str = "sqlite:///./data/citemate.db"

    storage_dir: str = "./data"
    max_upload_mb: int = 25
    max_pdf_download_mb: int = 40
    max_pdf_pages: int = 200

    # LLM configuration
    llm_provider: str = "auto"
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    anthropic_api_key: str = ""
    anthropic_model: str = "claude-3-5-sonnet-latest"
    ollama_base_url: str = ""
    ollama_model: str = "llama3.1"

    # Academic provider settings
    openalex_mailto: str = ""
    crossref_mailto: str = ""
    semantic_scholar_api_key: str = ""
    ieee_xplore_api_key: str = ""
    elsevier_api_key: str = ""
    elsevier_insttoken: str = ""

    # Document processing
    grobid_url: str = ""
    enable_ocr_fallback: bool = False

    # HTTP settings
    http_timeout_seconds: float = 20.0
    user_agent: str = "CiteMate/1.0 (Academic Evidence Research Platform)"

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def storage_path(self) -> Path:
        base = Path(self.storage_dir)
        if not base.is_absolute():
            # Anchor relative path at repo root (parent of backend/) when running from backend/
            repo_root = Path(__file__).resolve().parents[2]
            base = (repo_root / self.storage_dir).resolve()
        base.mkdir(parents=True, exist_ok=True)
        (base / "pdfs").mkdir(parents=True, exist_ok=True)
        (base / "annotated").mkdir(parents=True, exist_ok=True)
        (base / "uploads").mkdir(parents=True, exist_ok=True)
        return base

    @property
    def resolved_database_url(self) -> str:
        if self.database_url.startswith("sqlite:///./"):
            rel = self.database_url.replace("sqlite:///./", "", 1)
            repo_root = Path(__file__).resolve().parents[2]
            target = (repo_root / rel).resolve()
            target.parent.mkdir(parents=True, exist_ok=True)
            return f"sqlite:///{target.as_posix()}"
        return self.database_url

    @property
    def active_llm_provider(self) -> str | None:
        pref = (self.llm_provider or "auto").lower().strip()
        if pref == "none":
            return None
        if pref == "openai":
            return "openai" if self.openai_api_key else None
        if pref == "gemini":
            return "gemini" if self.gemini_api_key else None
        if pref == "anthropic":
            return "anthropic" if self.anthropic_api_key else None
        if pref == "ollama":
            return "ollama" if self.ollama_base_url else None
        # auto mode
        if self.openai_api_key:
            return "openai"
        if self.gemini_api_key:
            return "gemini"
        if self.anthropic_api_key:
            return "anthropic"
        if self.ollama_base_url:
            return "ollama"
        return None


@lru_cache
def get_settings() -> Settings:
    return Settings()
