"""AI chat endpoints backed by grounded data, RAG and Ollama/Qwen."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Query
from sqlalchemy.orm import Session

from app.ai import assistant
from app.api.deps import DbSession, ViewerUser
from app.models import ChatHistory
from app.schemas import ChatMessageOut, ChatRequest, ChatResponse, SourceRef
from app.services.risk import get_thresholds

router = APIRouter(prefix="/chat", tags=["chat"])


@router.post("", response_model=ChatResponse)
async def chat(payload: ChatRequest, db: DbSession, user: ViewerUser) -> ChatResponse:
    session_id = payload.session_id or f"chat-{uuid.uuid4().hex[:12]}"
    result = await assistant.answer(
        db,
        message=payload.message,
        language=payload.language,
        thresholds=get_thresholds(db),
    )
    db.add(
        ChatHistory(
            user_id=user.id,
            session_id=session_id,
            role="user",
            content=payload.message,
            language=payload.language,
        )
    )
    db.add(
        ChatHistory(
            user_id=user.id,
            session_id=session_id,
            role="assistant",
            content=result["answer"],
            language=payload.language,
            sources=result["sources"],
            mode=result["mode"],
        )
    )
    db.commit()
    return ChatResponse(
        session_id=session_id,
        answer=result["answer"],
        mode=result["mode"],
        model=result["model"],
        sources=[SourceRef(**s) for s in result["sources"]],
        language=result["language"],
        created_at=result["created_at"],
    )


@router.get("/history", response_model=list[ChatMessageOut])
def history(
    db: DbSession,
    user: ViewerUser,
    session_id: str | None = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
) -> list[ChatMessageOut]:
    query = db.query(ChatHistory).filter(ChatHistory.user_id == user.id)
    if session_id:
        query = query.filter(ChatHistory.session_id == session_id)
    rows = query.order_by(ChatHistory.created_at.desc(), ChatHistory.id.desc()).limit(limit).all()
    return [ChatMessageOut.model_validate(r) for r in reversed(rows)]


@router.get("/sessions")
def sessions(db: DbSession, user: ViewerUser) -> list[dict]:
    rows = (
        db.query(ChatHistory)
        .filter(ChatHistory.user_id == user.id)
        .order_by(ChatHistory.created_at.desc())
        .all()
    )
    seen: dict[str, dict] = {}
    for row in rows:
        if row.session_id not in seen:
            seen[row.session_id] = {
                "session_id": row.session_id,
                "last_message": row.content,
                "updated_at": row.created_at,
            }
    return list(seen.values())[:20]
