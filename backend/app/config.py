import os
from pathlib import Path

from dotenv import load_dotenv


ROOT_DIR = Path(__file__).resolve().parents[2]
load_dotenv(ROOT_DIR / ".env")
load_dotenv(ROOT_DIR / ".env.local")


def _to_bool(value: str | None, default: bool = False) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}

DATABASE_PATH = Path(os.getenv("DATABASE_PATH", str(ROOT_DIR / "app.db")))
UPLOADS_DIR = Path(os.getenv("UPLOADS_DIR", str(ROOT_DIR / "uploads")))

JWT_SECRET = os.getenv("JWT_SECRET", "your-secret-key-change-in-production")
JWT_REFRESH_SECRET = os.getenv(
    "JWT_REFRESH_SECRET", "your-refresh-secret-key-change-in-production"
)
JWT_EXPIRES_SECONDS = int(os.getenv("JWT_EXPIRES_SECONDS", "86400"))
JWT_REFRESH_EXPIRES_SECONDS = int(os.getenv("JWT_REFRESH_EXPIRES_SECONDS", "604800"))

CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:8080,http://127.0.0.1:8080,http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
]

TWILIO_ACCOUNT_SID = os.getenv("TWILIO_ACCOUNT_SID")
TWILIO_AUTH_TOKEN = os.getenv("TWILIO_AUTH_TOKEN")
TWILIO_VERIFY_SERVICE_ID = os.getenv("TWILIO_VERIFY_SERVICE_ID")

# OTP bypass settings for low-cost/dev workflows.
OTP_ALWAYS_ALLOW_CODE = os.getenv("OTP_ALWAYS_ALLOW_CODE", "")
OTP_BYPASS_SKIP_SEND = _to_bool(os.getenv("OTP_BYPASS_SKIP_SEND"), default=False)

GOOGLE_MAPS_API_KEY = os.getenv("GOOGLE_MAPS_API_KEY")
