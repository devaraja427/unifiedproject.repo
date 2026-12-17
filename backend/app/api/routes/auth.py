"""Authentication, registration and user administration."""
from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, Request, status
from sqlalchemy.exc import IntegrityError

from app.api.deps import AdminUser, CurrentUser, DbSession, client_ip
from app.core.config import get_settings
from app.core.security import create_access_token, hash_password, verify_password
from app.models import AuditLog, User
from app.schemas import (
    LoginRequest,
    RegisterRequest,
    RoleUpdate,
    TokenResponse,
    UserCreate,
    UserOut,
)

router = APIRouter(prefix="/auth", tags=["auth"])


def _token_response(user: User) -> TokenResponse:
    settings = get_settings()
    token = create_access_token(user.email, user.role, {"uid": user.id, "name": user.full_name})
    return TokenResponse(
        access_token=token,
        token_type="bearer",
        expires_in=settings.access_token_expire_minutes * 60,
        user=UserOut.model_validate(user),
    )


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: DbSession, request: Request) -> TokenResponse:
    """Self-service registration always creates a read-only viewer account."""
    user = User(
        email=payload.email.lower(),
        full_name=payload.full_name,
        hashed_password=hash_password(payload.password),
        role="viewer",
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    db.refresh(user)
    db.add(
        AuditLog(
            user_id=user.id,
            action="user.register",
            entity_type="user",
            entity_id=str(user.id),
            details={"role": user.role},
            ip_address=client_ip(request),
        )
    )
    db.commit()
    return _token_response(user)


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: DbSession, request: Request) -> TokenResponse:
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if user is None or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Incorrect email or password")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="This account is disabled")
    user.last_login_at = datetime.now(timezone.utc)
    db.add(
        AuditLog(
            user_id=user.id,
            action="user.login",
            entity_type="user",
            entity_id=str(user.id),
            ip_address=client_ip(request),
        )
    )
    db.commit()
    db.refresh(user)
    return _token_response(user)


@router.get("/me", response_model=UserOut)
def me(user: CurrentUser) -> UserOut:
    return UserOut.model_validate(user)


@router.get("/users", response_model=list[UserOut])
def list_users(db: DbSession, admin: AdminUser) -> list[UserOut]:
    return [UserOut.model_validate(u) for u in db.query(User).order_by(User.id).all()]


@router.post("/users", response_model=UserOut, status_code=201)
def create_user(payload: UserCreate, db: DbSession, admin: AdminUser) -> UserOut:
    user = User(
        email=payload.email.lower(),
        full_name=payload.full_name,
        hashed_password=hash_password(payload.password),
        role=payload.role,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    db.refresh(user)
    db.add(
        AuditLog(
            user_id=admin.id,
            action="user.create",
            entity_type="user",
            entity_id=str(user.id),
            details={"role": user.role, "email": user.email},
        )
    )
    db.commit()
    return UserOut.model_validate(user)


@router.patch("/users/{user_id}/role", response_model=UserOut)
def update_role(user_id: int, payload: RoleUpdate, db: DbSession, admin: AdminUser) -> UserOut:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    if user.id == admin.id and payload.role != "admin":
        raise HTTPException(status_code=400, detail="You cannot downgrade your own admin account")
    previous = user.role
    user.role = payload.role
    db.add(
        AuditLog(
            user_id=admin.id,
            action="user.role_update",
            entity_type="user",
            entity_id=str(user.id),
            details={"from": previous, "to": payload.role},
        )
    )
    db.commit()
    db.refresh(user)
    return UserOut.model_validate(user)


@router.patch("/users/{user_id}/status", response_model=UserOut)
def toggle_status(user_id: int, db: DbSession, admin: AdminUser) -> UserOut:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="User not found")
    if user.id == admin.id:
        raise HTTPException(status_code=400, detail="You cannot disable your own account")
    user.is_active = not user.is_active
    db.add(
        AuditLog(
            user_id=admin.id,
            action="user.status_update",
            entity_type="user",
            entity_id=str(user.id),
            details={"is_active": user.is_active},
        )
    )
    db.commit()
    db.refresh(user)
    return UserOut.model_validate(user)
