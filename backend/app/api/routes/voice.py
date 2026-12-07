"""Multilingual voice endpoints: Whisper transcription + status."""
from __future__ import annotations

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from starlette.concurrency import run_in_threadpool

from app.ai import voice
from app.api.deps import ViewerUser
from app.schemas import TranscribeResponse

router = APIRouter(prefix="/voice", tags=["voice"])

MAX_BYTES = 15 * 1024 * 1024
ALLOWED_TYPES = {"audio/webm", "audio/wav", "audio/x-wav", "audio/mpeg", "audio/mp4", "audio/ogg", "video/webm"}


@router.get("/status")
def voice_status(user: ViewerUser) -> dict:
    return voice.status()


@router.post("/transcribe", response_model=TranscribeResponse)
async def transcribe(
    user: ViewerUser,
    file: UploadFile = File(...),
    language: str = Form(default="en"),
) -> TranscribeResponse:
    if language not in {"en", "hi", "kn", "auto"}:
        raise HTTPException(status_code=422, detail="language must be en, hi, kn or auto")
    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(status_code=415, detail=f"Unsupported audio type: {file.content_type}")
    audio = await file.read()
    if not audio:
        raise HTTPException(status_code=422, detail="Empty audio upload")
    if len(audio) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="Audio file exceeds 15 MB")
    result = await run_in_threadpool(voice.transcribe, audio, language)
    return TranscribeResponse(**result)
