"""Minimal async Ollama client with availability probing."""
from __future__ import annotations

import httpx

from app.core.config import get_settings

try:  # LangChain is optional at runtime; the direct HTTP client is the fallback.
    from langchain_ollama import ChatOllama
except Exception:  # noqa: BLE001 - optional dependency
    ChatOllama = None


class OllamaUnavailable(RuntimeError):
    pass


class OllamaClient:
    def __init__(self, base_url: str | None = None, model: str | None = None, timeout: float | None = None):
        settings = get_settings()
        self.base_url = (base_url or settings.ollama_base_url).rstrip("/")
        self.model = model or settings.ollama_model
        self.timeout = timeout or settings.ollama_timeout

    async def status(self) -> dict:
        try:
            async with httpx.AsyncClient(timeout=3.0) as client:
                resp = await client.get(f"{self.base_url}/api/tags")
                resp.raise_for_status()
                models = [m.get("name", "") for m in resp.json().get("models", [])]
            present = any(m == self.model or m.startswith(f"{self.model}:") for m in models)
            return {
                "available": True,
                "model": self.model,
                "model_present": present,
                "models": models[:20],
                "base_url": self.base_url,
            }
        except Exception as exc:  # noqa: BLE001 - any transport error means unavailable
            return {
                "available": False,
                "model": self.model,
                "model_present": False,
                "models": [],
                "base_url": self.base_url,
                "error": str(exc),
            }

    async def generate(self, prompt: str, system: str | None = None) -> str:
        if ChatOllama is not None:
            try:
                llm = ChatOllama(
                    model=self.model,
                    base_url=self.base_url,
                    temperature=0.2,
                    num_predict=512,
                )
                messages: list[tuple[str, str]] = []
                if system:
                    messages.append(("system", system))
                messages.append(("human", prompt))
                result = await llm.ainvoke(messages)
                answer = (result.content or "").strip()
                if answer:
                    return answer
            except Exception:  # noqa: BLE001 - fall back to the direct API below
                pass

        payload = {
            "model": self.model,
            "prompt": prompt,
            "stream": False,
            "options": {"temperature": 0.2, "num_predict": 512},
        }
        if system:
            payload["system"] = system
        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                resp = await client.post(f"{self.base_url}/api/generate", json=payload)
                resp.raise_for_status()
                data = resp.json()
        except Exception as exc:  # noqa: BLE001
            raise OllamaUnavailable(str(exc)) from exc
        answer = (data.get("response") or "").strip()
        if not answer:
            raise OllamaUnavailable("Ollama returned an empty response")
        return answer


def get_ollama_client() -> OllamaClient:
    return OllamaClient()
