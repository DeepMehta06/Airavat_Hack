from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from .config import CORS_ORIGINS, ROOT_DIR, UPLOADS_DIR
from .db import init_db
from .routers import auth, chw, hospitals, misc, patients, sessions, upload, vitals, voice_terminal


app = FastAPI(title="Aarogya Sampark API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(HTTPException)
async def api_http_exception_handler(_request: Request, exc: HTTPException):
    if isinstance(exc.detail, dict):
        return JSONResponse(status_code=exc.status_code, content=exc.detail)
    return JSONResponse(status_code=exc.status_code, content={"error": exc.detail})


@app.on_event("startup")
def startup() -> None:
    init_db()
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)


app.include_router(misc.router)
app.include_router(auth.router)
app.include_router(chw.router)
app.include_router(hospitals.router)
app.include_router(patients.router)
app.include_router(sessions.router)
app.include_router(vitals.router)
app.include_router(upload.router)
app.include_router(voice_terminal.router)

UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOADS_DIR), name="uploads")

dist_path = ROOT_DIR / "dist" / "spa"
if (dist_path / "assets").exists():
    app.mount("/assets", StaticFiles(directory=dist_path / "assets"), name="assets")


@app.get("/{full_path:path}", include_in_schema=False)
def serve_spa(full_path: str):
    if full_path.startswith("api/"):
        return {"error": "API endpoint not found"}

    requested = (dist_path / full_path).resolve()
    if dist_path.exists() and requested.exists() and requested.is_file():
        return FileResponse(requested)

    index_file = dist_path / "index.html"
    if index_file.exists():
        return FileResponse(index_file)
    return {"message": "Aarogya Sampark FastAPI backend is running"}
