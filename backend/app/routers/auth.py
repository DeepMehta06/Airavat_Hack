from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from ..auth import create_or_update_user, create_tokens, normalize_phone, require_user
from ..db import execute
from ..otp import create_otp, verify_otp


router = APIRouter(prefix="/api/auth", tags=["auth"])


class OTPRequest(BaseModel):
    phoneNumber: str


class OTPVerifyRequest(BaseModel):
    phoneNumber: str
    otp: str
    name: str | None = None


def ensure_asha_worker(user: dict) -> None:
    execute(
        """
        INSERT INTO asha_workers
        (id, name, phone, village, district, state, password_hash)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          phone = excluded.phone,
          village = excluded.village,
          district = excluded.district,
          state = excluded.state
        """,
        [
            user["id"],
            user.get("name") or "Community Health Worker",
            user["phoneNumber"],
            user.get("village"),
            user.get("district"),
            user.get("state") or user.get("region"),
            "otp-auth",
        ],
    )


@router.post("/request-otp")
def request_otp(payload: OTPRequest):
    try:
        phone = normalize_phone(payload.phoneNumber)
    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail={"success": False, "message": "Invalid phone number", "error": str(exc)},
        ) from exc

    result = create_otp(phone)
    return {
        "success": True,
        "message": (
            "OTP sent to your phone number via SMS"
            if result["sent"]
            else "OTP generated (SMS not configured - check console for OTP)"
        ),
        "otpId": f"{phone}:{result['otp']}",
        "expiresIn": result["expiresIn"],
        "sent": result["sent"],
        "method": result["method"],
    }


@router.post("/verify-otp")
def verify_otp_handler(payload: OTPVerifyRequest):
    try:
        phone = normalize_phone(payload.phoneNumber)
    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail={"success": False, "message": "Invalid phone number", "error": str(exc)},
        ) from exc

    if not verify_otp(phone, payload.otp):
        raise HTTPException(
            status_code=401,
            detail={
                "success": False,
                "message": "Invalid or expired OTP",
                "error": "The OTP you entered is incorrect or has expired",
            },
        )

    name = payload.name.strip() if payload.name else None
    user_data = {"name": name} if name else {}
    user = create_or_update_user(phone, user_data)
    ensure_asha_worker(user)
    return {
        "success": True,
        "message": "Login successful",
        "user": user,
        "tokens": create_tokens(user),
    }


@router.get("/me")
def get_current_user(user: dict = Depends(require_user)):
    return {"success": True, "user": user}


@router.post("/logout")
def logout():
    return {"success": True, "message": "Logged out successfully"}
