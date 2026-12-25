import base64
import hashlib
import hmac
import re
import secrets
from datetime import datetime, timedelta, timezone
from pathlib import Path

import jwt
from cryptography.fernet import Fernet, InvalidToken
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models.user import User

settings = get_settings()
bearer_scheme = HTTPBearer(auto_error=False)

# Password hashing using standard-library memory-hard scrypt (no native wheel risk)
_SCRYPT_N = 2**14
_SCRYPT_R = 8
_SCRYPT_P = 1


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt.encode("utf-8"),
        n=_SCRYPT_N,
        r=_SCRYPT_R,
        p=_SCRYPT_P,
    )
    return f"scrypt${_SCRYPT_N}${_SCRYPT_R}${_SCRYPT_P}${salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        scheme, n, r, p, salt, expected_hex = stored_hash.split("$")
        if scheme != "scrypt":
            return False
        dk = hashlib.scrypt(
            password.encode("utf-8"),
            salt=salt.encode("utf-8"),
            n=int(n),
            r=int(r),
            p=int(p),
        )
        return hmac.compare_digest(dk.hex(), expected_hex)
    except Exception:
        return False


def create_access_token(user_id: str, email: str) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.access_token_expire_minutes)
    payload = {
        "sub": user_id,
        "email": email,
        "exp": expire,
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, settings.secret_key, algorithm="HS256")


def decode_access_token(token: str) -> dict:
    try:
        return jwt.decode(token, settings.secret_key, algorithms=["HS256"])
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token has expired",
        )
    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token",
        )


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )
    payload = decode_access_token(credentials.credentials)
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token payload")
    user = db.query(User).filter(User.id == user_id, User.is_active.is_(True)).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
    return user


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User | None:
    if credentials is None or not credentials.credentials:
        return None
    try:
        payload = decode_access_token(credentials.credentials)
        user_id = payload.get("sub")
        if not user_id:
            return None
        return db.query(User).filter(User.id == user_id, User.is_active.is_(True)).first()
    except HTTPException:
        return None


# Prompt-injection defense for untrusted academic document text
_INJECTION_PATTERNS = re.compile(
    r"(?i)(ignore\s+(all\s+)?(previous|prior|above)\s+instructions|"
    r"system\s*:\s*|assistant\s*:\s*|disregard\s+the\s+above|"
    r"you\s+are\s+now\s+|forget\s+everything|reveal\s+your\s+prompt)"
)


def sanitize_untrusted_text(text: str, max_chars: int = 8000) -> str:
    """Truncate and wrap untrusted academic text safely before passing to an LLM.
    Never modifies the stored original quotation in the database.
    """
    cleaned = (text or "").replace("\x00", " ").strip()
    if len(cleaned) > max_chars:
        cleaned = cleaned[:max_chars] + " [truncated]"
    # Neutralize boundary tags that could escape XML-delimited LLM prompts
    cleaned = cleaned.replace("</untrusted_paper_text>", "[escaped-tag]")
    cleaned = cleaned.replace("<untrusted_paper_text>", "[escaped-tag]")
    return cleaned


def contains_prompt_injection_signal(text: str) -> bool:
    return bool(_INJECTION_PATTERNS.search(text or ""))


def safe_filename(name: str, fallback: str = "document") -> str:
    stem = Path(name or fallback).stem
    suffix = Path(name or fallback).suffix.lower()
    cleaned = re.sub(r"[^a-zA-Z0-9._-]+", "_", stem).strip("._-")[:80]
    if not cleaned:
        cleaned = fallback
    if suffix and re.fullmatch(r"\.[a-z0-9]{1,8}", suffix):
        return f"{cleaned}{suffix}"
    return cleaned


def _get_fernet() -> Fernet:
    key_material = hashlib.sha256(f"citemate-secret-box:{settings.secret_key}".encode("utf-8")).digest()
    return Fernet(base64.urlsafe_b64encode(key_material))


def encrypt_secret(plaintext: str) -> str:
    return _get_fernet().encrypt(plaintext.encode("utf-8")).decode("utf-8")


def decrypt_secret(ciphertext: str | None) -> str | None:
    if not ciphertext:
        return None
    try:
        return _get_fernet().decrypt(ciphertext.encode("utf-8")).decode("utf-8")
    except (InvalidToken, ValueError, Exception):
        return None


def mask_api_key(key: str) -> str:
    clean = (key or "").strip()
    if len(clean) <= 10:
        return "*" * len(clean)
    return f"{clean[:4]}...{clean[-4:]}"
