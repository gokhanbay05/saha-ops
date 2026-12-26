from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.audit import log_audit
from app.auth import create_access_token, get_current_user, hash_password, verify_password
from app.database import get_db
from app.models import User
from app.schemas import (
    ForgotPasswordRequest,
    LoginRequest,
    LoginResponse,
    ProfileUpdateRequest,
    UserOut,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _serialize_user(user: User) -> UserOut:
    return UserOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        title=user.title,
        role=user.role,
        region_id=user.region_id,
        region_name=user.region.name if user.region else None,
        branch_id=user.branch_id,
        branch_name=user.branch.short_name if user.branch else None,
    )


@router.post("/login", response_model=LoginResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email, User.is_active.is_(True)).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="E-posta veya şifre hatalı.",
        )

    token = create_access_token(user)
    return LoginResponse(access_token=token, user=_serialize_user(user))


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return _serialize_user(current_user)


@router.put("/profile", response_model=LoginResponse)
def update_profile(
    payload: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.id == current_user.id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Kullanıcı bulunamadı.")

    changed_fields: list[str] = []
    if payload.full_name is not None and payload.full_name.strip() and payload.full_name.strip() != user.full_name:
        user.full_name = payload.full_name.strip()
        changed_fields.append("ad soyad")

    if payload.email is not None and payload.email.strip():
        new_email = payload.email.strip().lower()
        if new_email != user.email:
            exists = db.query(User).filter(User.email == new_email, User.id != user.id).first()
            if exists:
                raise HTTPException(status_code=400, detail="Bu e-posta adresi başka bir hesapta kayıtlı.")
            user.email = new_email
            changed_fields.append("e-posta")

    pw_changed = False
    if payload.new_password:
        if not payload.current_password or not verify_password(payload.current_password, user.password_hash):
            raise HTTPException(status_code=400, detail="Mevcut şifreniz doğrulanamadı.")
        user.password_hash = hash_password(payload.new_password)
        pw_changed = True
        changed_fields.append("şifre")

    if changed_fields:
        log_audit(
            db,
            category="security",
            action="password_changed" if pw_changed else "profile_updated",
            summary=f"{user.full_name} hesap bilgilerini güncelledi ({', '.join(changed_fields)}).",
            actor=user,
            target_label=user.email,
            detail={"fields": changed_fields},
        )

    db.commit()
    db.refresh(user)
    token = create_access_token(user)
    return LoginResponse(access_token=token, user=_serialize_user(user))


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    # Always return a safe, non-enumerating confirmation message
    email = payload.email.strip().lower()
    matched = db.query(User).filter(User.email == email).first()
    if matched:
        log_audit(
            db,
            category="security",
            action="password_reset_requested",
            summary=f"{matched.full_name} ({email}) için şifre sıfırlama talebi oluşturuldu.",
            actor=matched,
            target_label=email,
        )
        db.commit()
    return {
        "message": (
            f"{email} adresi için şifre sıfırlama talebi alındı. "
            "Sistem yöneticiniz onayladığında sıfırlama bağlantısı e-posta adresinize iletilecektir."
        )
    }
