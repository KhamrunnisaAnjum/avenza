"""Authentication and Network Administrator user-management routes for AVENZA."""

from __future__ import annotations

import re

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Facility, User
from app.schemas import (
    AdminCreateUserRequest,
    AuthTokenResponse,
    LoginRequest,
    RegisterPendingResponse,
    RegisterRequest,
    UpdateUserRequest,
    UserResponse,
)
from app.services.auth import (
    ALL_MANAGED_ROLES,
    ROLE_ADMIN,
    ROLE_COORDINATOR,
    ROLE_PROCUREMENT,
    create_access_token,
    coordinator_facility_id,
    get_current_user,
    hash_password,
    require_admin,
    verify_password,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PUBLIC_REGISTRATION_ROLES = {ROLE_COORDINATOR, ROLE_PROCUREMENT}


def _serialize_user(user: User) -> UserResponse:
    return UserResponse(
        id=user.id,
        full_name=user.full_name,
        email=user.email,
        role=user.role,
        facility_id=user.facility_id,
        facility_name=user.facility_name,
        account_status=user.account_status,
        is_active=user.is_active,
        created_at=user.created_at,
    )


def _validate_password_strength(password: str) -> None:
    if len(password) < 8:
        raise HTTPException(
            status_code=400,
            detail="Password must be at least 8 characters long.",
        )
    if not any(ch.isalpha() for ch in password) or not any(ch.isdigit() for ch in password):
        raise HTTPException(
            status_code=400,
            detail="Password must include at least one letter and one number.",
        )


@router.get("/facilities")
def list_registration_facilities(db: Session = Depends(get_db)):
    """Public list of active hospitals for registration assignment."""
    facs = (
        db.query(Facility)
        .filter(Facility.is_active.is_(True))
        .order_by(Facility.id)
        .all()
    )
    return {
        "facilities": [
            {"id": f.id, "name": f.name, "location": f.location}
            for f in facs
        ]
    }


@router.post("/register", response_model=RegisterPendingResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)) -> RegisterPendingResponse:
    """Register a new Coordinator or Procurement Officer account in PENDING_APPROVAL status."""
    normalized_email = payload.email.strip().lower()
    if not EMAIL_REGEX.match(normalized_email):
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")

    if payload.password != payload.confirm_password:
        raise HTTPException(status_code=400, detail="Password and confirm password do not match.")

    _validate_password_strength(payload.password)

    requested_role = payload.role.strip()
    if requested_role == ROLE_ADMIN or requested_role not in PUBLIC_REGISTRATION_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                "Public registration is permitted only for Hospital Inventory Coordinator "
                "or Procurement Officer roles. Network Administrator cannot be self-assigned."
            ),
        )

    existing = db.query(User).filter(User.email == normalized_email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        )

    facility_id = None
    facility_name = payload.facility_name.strip()

    if requested_role == ROLE_COORDINATOR:
        if not payload.facility_id:
            raise HTTPException(
                status_code=400,
                detail="Please select an assigned hospital for Hospital Inventory Coordinator registration.",
            )
        fac = (
            db.query(Facility)
            .filter(Facility.id == payload.facility_id, Facility.is_active.is_(True))
            .first()
        )
        if not fac:
            raise HTTPException(status_code=404, detail="Selected hospital was not found or is inactive.")
        facility_id = fac.id
        facility_name = fac.name
    elif requested_role == ROLE_PROCUREMENT:
        if not facility_name:
            raise HTTPException(
                status_code=400,
                detail="Please enter an organization or network assignment for Procurement Officer registration.",
            )

    user = User(
        full_name=payload.full_name.strip(),
        email=normalized_email,
        role=requested_role,
        facility_id=facility_id,
        facility_name=facility_name,
        password_hash=hash_password(payload.password),
        account_status="PENDING_APPROVAL",
        is_active=False,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    return RegisterPendingResponse(
        status="PENDING_APPROVAL",
        message=(
            "Registration submitted successfully. Your account is awaiting Network Administrator "
            "approval before you can sign in."
        ),
        user=_serialize_user(user),
    )


@router.post("/login", response_model=AuthTokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> AuthTokenResponse:
    """Authenticate with email and password to receive a Bearer JWT."""
    normalized_email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == normalized_email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if user.account_status == "PENDING_APPROVAL":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account is awaiting Network Administrator approval.",
        )
    if user.account_status == "REJECTED":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your registration request was rejected by a Network Administrator.",
        )
    if not user.is_active or user.account_status != "ACTIVE":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is deactivated.",
        )

    coordinator_facility_id(user)
    token = create_access_token(user)
    return AuthTokenResponse(access_token=token, user=_serialize_user(user))


@router.get("/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)) -> UserResponse:
    """Return the currently authenticated user's profile."""
    return _serialize_user(current_user)


@router.get("/users")
def list_users(
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    """List all users including pending registrations (Network Administrator only)."""
    users = db.query(User).order_by(User.id.desc()).all()
    return {"users": [_serialize_user(u) for u in users]}


@router.post("/users", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def admin_create_user(
    payload: AdminCreateUserRequest,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> UserResponse:
    """Administrator-controlled user creation with immediate role and hospital assignment."""
    normalized_email = payload.email.strip().lower()
    if not EMAIL_REGEX.match(normalized_email):
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")

    if payload.role not in ALL_MANAGED_ROLES:
        raise HTTPException(status_code=400, detail=f"Invalid operational role '{payload.role}'.")

    existing = db.query(User).filter(User.email == normalized_email).first()
    if existing:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    facility_id = None
    facility_name = "Regional Network"
    if payload.role == ROLE_COORDINATOR:
        if not payload.facility_id:
            raise HTTPException(
                status_code=400,
                detail="Hospital Inventory Coordinators must be assigned to a hospital.",
            )
        fac = db.query(Facility).filter(Facility.id == payload.facility_id).first()
        if not fac:
            raise HTTPException(status_code=404, detail="Assigned hospital not found.")
        facility_id = fac.id
        facility_name = fac.name

    user = User(
        full_name=payload.full_name.strip(),
        email=normalized_email,
        role=payload.role,
        facility_id=facility_id,
        facility_name=facility_name,
        password_hash=hash_password(payload.password),
        account_status="ACTIVE",
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return _serialize_user(user)


@router.post("/users/{user_id}/approve", response_model=UserResponse)
def approve_user_registration(
    user_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
) -> UserResponse:
    """Approve a pending user registration (Network Administrator only)."""
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")

    target.account_status = "ACTIVE"
    target.is_active = True
    db.commit()
    db.refresh(target)
    return _serialize_user(target)


@router.post("/users/{user_id}/reject", response_model=UserResponse)
def reject_user_registration(
    user_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
) -> UserResponse:
    """Reject a pending user registration (Network Administrator only)."""
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")
    if target.id == admin.id:
        raise HTTPException(status_code=400, detail="Cannot reject your own admin account.")

    target.account_status = "REJECTED"
    target.is_active = False
    db.commit()
    db.refresh(target)
    return _serialize_user(target)


@router.patch("/users/{user_id}", response_model=UserResponse)
def update_user(
    user_id: int,
    payload: UpdateUserRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
) -> UserResponse:
    """Update a user's role, assigned hospital, or active status (Network Administrator only)."""
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")

    if payload.role is not None and payload.role not in ALL_MANAGED_ROLES:
        raise HTTPException(status_code=400, detail=f"Invalid role '{payload.role}'.")
    new_role = payload.role if payload.role is not None else target.role
    if new_role == ROLE_COORDINATOR and payload.facility_id is None and target.facility_id is None:
        raise HTTPException(status_code=400, detail="Assign a hospital to this coordinator.")
    target.role = new_role

    if payload.facility_id is not None:
        fac = db.query(Facility).filter(Facility.id == payload.facility_id).first()
        if not fac:
            raise HTTPException(status_code=404, detail="Assigned facility not found.")
        target.facility_id = fac.id
        target.facility_name = fac.name
    elif target.role != ROLE_COORDINATOR and payload.role is not None:
        target.facility_id = None
        target.facility_name = "Regional Network"

    if payload.is_active is not None:
        if target.id == admin.id and not payload.is_active:
            raise HTTPException(status_code=400, detail="Cannot deactivate your own admin account.")
        target.is_active = payload.is_active
        target.account_status = "ACTIVE" if payload.is_active else "INACTIVE"

    db.commit()
    db.refresh(target)
    return _serialize_user(target)
