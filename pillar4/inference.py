import argparse
import json
from pathlib import Path
from typing import Any, Dict, Optional, Tuple

import cv2
import numpy as np
import torch
from PIL import Image

from dataset import get_default_transform
from image_quality import check_image_quality
from model import create_model


def categorize_confidence(confidence: float) -> str:
    if confidence >= 0.75:
        return "HIGH"
    if confidence >= 0.6:
        return "MEDIUM"
    return "LOW"


def generate_trust_warning(confidence_level: str, quality: dict) -> str | None:
    warning = None
    if confidence_level == "LOW":
        warning = "Low model confidence. Verify manually or retake image."
    elif confidence_level == "MEDIUM":
        warning = "Moderate confidence. Monitor closely."

    imperfections = any(
        quality.get(k) for k in ["is_blurry", "is_dark", "is_low_contrast"]
    )
    if imperfections:
        q_msg = "Image quality may affect accuracy."
        if warning:
            warning += " " + q_msg
        else:
            warning = q_msg

    return warning


def compute_overall_risk(grade: int, infection_risk: str, progression: str, confidence_level: str = "HIGH") -> dict:
    if grade == 3:
        calculated_risk = "CRITICAL"
    else:
        reasons = []
        if infection_risk == "HIGH":
            reasons.append("high infection risk")
        if "WORSEN" in progression:
            reasons.append("worsening progression")

        calculated_risk = "LOW"
        if reasons:
            calculated_risk = "HIGH"
        elif grade == 2 or infection_risk == "MEDIUM":
            calculated_risk = "MEDIUM"

    if confidence_level == "LOW":
        impact = "HIGH"
    elif confidence_level == "MEDIUM":
        impact = "MEDIUM"
    else:
        impact = "NONE"

    return {
        "overall_risk": calculated_risk,
        "uncertainty_impact": impact
    }


def generate_chw_steps(grade: int, infection_risk: str, overall_risk: str) -> list:
    steps = []
    if grade == 0:
        steps.extend([
            "Clean area with saline",
            "Keep foot dry",
            "Monitor daily"
        ])
    elif grade == 1:
        steps.extend([
            "Clean wound",
            "Apply sterile dressing",
            "Avoid pressure"
        ])
    elif grade == 2:
        steps.extend([
            "Clean + dressing",
            "Use antibiotic ointment",
            "Schedule visit within 3 days"
        ])
    elif grade == 3:
        steps.extend([
            "DO NOT delay",
            "Refer to hospital immediately",
            "Keep wound covered"
        ])

    if infection_risk == "HIGH":
        steps.append("Watch for pus, swelling, fever")
        steps.append("Urgent medical review needed")

    return steps


def should_escalate(overall_risk: str) -> bool:
    return overall_risk in ("CRITICAL", "HIGH")


def get_clinical_decision(grade: int, confidence: float) -> dict:
    """Return clinical risk, action, and escalation decision from grade/confidence."""
    _RISK_ORDER = ["LOW", "MEDIUM", "HIGH", "CRITICAL"]

    if grade == 0:
        risk_level = "LOW"
        action = "Basic home care. Monitor condition."
        escalation = False
    elif grade == 1:
        risk_level = "MEDIUM"
        action = "Monitor regularly. Follow hygiene protocol."
        escalation = False
    elif grade == 2:
        risk_level = "HIGH"
        action = "Schedule follow-up visit within 3 days."
        escalation = False
    elif grade == 3:
        risk_level = "CRITICAL"
        action = "Immediate hospital referral required."
        escalation = True
    else:
        raise ValueError("grade must be between 0 and 3")

    return {
        "risk_level": risk_level,
        "action": action,
        "escalation": escalation,
    }


def build_dfu_response(
    valid: bool,
    timestamp: str = "",
    grade: int = 0,
    confidence: float = 0.0,
    clinical_risk_level: str = "LOW",
    infection_risk: str = "LOW",
    progression: str = "UNKNOWN",
    overall_risk: str = "LOW",
    chw_steps: list = None,
    escalation: bool = False,
    confidence_level: str = "HIGH",
    trust_warning: str = "",
    uncertainty_impact: str = "NONE",
    reject_reason: str = None
) -> dict:
    hooks = {
        "voice_input_supported": False,
        "multilingual_output_supported": False,
        "sync_ready": True
    }

    if not valid:
        return {
            "agent": "dfu",
            "timestamp": timestamp,
            "valid": False,
            "message": "RETAKE IMAGE",
            "reason": reject_reason,
            "hooks": hooks
        }

    if confidence_level == "LOW":
        uncertainty_action = "RETAKE"
    elif confidence_level == "MEDIUM":
        uncertainty_action = "VERIFY"
    else:
        uncertainty_action = "PROCEED"

    requires_followup = (overall_risk in ["HIGH", "CRITICAL"]) or (infection_risk == "HIGH")

    response = {
        "agent": "dfu",
        "timestamp": timestamp,
        "prediction": {
            "grade": grade,
            "confidence": confidence
        },
        "clinical": {
            "risk_level": clinical_risk_level,
            "infection_risk": infection_risk,
            "progression": progression
        },
        "decision_engine": {
            "overall_risk": overall_risk,
            "steps": chw_steps or [],
            "escalation": escalation
        },
        "uncertainty": {
            "confidence_level": confidence_level,
            "trust_warning": trust_warning,
            "uncertainty_impact": uncertainty_impact,
            "uncertainty_action": uncertainty_action
        },
        "hooks": hooks,
        "mesh_event": {
            "event_type": "DFU_ANALYSIS_COMPLETE",
            "priority": overall_risk,
            "requires_followup": requires_followup
        }
    }

    # Connect bias tracking warning if predicting class 2 (known weak class from eval)
    if grade == 2:
        response["model_alert"] = {
            "weak_class": 2,
            "warning": "Model underperforms on this class"
        }

    return response


def simulate_agent_consumer(event: dict) -> None:
    print(f"[SIMULATION] Agent Consumer received event: {event.get('mesh_event', {}).get('event_type')}")
    mesh_ev = event.get("mesh_event", {})
    if mesh_ev.get("requires_followup"):
        print("[SIMULATION] -> CHW Alert Triggered: High risk or requires follow-up.")
    unc = event.get("uncertainty", {})
    if unc.get("confidence_level") == "LOW":
        print("[SIMULATION] -> Uncertainty Agent flags review for RETAKE/VERIFY.")


def load_trained_model(
    model_path: str,
    device: Optional[torch.device] = None,
) -> Tuple[torch.nn.Module, torch.device]:
    if not Path(model_path).exists():
        raise ValueError(f"Model file not found: {model_path}")

    if device is None:
        device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

    model = create_model(num_classes=4, pretrained=False)
    checkpoint = torch.load(model_path, map_location=device, weights_only=False)

    if not isinstance(checkpoint, dict) or "model_state_dict" not in checkpoint:
        raise ValueError("Invalid checkpoint format: expected dict with model_state_dict")

    state_dict = checkpoint["model_state_dict"]
    try:
        model.load_state_dict(state_dict)
    except Exception as exc:
        raise ValueError(f"Failed to load model weights: {exc}") from exc

    model.to(device)
    model.eval()
    return model, device


def adjust_confidence(confidence: float, quality: dict) -> float:
    if quality.get("is_blurry"):
        confidence *= 0.9
    if quality.get("is_dark"):
        confidence *= 0.9
    if quality.get("is_low_contrast"):
        confidence *= 0.95
    return confidence


def detect_infection(image: np.ndarray) -> dict:
    if len(image.shape) == 3:
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        rgb = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
    else:
        gray = image
        rgb = cv2.cvtColor(image, cv2.COLOR_GRAY2RGB)

    red_mean = float(rgb[:, :, 0].mean()) / 255.0
    darkness = float(gray.mean())
    texture = float(cv2.Laplacian(gray, cv2.CV_64F).var())

    indicators = []
    if red_mean > 0.6:
        indicators.append("redness")
    if darkness < 60.0:
        indicators.append("dark tissue")
    if texture > 500.0:
        indicators.append("irregular texture")

    count = len(indicators)
    if count == 0:
        risk = "LOW"
    elif count == 1:
        risk = "MEDIUM"
    else:
        risk = "HIGH"

    return {
        "risk": risk,
        "indicators": indicators,
        "signals": {
            "redness": red_mean,
            "darkness": darkness,
            "texture": texture
        }
    }


def run_inference_from_pil(
    model: torch.nn.Module,
    device: torch.device,
    image: Image.Image,
    quality: Optional[Dict[str, bool]] = None,
) -> Dict[str, Any]:
    image_rgb = image.convert("RGB")

    if quality is None:
        image_bgr = cv2.cvtColor(np.array(image_rgb), cv2.COLOR_RGB2BGR)
        quality = check_image_quality(image_bgr)

    transform = get_default_transform()
    image_tensor = transform(image_rgb).unsqueeze(0).to(device)

    with torch.no_grad():
        logits = model(image_tensor)
        probabilities = torch.softmax(logits, dim=1)
        confidence_tensor, grade_tensor = torch.max(probabilities, dim=1)

    grade = int(grade_tensor.item())
    confidence = float(confidence_tensor.item())
    confidence = max(0.0, min(1.0, confidence))

    if grade not in range(4):
        raise ValueError("Invalid class prediction")

    if confidence < 0 or confidence > 1:
        raise ValueError("Invalid confidence score")

    return {
        "grade": grade,
        "confidence": confidence,
        "quality": quality,
        "valid": True,
    }


def run_inference(
    model: torch.nn.Module,
    device: torch.device,
    image_path: str,
) -> Dict[str, Any]:
    with Image.open(image_path) as image:
        return run_inference_from_pil(model, device, image)


def _parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="DFU inference — --model is required to prevent silent use of pretrained weights."
    )
    parser.add_argument("--image", type=str, required=True, help="Path to input image")
    parser.add_argument("--model", type=str, required=True, help="Path to fine-tuned model checkpoint (.pth)")
    return parser.parse_args()


def main() -> None:
    args = _parse_args()
    model, device = load_trained_model(args.model)
    result = run_inference(model, device, args.image)
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
