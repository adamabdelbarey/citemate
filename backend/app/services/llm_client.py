from __future__ import annotations

import json
import logging
import re
from typing import Any

import httpx

from app.config import get_settings

logger = logging.getLogger(__name__)


def _extract_json_block(raw: str) -> dict[str, Any] | None:
    if not raw:
        return None
    text = raw.strip()
    # Strip markdown fences if present
    fenced = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", text, flags=re.DOTALL)
    if fenced:
        text = fenced.group(1)
    try:
        parsed = json.loads(text)
        return parsed if isinstance(parsed, dict) else None
    except json.JSONDecodeError:
        start = text.find("{")
        end = text.rfind("}")
        if start != -1 and end > start:
            try:
                parsed = json.loads(text[start : end + 1])
                return parsed if isinstance(parsed, dict) else None
            except json.JSONDecodeError:
                return None
    return None


class LLMClient:
    """Provider-independent LLM client supporting OpenAI, Gemini, Anthropic, and Ollama."""

    def __init__(self, *, gemini_api_key: str | None = None) -> None:
        self.settings = get_settings()
        self._override_gemini_key = (gemini_api_key or "").strip() or None

    @property
    def effective_gemini_key(self) -> str:
        return self._override_gemini_key or self.settings.gemini_api_key

    @property
    def active_provider(self) -> str | None:
        if self._override_gemini_key:
            return "gemini"
        return self.settings.active_llm_provider

    @property
    def active_model(self) -> str | None:
        provider = self.active_provider
        if provider == "openai":
            return self.settings.openai_model
        if provider == "gemini":
            return self.settings.gemini_model
        if provider == "anthropic":
            return self.settings.anthropic_model
        if provider == "ollama":
            return self.settings.ollama_model
        return None

    def is_available(self) -> bool:
        return self.active_provider is not None

    async def complete_json(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        temperature: float = 0.1,
        max_tokens: int = 1200,
    ) -> dict[str, Any] | None:
        provider = self.active_provider
        if not provider:
            return None
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                if provider == "openai":
                    return await self._openai(client, system_prompt, user_prompt, temperature, max_tokens)
                if provider == "gemini":
                    return await self._gemini(client, system_prompt, user_prompt, temperature, max_tokens)
                if provider == "anthropic":
                    return await self._anthropic(client, system_prompt, user_prompt, temperature, max_tokens)
                if provider == "ollama":
                    return await self._ollama(client, system_prompt, user_prompt, temperature)
        except Exception as exc:
            logger.warning("LLM provider %s failed: %s", provider, exc)
            return None
        return None

    async def _openai(
        self,
        client: httpx.AsyncClient,
        system_prompt: str,
        user_prompt: str,
        temperature: float,
        max_tokens: int,
    ) -> dict[str, Any] | None:
        resp = await client.post(
            "https://api.openai.com/v1/chat/completions",
            headers={"Authorization": f"Bearer {self.settings.openai_api_key}"},
            json={
                "model": self.settings.openai_model,
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                "temperature": temperature,
                "max_tokens": max_tokens,
                "response_format": {"type": "json_object"},
            },
        )
        if resp.status_code != 200:
            logger.warning("OpenAI returned HTTP %s", resp.status_code)
            return None
        data = resp.json()
        content = data["choices"][0]["message"]["content"]
        return _extract_json_block(content)

    async def _gemini(
        self,
        client: httpx.AsyncClient,
        system_prompt: str,
        user_prompt: str,
        temperature: float,
        max_tokens: int,
    ) -> dict[str, Any] | None:
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{self.settings.gemini_model}:generateContent"
        )
        resp = await client.post(
            url,
            params={"key": self.effective_gemini_key},
            json={
                "system_instruction": {"parts": [{"text": system_prompt}]},
                "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
                "generationConfig": {
                    "temperature": temperature,
                    "maxOutputTokens": max_tokens,
                    "responseMimeType": "application/json",
                },
            },
        )
        if resp.status_code != 200:
            logger.warning("Gemini returned HTTP %s", resp.status_code)
            return None
        data = resp.json()
        content = data["candidates"][0]["content"]["parts"][0]["text"]
        return _extract_json_block(content)

    async def _anthropic(
        self,
        client: httpx.AsyncClient,
        system_prompt: str,
        user_prompt: str,
        temperature: float,
        max_tokens: int,
    ) -> dict[str, Any] | None:
        resp = await client.post(
            "https://api.anthropic.com/v1/messages",
            headers={
                "x-api-key": self.settings.anthropic_api_key,
                "anthropic-version": "2023-06-01",
                "content-type": "application/json",
            },
            json={
                "model": self.settings.anthropic_model,
                "system": system_prompt,
                "messages": [{"role": "user", "content": user_prompt}],
                "temperature": temperature,
                "max_tokens": max_tokens,
            },
        )
        if resp.status_code != 200:
            logger.warning("Anthropic returned HTTP %s", resp.status_code)
            return None
        data = resp.json()
        content = data["content"][0]["text"]
        return _extract_json_block(content)

    async def _ollama(
        self,
        client: httpx.AsyncClient,
        system_prompt: str,
        user_prompt: str,
        temperature: float,
    ) -> dict[str, Any] | None:
        base = self.settings.ollama_base_url.rstrip("/")
        resp = await client.post(
            f"{base}/api/chat",
            json={
                "model": self.settings.ollama_model,
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                "format": "json",
                "stream": False,
                "options": {"temperature": temperature},
            },
        )
        if resp.status_code != 200:
            logger.warning("Ollama returned HTTP %s", resp.status_code)
            return None
        data = resp.json()
        content = (data.get("message") or {}).get("content", "")
        return _extract_json_block(content)


async def validate_gemini_key(api_key: str) -> tuple[bool, str | None]:
    """Validate a user-provided Gemini API key against the public models endpoint."""
    key = (api_key or "").strip()
    if len(key) < 16:
        return False, "Key looks too short. Paste a valid Google AI Studio Gemini API key."
    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.get(
                "https://generativelanguage.googleapis.com/v1beta/models",
                params={"key": key, "pageSize": 1},
            )
            if resp.status_code == 200:
                return True, None
            if resp.status_code in (400, 401, 403):
                return False, "Gemini rejected this API key. Check that it is copied correctly and enabled for the Gemini API."
            return False, f"Could not verify key right now (HTTP {resp.status_code})."
    except httpx.HTTPError as exc:
        return False, f"Network error verifying key: {exc}"
