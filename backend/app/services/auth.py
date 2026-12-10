"""Authentication, password hashing, and JWT Bearer verification for AVENZA."""

from __future__ import annotations

import base64
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import json
import os

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User

TOKEN_EXPIRE_HOURS = 24
PBKDF2_ITERATIONS = 200_000
DEV_FALLBACK_SECRET = "avenza-dev-signing-secret-change-in-production"

security = HTTPBearer(auto_error=False)


def _get_secret_key() -> bytes:
    secret = os.getenv("AVENZA_SECRET_KEY", DEV_FALLBACK_SECRET)
    return secret.encode("utf-8")


def hash_password(password: str) -> str:
    """Hash password using PBKDF2-HMAC-SHA256 with a random 16-byte salt."""
    salt = os.urandom(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS
    )
    return f"{salt.hex()}${digest.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Verify plaintext password against stored PBKDF2 hash in constant time."""
    try:
        salt_hex, digest_hex = stored_hash.split("$", 1)
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(digest_hex)
    except ValueError:
        return False

    actual = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS
    )
    return hmac.compare_digest(actual, expected)


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def create_access_token(user: User) -> str:
    """Create a signed HS256 JWT access token for the authenticated user."""
    now = datetime.now(timezone.utc)
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "sub": str(user.id),
        "email": user.email,
        "role": user.role,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=TOKEN_EXPIRE_HOURS)).timestamp()),
    }
    header_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    payload_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    sig = hmac.new(_get_secret_key(), signing_input, hashlib.sha256).digest()
    return f"{header_b64}.{payload_b64}.{_b64url_encode(sig)}"


def decode_access_token(token: str) -> dict:
    """Verify signature and expiration of an HS256 JWT access token."""
    try:
        header_b64, payload_b64, sig_b64 = token.split(".")
        signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
        expected_sig = hmac.new(_get_secret_key(), signing_input, hashlib.sha256).digest()
        actual_sig = _b64url_decode(sig_b64)
        if not hmac.compare_digest(expected_sig, actual_sig):
            raise ValueError("Invalid token signature")
        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
        exp = int(payload.get("exp", 0))
        if datetime.now(timezone.utc).timestamp() > exp:
            raise ValueError("Token expired")
        return payload
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
    db: Session = Depends(get_db),
) -> User:
    """FastAPI dependency returning the authenticated active user."""
    if not credentials or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    payload = decode_access_token(credentials.credentials)
    user_id = int(payload.get("sub", 0))
    user = db.query(User).filter(User.id == user_id).first()
    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account not found or inactive.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    coordinator_facility_id(user)
    return user


ROLE_ADMIN = "Network Administrator"
ROLE_COORDINATOR = "Hospital Inventory Coordinator"
ROLE_PROCUREMENT = "Procurement Officer"
ROLE_PENDING = "Pending Approval"
ALL_MANAGED_ROLES = {ROLE_ADMIN, ROLE_COORDINATOR, ROLE_PROCUREMENT, ROLE_PENDING, "Analyst"}


def coordinator_facility_id(user: User, *allowed_facility_ids: int) -> int | None:
    """Return a coordinator's facility scope, rejecting absent or unrelated assignments."""
    if user.role != ROLE_COORDINATOR:
        return None
    facility_id = user.facility_id
    if facility_id is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="A hospital assignment is required for this account.",
        )
    if allowed_facility_ids and facility_id not in allowed_facility_ids:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hospital Inventory Coordinators can only access records involving their assigned hospital.",
        )
    return facility_id


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    """Restrict system & user administration to Network Administrators."""
    if current_user.role != ROLE_ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Network Administrator privileges required.",
        )
    return current_user


def require_transfer_responder(current_user: User = Depends(get_current_user)) -> User:
    """Allow Network Administrators or Hospital Inventory Coordinators to respond to transfers."""
    if current_user.role not in {ROLE_ADMIN, ROLE_COORDINATOR}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Network Administrator or Hospital Inventory Coordinator role required.",
        )
    return current_user


def require_procurement(current_user: User = Depends(get_current_user)) -> User:
    """Allow Network Administrators or Procurement Officers to confirm purchase orders."""
    if current_user.role not in {ROLE_ADMIN, ROLE_PROCUREMENT}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Procurement Officer or Network Administrator role required.",
        )
    return current_user


def require_inventory_manager(current_user: User = Depends(get_current_user)) -> User:
    """Allow Network Administrators or Hospital Inventory Coordinators to update inventory/consumption."""
    if current_user.role not in {ROLE_ADMIN, ROLE_COORDINATOR}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hospital Inventory Coordinator or Network Administrator role required.",
        )
    return current_user


def require_coordinator(current_user: User = Depends(get_current_user)) -> User:
    """Backward-compatible alias for transfer/inventory privileges."""
    return require_transfer_responder(current_user)
