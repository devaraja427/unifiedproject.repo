"""Speech-to-text with faster-whisper / whisper, plus an explicit fallback."""
from __future__ import annotations

import io
import logging
import tempfile
import threading
from pathlib import Path

from app.core.config import get_settings

logger = logging.getLogger(__name__)

_lock = threading.Lock()
_model = None
_engine = "unavailable"
_load_error: str | None = None


def _load():
    global _model, _engine, _load_error
    if _model is not None or _engine != "unavailable":
        return
    settings = get_settings()
    try:
        from faster_whisper import WhisperModel

        _model = WhisperModel(settings.whisper_model, device="cpu", compute_type="int8")
        _engine = "faster-whisper"
        return
    except Exception as exc:  # noqa: BLE001
        _load_error = f"faster-whisper unavailable: {exc}"
    try:
        import whisper  # type: ignore

        _model = whisper.load_model(settings.whisper_model)
        _engine = "openai-whisper"
        return
    except Exception as exc:  # noqa: BLE001
        _load_error = f"whisper unavailable: {exc}"
    _engine = "unavailable"


def status() -> dict:
    with _lock:
        _load()
    return {
        "available": _engine != "unavailable",
        "engine": _engine,
        "detail": _load_error or "Whisper speech recognition is ready.",
    }


def transcribe(audio: bytes, language: str = "en") -> dict:
    """Transcribe an uploaded audio blob. Returns a structured result."""
    with _lock:
        _load()
        if _engine == "unavailable":
            return {
                "transcript": None,
                "language": language,
                "engine": "unavailable",
                "available": False,
                "detail": (
                    "No server-side Whisper runtime is installed. Use the browser speech "
                    "recognition fallback or type the question instead. "
                    f"({_load_error})"
                ),
            }
        suffix = ".webm"
        with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as handle:
            handle.write(audio)
            temp_path = Path(handle.name)
        try:
            if _engine == "faster-whisper":
                segments, info = _model.transcribe(
                    str(temp_path), language=None if language == "auto" else language, vad_filter=True
                )
                text = " ".join(seg.text.strip() for seg in segments).strip()
                detected = getattr(info, "language", language)
            else:
                result = _model.transcribe(str(temp_path), language=None if language == "auto" else language)
                text = (result.get("text") or "").strip()
                detected = result.get("language", language)
            return {
                "transcript": text or None,
                "language": detected or language,
                "engine": _engine,
                "available": True,
                "detail": "Transcribed on the server with Whisper.",
            }
        finally:
            temp_path.unlink(missing_ok=True)
