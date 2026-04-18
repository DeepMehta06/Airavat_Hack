from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path

import torch
import torch.nn as nn
from PIL import Image
from torchvision import transforms
from torchvision.models import resnet18

SKIN_LABELS = ["nv", "mel", "bkl", "bcc", "akiec", "vasc", "df"]


def _build_model(num_classes: int = 7) -> nn.Module:
    model = resnet18(weights=None)
    in_features = model.fc.in_features
    model.fc = nn.Sequential(
        nn.Dropout(p=0.4),
        nn.Linear(in_features, num_classes),
    )
    return model


def _default_model_path() -> Path:
    workspace_root = Path(__file__).resolve().parents[3]
    return workspace_root / "pillar5" / "outputs" / "best_model.pth"


def _load_state_dict(model_path: Path, device: torch.device) -> dict:
    if not model_path.exists():
        raise ValueError(f"Skin model file not found: {model_path}")

    checkpoint = torch.load(model_path, map_location=device, weights_only=False)
    if isinstance(checkpoint, dict) and "model_state_dict" in checkpoint:
        return checkpoint["model_state_dict"]
    if isinstance(checkpoint, dict):
        return checkpoint

    raise ValueError("Invalid skin checkpoint format")


@lru_cache(maxsize=1)
def load_model() -> tuple[nn.Module, torch.device]:
    model_path_env = os.getenv("SKIN_MODEL_PATH", "").strip()
    model_path = Path(model_path_env) if model_path_env else _default_model_path()

    device = torch.device("cpu")
    model = _build_model(num_classes=len(SKIN_LABELS))
    state_dict = _load_state_dict(model_path, device)

    try:
        model.load_state_dict(state_dict)
    except Exception as exc:
        raise ValueError(f"Failed to load skin model weights: {exc}") from exc

    model.to(device)
    model.eval()
    return model, device


def _get_transform() -> transforms.Compose:
    return transforms.Compose(
        [
            transforms.Resize((224, 224)),
            transforms.ToTensor(),
            transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
        ]
    )


_TRANSFORM = _get_transform()


def _risk_for_prediction(pred: str) -> str:
    if pred == "mel":
        return "high"
    if pred in ["bcc", "akiec"]:
        return "medium"
    return "low"


def predict(image: Image.Image) -> dict:
    if not isinstance(image, Image.Image):
        raise ValueError("Input must be a valid image")

    image_rgb = image.convert("RGB")
    image_tensor = _TRANSFORM(image_rgb).unsqueeze(0)

    model, device = load_model()
    image_tensor = image_tensor.to(device)

    with torch.no_grad():
        logits = model(image_tensor)
        probabilities = torch.softmax(logits, dim=1)
        confidence_tensor, pred_tensor = torch.max(probabilities, dim=1)

    pred_idx = int(pred_tensor.item())
    if pred_idx < 0 or pred_idx >= len(SKIN_LABELS):
        raise ValueError("Skin model predicted an unknown class")

    pred_label = SKIN_LABELS[pred_idx]
    confidence = float(confidence_tensor.item())
    confidence = max(0.0, min(1.0, confidence))

    return {
        "type": "skin",
        "prediction": pred_label,
        "confidence": confidence,
        "risk": _risk_for_prediction(pred_label),
    }
