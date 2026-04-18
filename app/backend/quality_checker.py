from schemas import TriageAgentOutput

def check_input_quality(payload: TriageAgentOutput) -> dict:
    """
    Module 1: The Input Quality Checker
    Analyzes the incoming telemetry to flag poor inputs before confidence is scored.
    """
    quality = payload.input_quality
    agent_id = payload.agent_id
    warnings = []
    is_blocked = False

    # 1. Image Quality Checks (For Ulcers and Surgical Wounds)
    if agent_id in ["pillar_4_ulcer", "pillar_5_surgical"]:
        if quality.image_blur_score is not None:
            if quality.image_blur_score < 0.2:
                is_blocked = True
                warnings.append("Image is completely out of focus/blurry. Retake required.")
            elif quality.image_blur_score < 0.5:
                warnings.append("Image quality is marginal. Ensure better lighting next time.")
        else:
             warnings.append("Quality engine warning: No blur score provided for image analysis.")

    # 2. Audio Quality Checks (For Voice Triage)
    if agent_id == "pillar_6_voice":
        if quality.audio_snr is not None:
            if quality.audio_snr < 5.0:
                is_blocked = True
                warnings.append("Audio is unintelligible. Too much background noise.")
            elif quality.audio_snr < 12.0:
                warnings.append("High background noise detected. Speech transcription may contain errors.")

    # 3. Missing Vitals Checks (For Medical Logic)
    if agent_id in ["pillar_1_maternal", "pillar_2_tb", "pillar_3_pesticide"]:
        if quality.is_missing_key_vitals:
            warnings.append("CRITICAL: Key vitals used to train this specific model are missing.")
        
        if quality.missing_fields:
            warnings.append(f"Missing context: {', '.join(quality.missing_fields)}")

    return {
        "is_blocked": is_blocked,
        "warnings": warnings
    }
