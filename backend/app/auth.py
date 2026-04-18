from datetime import datetime, timedelta, timezone
from typing import Any
from uuid import uuid4

import jwt
from fastapi import Depends, Header, HTTPException

from .config import JWT_EXPIRES_SECONDS, JWT_REFRESH_EXPIRES_SECONDS, JWT_REFRESH_SECRET, JWT_SECRET
from .db import fetch_one


users_by_id: dict[str, dict[str, Any]] = {}
user_id_by_phone: dict[str, str] = {}


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def normalize_phone(phone_number: str) -> str:
    digits = "".join(ch for ch in phone_number if ch.isdigit())
    if len(digits) < 10:
        raise ValueError("Phone number must be at least 10 digits")
    if len(digits) == 10:
        return f"+91{digits}"
    if digits.startswith("91") and len(digits) == 12:
        return f"+{digits}"
    return f"+{digits}"


def user_from_db_row(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "phoneNumber": row.get("phone") or "",
        "name": row.get("name") or "Community Health Worker",
        "facility": row.get("village") or "",
        "region": row.get("district") or row.get("state") or "",
        "state": row.get("state") or "",
        "language": "en",
        "createdAt": row.get("created_at") or now_iso(),
        "lastLoginAt": now_iso(),
    }


def load_user_from_db(user_id: str | None = None, phone_number: str | None = None) -> dict[str, Any] | None:
    if not user_id and not phone_number:
        return None

    row: dict[str, Any] | None = None
    if user_id:
        row = fetch_one("SELECT * FROM asha_workers WHERE id = ?", [user_id])
    if not row and phone_number:
        row = fetch_one("SELECT * FROM asha_workers WHERE phone = ?", [phone_number])
    if not row:
        return None

    user = user_from_db_row(row)
    users_by_id[user["id"]] = user
    user_id_by_phone[user["phoneNumber"]] = user["id"]
    return user


def create_or_update_user(phone_number: str, data: dict[str, Any] | None = None) -> dict[str, Any]:
    data = data or {}
    user_id = user_id_by_phone.get(phone_number)
    if not user_id:
        loaded_user = load_user_from_db(phone_number=phone_number)
        if loaded_user:
            user_id = loaded_user["id"]

    if not user_id:
        user = {
            "id": str(uuid4()),
            "phoneNumber": phone_number,
            "name": data.get("name") or "Community Health Worker",
            "region": data.get("region") or "",
            "language": data.get("language") or "en",
            "createdAt": now_iso(),
            "lastLoginAt": now_iso(),
        }
        users_by_id[user["id"]] = user
        user_id_by_phone[phone_number] = user["id"]
        return user

    user = users_by_id[user_id]
    user["lastLoginAt"] = now_iso()
    for key in ("name", "region", "language", "facility", "state", "email", "experience", "specializations"):
        if key in data and data[key] is not None:
            user[key] = data[key]
    return user


def create_tokens(user: dict[str, Any]) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    payload = {
        "userId": user["id"],
        "phoneNumber": user["phoneNumber"],
        "iat": int(now.timestamp()),
    }
    access_payload = payload | {"exp": now + timedelta(seconds=JWT_EXPIRES_SECONDS)}
    refresh_payload = payload | {"exp": now + timedelta(seconds=JWT_REFRESH_EXPIRES_SECONDS)}
    return {
        "accessToken": jwt.encode(access_payload, JWT_SECRET, algorithm="HS256"),
        "refreshToken": jwt.encode(refresh_payload, JWT_REFRESH_SECRET, algorithm="HS256"),
        "expiresIn": JWT_EXPIRES_SECONDS,
    }


def verify_access_token(token: str) -> dict[str, Any] | None:
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
    except jwt.PyJWTError:
        return None


def require_user(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=401,
            detail={"success": False, "error": "Missing or invalid authorization header"},
        )
    payload = verify_access_token(authorization[7:])
    if not payload:
        raise HTTPException(
            status_code=401,
            detail={"success": False, "error": "Invalid or expired token"},
        )
    user_id = payload.get("userId")
    phone_number = payload.get("phoneNumber")
    user = users_by_id.get(user_id) if user_id else None
    if not user:
        user = load_user_from_db(user_id=user_id, phone_number=phone_number)
    if not user:
        raise HTTPException(status_code=401, detail={"success": False, "error": "User not found"})
    return user


CurrentUser = Depends(require_user)
