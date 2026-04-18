from datetime import datetime, timezone

from fastapi import APIRouter, Depends

from ..auth import create_or_update_user, require_user
from ..db import execute


router = APIRouter(prefix="/api/chw", tags=["chw"])


def profile_from_user(user: dict) -> dict:
    now = datetime.now(timezone.utc).isoformat()
    return {
        "id": user["id"],
        "phone": user.get("phoneNumber", ""),
        "name": user.get("name") or "Community Health Worker",
        "email": user.get("email"),
        "facility": user.get("facility", ""),
        "region": user.get("region", ""),
        "state": user.get("state", ""),
        "experience": user.get("experience", 0),
        "specializations": user.get("specializations", []),
        "createdAt": user.get("createdAt", now),
        "updatedAt": user.get("updatedAt", now),
    }


def persist_worker(user: dict) -> None:
    execute(
        """
        INSERT INTO asha_workers (id, name, phone, village, district, state, password_hash)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          village = excluded.village,
          district = excluded.district,
          state = excluded.state
        """,
        [
            user["id"],
            user.get("name") or "Community Health Worker",
            user.get("phoneNumber") or f"local:{user['id']}",
            user.get("facility"),
            user.get("region"),
            user.get("state"),
            "otp-auth",
        ],
    )


@router.post("/profile")
def create_profile(data: dict, user: dict = Depends(require_user)):
    user.update(data)
    user["updatedAt"] = datetime.now(timezone.utc).isoformat()
    create_or_update_user(user["phoneNumber"], user)
    persist_worker(user)
    return {"success": True, "data": profile_from_user(user)}


@router.patch("/profile")
def update_profile(data: dict, user: dict = Depends(require_user)):
    user.update(data)
    user["updatedAt"] = datetime.now(timezone.utc).isoformat()
    create_or_update_user(user["phoneNumber"], user)
    persist_worker(user)
    return {"success": True, "data": profile_from_user(user)}
