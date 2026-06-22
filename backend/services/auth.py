import os
import hashlib
from datetime import datetime, timedelta
from typing import Optional
from pathlib import Path

from fastapi import HTTPException
import bcrypt
from jose import JWTError, jwt
from passlib.context import CryptContext
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def _required_env(name: str) -> str:
    value = os.getenv(name)
    if not value:
        raise RuntimeError(f"{name} must be set")
    return value


SECRET_KEY = _required_env("SECRET_KEY")
ADMIN_PASSWORD = _required_env("ADMIN_PASSWORD")
ANALYST_PASSWORD = _required_env("ANALYST_PASSWORD")

ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")
TOKEN_EXPIRE_MIN = int(os.getenv("TOKEN_EXPIRE_MIN", "30"))


def _as_hash(value: str) -> str:
    if value.startswith(("$2a$", "$2b$", "$2y$")):
        return value
    return bcrypt.hashpw(_bcrypt_secret(value).encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def _bcrypt_secret(value: str) -> str:
    encoded = value.encode("utf-8")
    if len(encoded) <= 72:
        return value
    return hashlib.sha256(encoded).hexdigest()


USERS = {
    "admin": {"password_hash": _as_hash(ADMIN_PASSWORD), "role": "admin"},
    "analyst": {"password_hash": _as_hash(ANALYST_PASSWORD), "role": "analyst"},
}


def verify_password(plain_password: str, password_hash: str) -> bool:
    return bcrypt.checkpw(_bcrypt_secret(plain_password).encode("utf-8"), password_hash.encode("utf-8"))


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    payload = data.copy()
    expires = datetime.utcnow() + (expires_delta or timedelta(minutes=TOKEN_EXPIRE_MIN))
    payload.update({"exp": expires})
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def decode_access_token(token: str) -> dict:
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    except JWTError as exc:
        raise HTTPException(status_code=401, detail="Invalid or expired token") from exc

    username = payload.get("sub")
    role = payload.get("role")
    if not username or role not in {"admin", "analyst"}:
        raise HTTPException(status_code=401, detail="Invalid token claims")
    if username not in USERS or USERS[username]["role"] != role:
        raise HTTPException(status_code=401, detail="Unknown user")
    return {"username": username, "role": role}


def authenticate_user(username: str, password: str) -> Optional[dict]:
    user = USERS.get(username)
    if not user or not verify_password(password, user["password_hash"]):
        return None
    return {"username": username, "role": user["role"]}
