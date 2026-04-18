from datetime import datetime, timedelta, timezone
from random import randint
from typing import Literal

from .config import TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_VERIFY_SERVICE_ID
from .config import OTP_ALWAYS_ALLOW_CODE, OTP_BYPASS_SKIP_SEND


OTP_EXPIRY_SECONDS = 10 * 60
MAX_ATTEMPTS = 5
otp_store: dict[str, dict[str, object]] = {}


def generate_otp() -> str:
    return str(randint(100000, 999999))


def _key(phone_number: str, otp: str) -> str:
    digits = "".join(ch for ch in phone_number if ch.isdigit())
    return f"{digits}:{otp}"


def _twilio_client():
    if not (TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN and TWILIO_VERIFY_SERVICE_ID):
        return None
    try:
        from twilio.rest import Client
    except Exception:
        return None
    return Client(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN)


def send_twilio_otp(phone_number: str) -> bool:
    client = _twilio_client()
    if not client:
        return False
    try:
        client.verify.v2.services(TWILIO_VERIFY_SERVICE_ID).verifications.create(
            to=phone_number,
            channel="sms",
        )
        return True
    except Exception as exc:
        print(f"[Twilio] Failed to send OTP: {exc}")
        return False


def verify_twilio_otp(phone_number: str, otp: str) -> bool:
    client = _twilio_client()
    if not client:
        return False
    try:
        result = client.verify.v2.services(TWILIO_VERIFY_SERVICE_ID).verification_checks.create(
            to=phone_number,
            code=otp,
        )
        return result.status == "approved"
    except Exception as exc:
        print(f"[Twilio] Failed to verify OTP: {exc}")
        return False


def create_otp(phone_number: str) -> dict[str, object]:
    bypass_code = OTP_ALWAYS_ALLOW_CODE.strip() if OTP_ALWAYS_ALLOW_CODE else ""
    if bypass_code and bypass_code.isdigit() and len(bypass_code) == 6:
        otp = bypass_code
    else:
        otp = generate_otp()

    expires_at = datetime.now(timezone.utc) + timedelta(seconds=OTP_EXPIRY_SECONDS)
    sent = False if OTP_BYPASS_SKIP_SEND and bypass_code else send_twilio_otp(phone_number)
    method: Literal["twilio", "dev"] = "twilio" if sent else "dev"

    otp_store[_key(phone_number, otp)] = {
        "otp": otp,
        "phoneNumber": phone_number,
        "expiresAt": expires_at,
        "attempts": 0,
    }

    if not sent:
        print("\n[OTP] DEV MODE")
        print(f"[OTP] Phone: {phone_number}")
        print(f"[OTP] Code:  {otp}")
        print(f"[OTP] Expires in: {OTP_EXPIRY_SECONDS}s\n")

    return {"otp": otp, "expiresIn": OTP_EXPIRY_SECONDS, "sent": sent, "method": method}


def verify_otp(phone_number: str, otp: str) -> bool:
    bypass_code = OTP_ALWAYS_ALLOW_CODE.strip() if OTP_ALWAYS_ALLOW_CODE else ""
    if bypass_code and otp == bypass_code:
        return True

    if verify_twilio_otp(phone_number, otp):
        otp_store.pop(_key(phone_number, otp), None)
        return True

    key = _key(phone_number, otp)
    record = otp_store.get(key)
    if not record:
        return False

    if datetime.now(timezone.utc) > record["expiresAt"]:
        otp_store.pop(key, None)
        return False

    attempts = int(record["attempts"])
    if attempts >= MAX_ATTEMPTS:
        otp_store.pop(key, None)
        return False

    record["attempts"] = attempts + 1
    if record["otp"] == otp:
        otp_store.pop(key, None)
        return True
    return False
