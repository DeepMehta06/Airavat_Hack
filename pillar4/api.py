import io
import os
from typing import Optional

import cv2
import numpy as np
import torch
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from PIL import Image, UnidentifiedImageError

from db import (
    analyze_progression,
    estimate_infection_risk,
    get_patient_history,
    init_db,
    save_record,
)
from image_quality import check_image_quality
from inference import (
    adjust_confidence,
    compute_overall_risk,
    generate_chw_steps,
    get_clinical_decision,
    load_trained_model,
    run_inference_from_pil,
    should_escalate,
    categorize_confidence,
    generate_trust_warning,
    build_dfu_response,
)


app = FastAPI()
MODEL_PATH = os.getenv("DFU_MODEL_PATH", "outputs/models/best_model.pth")

model: Optional[torch.nn.Module] = None
device: Optional[torch.device] = None
model_load_error: Optional[str] = None


@app.on_event("startup")
def startup_event() -> None:
    global model, device, model_load_error
    init_db()
    try:
        model, device = load_trained_model(MODEL_PATH)
        model_load_error = None
    except Exception as exc:
        model = None
        device = None
        model_load_error = str(exc)


@app.post("/dfu/analyze")
async def analyze_dfu(
    image: UploadFile = File(...),
    patient_id: str = Form(...),
):
    global model, device, model_load_error

    if model is None or device is None:
        raise HTTPException(status_code=503, detail=model_load_error or "Model not loaded")

    try:
        image_bytes = await image.read()
        pil_image = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    except (UnidentifiedImageError, OSError, ValueError):
        return build_dfu_response(
            valid=False,
            reject_reason="Invalid image format"
        )

    image_array = cv2.cvtColor(np.array(pil_image), cv2.COLOR_RGB2BGR)
    quality = check_image_quality(image_array)

    is_very_bad = False
    gray = cv2.cvtColor(image_array, cv2.COLOR_BGR2GRAY)
    lap_var = cv2.Laplacian(gray, cv2.CV_64F).var()
    mean_val = gray.mean()
    std_val = gray.std()

    if not quality["valid"]:
        if lap_var < 50.0 or mean_val < 20.0 or std_val < 15.0:
            is_very_bad = True

    if is_very_bad:
        reason = "Image quality check failed"
        if lap_var < 50.0:
            reason = "Image too blurry"
        elif mean_val < 20.0:
            reason = "Image too dark"
        elif std_val < 15.0:
            reason = "Low contrast detected"
        return build_dfu_response(
            valid=False,
            reject_reason=reason
        )

    result = run_inference_from_pil(model, device, pil_image, quality=quality)

    grade = int(result["grade"])
    raw_confidence = float(result["confidence"])

    confidence = adjust_confidence(raw_confidence, quality)
    confidence = max(0.0, min(1.0, confidence))

    confidence_level = categorize_confidence(confidence)
    trust_warning = generate_trust_warning(confidence_level, quality)

    clinical_decision = get_clinical_decision(grade, confidence)
    infection_risk = estimate_infection_risk(grade, confidence)

    save_record(patient_id=patient_id, grade=grade, confidence=confidence)
    history = get_patient_history(patient_id)

    progression_result = analyze_progression(history)
    progression = progression_result["progression"]

    overall_risk_data = compute_overall_risk(grade, infection_risk, progression, confidence_level)
    overall_risk_val = overall_risk_data["overall_risk"]
    uncertainty_impact = overall_risk_data["uncertainty_impact"]

    chw_steps = generate_chw_steps(grade, infection_risk, overall_risk_val)
    escalate = should_escalate(overall_risk_val)

    timestamp = history[-1]["timestamp"] if history else ""

    return build_dfu_response(
        valid=True,
        timestamp=timestamp,
        grade=grade,
        confidence=confidence,
        clinical_risk_level=clinical_decision["risk_level"],
        infection_risk=infection_risk,
        progression=progression,
        overall_risk=overall_risk_val,
        chw_steps=chw_steps,
        escalation=escalate,
        confidence_level=confidence_level,
        trust_warning=trust_warning or "",
        uncertainty_impact=uncertainty_impact
    )
