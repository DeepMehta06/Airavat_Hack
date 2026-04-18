from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path

import torch
import torch.nn as nn
from PIL import Image
from torchvision.models import mobilenet_v2

try:
    from utils.preprocess import assess_image_quality, preprocess_image
except ImportError:
    from ai_service.utils.preprocess import assess_image_quality, preprocess_image


CLASS_MAP = {
    0: "grade_1",
    1: "grade_2",
    2: "grade_3",
    3: "grade_4",
}


def _build_model(num_classes: int = 4) -> nn.Module:
    model = mobilenet_v2(weights=None)
    in_features = model.classifier[1].in_features
    model.classifier[1] = nn.Linear(in_features, num_classes)
    return model


def _default_model_path() -> Path:
    pillar4_root = Path(__file__).resolve().parents[2]
    return pillar4_root / "outputs" / "models" / "best_model.pth"


def _load_state_dict(model_path: Path, device: torch.device) -> dict:
    if not model_path.exists():
        raise ValueError(f"Model file not found: {model_path}")

    checkpoint = torch.load(model_path, map_location=device, weights_only=False)
    if isinstance(checkpoint, dict) and "model_state_dict" in checkpoint:
        return checkpoint["model_state_dict"]
    if isinstance(checkpoint, dict):
        return checkpoint

    raise ValueError("Invalid checkpoint format")


@lru_cache(maxsize=1)
def load_model() -> tuple[nn.Module, torch.device]:
    model_path_env = os.getenv("WOUND_MODEL_PATH", "").strip()
    model_path = Path(model_path_env) if model_path_env else _default_model_path()

    device = torch.device("cpu")
    model = _build_model(num_classes=4)
    state_dict = _load_state_dict(model_path, device)

    try:
        model.load_state_dict(state_dict)
    except Exception as exc:
        raise ValueError(f"Failed to load model weights: {exc}") from exc

    model.to(device)
    model.eval()
    return model, device


def _recommendation_for_severity(severity: str) -> str:
    if severity == "grade_4":
        return "Immediate hospital referral"
    if severity == "grade_3":
        return "Visit clinic within 24 hours"
    if severity == "grade_2":
        return "Clean and monitor daily"
    return "Low risk, basic care"


def predict(image: Image.Image) -> dict:
    if not isinstance(image, Image.Image):
        raise ValueError("Input must be a valid image")

    quality, valid = assess_image_quality(image)

    model, device = load_model()
    image_tensor = preprocess_image(image).unsqueeze(0).to(device)

    with torch.no_grad():
        logits = model(image_tensor)
        probabilities = torch.softmax(logits, dim=1)
        confidence_tensor, prediction_tensor = torch.max(probabilities, dim=1)

    prediction_idx = int(prediction_tensor.item())
    if prediction_idx not in CLASS_MAP:
        raise ValueError("Model predicted an unknown class")

    severity = CLASS_MAP[prediction_idx]
    confidence = float(confidence_tensor.item())
    confidence = max(0.0, min(1.0, confidence))

    recommendation = _recommendation_for_severity(severity)
    if not valid:
        recommendation = "Retake image with better lighting and focus"

    return {
        "type": "wound",
        "severity": severity,
        "confidence": confidence,
        "quality": quality,
        "valid": bool(valid),
        "recommendation": recommendation,
    }
