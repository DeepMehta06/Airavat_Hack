from __future__ import annotations

import io
from typing import Optional

from fastapi import FastAPI, File, Form, UploadFile
from PIL import Image, UnidentifiedImageError

try:
    from router import route
except ImportError:
    from ai_service.router import route


app = FastAPI(title="Rural Healthcare Intelligence Mesh (Lite)")


@app.post("/analyze")
async def analyze(
    image: UploadFile = File(...),
    mode: str = Form(...),
    symptoms: Optional[str] = Form(None),
):
    try:
        image_bytes = await image.read()
        if not image_bytes:
            raise ValueError("Empty image file")

        with Image.open(io.BytesIO(image_bytes)) as pil_image:
            image_rgb = pil_image.convert("RGB")

        return route(mode=mode, image=image_rgb, symptoms=symptoms)
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        return {"error": str(exc)}
    except Exception as exc:
        return {"error": str(exc)}
