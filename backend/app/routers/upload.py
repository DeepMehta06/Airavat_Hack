import shutil
from pathlib import Path
from time import time
from uuid import uuid4

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from ..config import UPLOADS_DIR


router = APIRouter(prefix="/api/upload", tags=["upload"])

ALLOWED_CONTENT_TYPES = {
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/heic",
    "video/mp4",
}
MAX_FILE_SIZE = 10 * 1024 * 1024


@router.post("")
@router.post("/")
def upload_files(
    files: list[UploadFile] = File(...),
    patientId: str = Form(default="misc"),
    sessionId: str = Form(default="misc"),
):
    if not files:
        raise HTTPException(status_code=400, detail={"error": "No files uploaded"})
    if len(files) > 3:
        raise HTTPException(status_code=400, detail={"error": "Maximum 3 files allowed"})

    target_dir = UPLOADS_DIR / patientId / sessionId
    target_dir.mkdir(parents=True, exist_ok=True)

    urls: list[str] = []
    for file in files:
        if file.content_type not in ALLOWED_CONTENT_TYPES:
            raise HTTPException(status_code=400, detail={"error": "Unsupported file type"})

        suffix = Path(file.filename or "").suffix
        filename = f"{int(time() * 1000)}-{uuid4().hex}{suffix}"
        target = target_dir / filename

        with target.open("wb") as output:
            shutil.copyfileobj(file.file, output)

        if target.stat().st_size > MAX_FILE_SIZE:
            target.unlink(missing_ok=True)
            raise HTTPException(status_code=400, detail={"error": "File too large"})

        rel = target.relative_to(UPLOADS_DIR).as_posix()
        urls.append(f"/uploads/{rel}")

    return {"urls": urls}
