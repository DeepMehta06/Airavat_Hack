from schemas import TriageAgentOutput
from datetime import datetime, timezone
import json
import os

HEURISTICS_FILE = "heuristics.json"

def get_learned_penalty(agent_id: str, penalty_type: str) -> float:
    """Loads Pillar 9 heuristic penalty adjustments (local learning)."""
    if os.path.exists(HEURISTICS_FILE):
        try:
            with open(HEURISTICS_FILE, "r") as f:
                data = json.load(f)
                return data.get(agent_id, {}).get(penalty_type, 1.0)
        except Exception:
            pass
    return 1.0

# --- Constants & Safety Configurations ---
CRITICAL = "critical"
MEDIUM = "medium"
LOW = "low"
NONE = "none"

# Thresholds for hard-blocking actions
BLOCK_THRESHOLDS = {
    "pillar_1_maternal":   0.50, # Life-threatening
    "pillar_2_tb":         0.25, 
    "pillar_3_pesticide":  0.40, 
    "pillar_4_ulcer":      0.35, 
    "pillar_5_surgical":   0.45, 
}

# Mapping agent IDs to their critical medical fields
CRITICAL_FIELDS = {
    "pillar_1_maternal": {"bp_systolic", "bp_diastolic", "pulse_rate"},
    "pillar_2_tb":       {"cough_duration", "weight_loss"},
    "pillar_4_ulcer":    {"image_blur_score"},
    "pillar_5_surgical": {"fever_temp"},
    "pillar_6_voice":    {"audio_snr"},
}

# Contradiction rules for safety checking
CONTRADICTIONS = {
    "pillar_1_maternal": [
        ({"unresponsive"}, {"normal_conversation"},  "Patient cannot be both unresponsive and conversing"),
        ({"no_bleeding"},  {"heavy_bleeding"},        "Contradictory bleeding reports — verify with CHW"),
    ],
    "pillar_4_ulcer": [
        ({"wound_healing"}, {"wound_worsening"},     "Conflicting wound progression — retake assessment"),
    ]
}

# --- Scoring Modules ---

def compute_completeness_score(agent_id: str, missing_fields: list) -> float:
    critical = CRITICAL_FIELDS.get(agent_id, set())
    
    critical_missing = [f for f in missing_fields if f in critical]
    minor_missing    = [f for f in missing_fields if f not in critical]
    
    score = 1.0
    score -= len(critical_missing) * 0.25   # Critical fields penalty
    score -= len(minor_missing)    * 0.05   # Minor fields penalty
    
    # Pillar 9 Local Learning override for missing data
    learned_modifier = get_learned_penalty(agent_id, "learned_missing_penalty")
    if len(missing_fields) > 0:
        score *= learned_modifier
        
    return max(0.1, score)  # Mandatory safety floor

def compute_clarity_score(agent_id: str, input_quality) -> float:
    # Image-based agents
    if agent_id in ["pillar_4_ulcer", "pillar_5_surgical"]:
        blur = getattr(input_quality, "image_blur_score", 0.0) or 0.0
        base_clarity = max(1.0 - blur, 0.1)
        
        # Pillar 9 Local Learning override for blur
        learned_modifier = get_learned_penalty(agent_id, "learned_blur_penalty")
        return max(0.1, base_clarity * learned_modifier)
    
    # Voice agent
    if agent_id == "pillar_6_voice":
        snr = getattr(input_quality, "audio_snr", None)
        if snr is None:
            return 0.7   # Unknown SNR
        if snr >= 25.0:  return 1.0
        if snr >= 15.0:  return 0.75
        if snr >= 5.0:   return 0.45
        return 0.2
    
    return 1.0

def compute_recency_score(recorded_at: datetime | None, agent_id: str) -> float:
    if recorded_at is None:
        return 0.8
    
    # Ensure TZ-aware comparison
    now = datetime.now(timezone.utc)
    if recorded_at.tzinfo is None:
        recorded_at = recorded_at.replace(tzinfo=timezone.utc)
        
    diff = now - recorded_at
    age_minutes = max(0, diff.total_seconds() / 60)

    if agent_id == "pillar_1_maternal":
        if age_minutes < 30:   return 1.0
        if age_minutes < 120:  return 0.85
        if age_minutes < 360:  return 0.65
        return 0.4

    if agent_id == "pillar_2_tb":
        age_days = age_minutes / 1440
        if age_days < 1:   return 1.0
        if age_days < 7:   return 0.9
        return 0.75

    return 1.0

def check_symptom_contradictions(agent_id: str, symptoms: set) -> list:
    contradictions = []
    for (set_a, set_b, message) in CONTRADICTIONS.get(agent_id, []):
        if set_a & symptoms and set_b & symptoms:
            contradictions.append(message)
    return contradictions

# --- Clinical Conflict Rules (P1-P5) ---

def conflict_P1(pred, symptoms):
    if pred in ["low", "medium"] and any(s in symptoms for s in [
        "heavy_bleeding","soaking_pads_fast","fainting","very_weak_pulse"
    ]):
        return CRITICAL
    if pred == "low" and "moderate_bleeding" in symptoms:
        return MEDIUM
    return NONE

def conflict_P2(pred, flags):
    if pred == "low" and any(f in flags for f in [
        "missed_doses_>3","hemoptysis","rapid_weight_loss"
    ]):
        return MEDIUM
    if pred == "medium" and "missed_doses_>5" in flags:
        return MEDIUM
    return NONE

def conflict_P3(pred, symptoms):
    if pred in ["low","medium"] and any(s in symptoms for s in [
        "seizures","respiratory_distress","pinpoint_pupils","excessive_salivation"
    ]):
        return CRITICAL
    return NONE

def conflict_P4(pred, symptoms, img_clarity):
    if pred == "low" and any(s in symptoms for s in [
        "necrosis","black_tissue","pus_heavy","spreading_redness"
    ]):
        return MEDIUM
    if img_clarity < 0.3:
        return LOW
    return NONE

def conflict_P5(pred, symptoms):
    if pred in ["low","medium"] and any(s in symptoms for s in [
        "high_fever","pus_discharge","wound_dehiscence"
    ]):
        return MEDIUM
    return NONE

# --- Core Decision Logic ---

def decision_engine(agent_id, pred, final_conf, conflict, has_contradiction):
    threshold = BLOCK_THRESHOLDS.get(agent_id, 0.30)

    if conflict == CRITICAL or has_contradiction:
        return "BLOCK_REFER"

    if final_conf is not None and final_conf < threshold:
        if agent_id in ["pillar_4_ulcer", "pillar_5_surgical"]:
            return "BLOCK_RETAKE"
        return "BLOCK_REFER"

    if conflict == MEDIUM:
        return "ALERT_REFER"

    if final_conf is not None and final_conf < (threshold + 0.2):
        return "VERIFY"

    return "PROCEED"

def calculate_confidence(payload: TriageAgentOutput) -> dict:
    agent_id = payload.agent_id
    pred = payload.prediction.lower()
    symptoms = set(payload.strong_positive_signals.keys())
    
    # 1. Component Multipliers
    base_score = payload.base_model_confidence / 100.0
    completeness = compute_completeness_score(agent_id, payload.input_quality.missing_fields)
    clarity = compute_clarity_score(agent_id, payload.input_quality)
    recency = compute_recency_score(payload.recorded_at, agent_id)
    signal_strength = 1.0 if len(payload.strong_positive_signals) > 0 else 0.7
    
    # 2. Calibrated Score Calculation
    calibrated_conf = base_score * completeness * clarity * recency * signal_strength
    calibrated_conf = max(0.1, calibrated_conf)
    
    # 3. Clinical & Logical Checks
    conflict_level = NONE
    if agent_id == "pillar_1_maternal":
        conflict_level = conflict_P1(pred, symptoms)
    elif agent_id == "pillar_2_tb":
        conflict_level = conflict_P2(pred, symptoms)
    elif agent_id == "pillar_3_pesticide":
        conflict_level = conflict_P3(pred, symptoms)
    elif agent_id == "pillar_4_ulcer":
        conflict_level = conflict_P4(pred, symptoms, clarity)
    elif agent_id == "pillar_5_surgical":
        conflict_level = conflict_P5(pred, symptoms)

    contradictions = check_symptom_contradictions(agent_id, symptoms)
    
    # --- True XAI Logic Trace ---
    trace = []
    protocol = "Standard Triage"
    evidence_for = []
    evidence_against = []
    
    trace.append(f"Initialized assessment for {agent_id}.")
    trace.append(f"AI Base Confidence: {payload.base_model_confidence}%.")
    
    # Identify Evidence
    if agent_id == "pillar_1_maternal":
        protocol = "Maternal Triage Protocol (P1)"
        for s in symptoms:
            if s in ["heavy_bleeding", "fainting"]:
                evidence_for.append(f"Critical Sign: {s.replace('_', ' ')}")
                trace.append(f"Flagged Critical Sign: {s}")
            else:
                evidence_for.append(f"Positive Sign: {s.replace('_', ' ')}")
    
    elif agent_id == "pillar_4_ulcer":
        protocol = "Diabetic Foot Ulcer Protocol (P4)"
        for s in symptoms:
            if s in ["necrosis", "pus_heavy"]:
                evidence_for.append(f"High Risk Marker: {s.replace('_', ' ')}")
                trace.append(f"Marker found: {s}")
            elif s == "wound_healing":
                evidence_against.append("Healing in progress")
    
    # Record Penalties in Trace (Technical & Human)
    human_trace = []
    if completeness < 1.0:
        msg = f"Missing key info: {', '.join(payload.input_quality.missing_fields)}"
        trace.append(f"Confidence reduced by {round((1-completeness)*100)}% due to missing fields.")
        human_trace.append("📝 Some patient details are missing. Please complete the form if possible.")
        
    if clarity < 1.0:
        trace.append(f"Confidence reduced by {round((1-clarity)*100)}% due to input quality.")
        human_trace.append("📸 The photo is not clear. Please try to take a brighter, sharper photo.")
        
    if recency < 1.0:
        trace.append(f"Confidence reduced by {round((1-recency)*100)}% due to stale data.")
        human_trace.append("🕒 This information is old. Please check the patient's current condition.")

    # 4. Handle State Transitions
    display_state = "NORMAL"
    override_reason = None
    final_conf = calibrated_conf
    
    if conflict_level == CRITICAL:
        display_state = "OVERRIDE"
        override_reason = "Critical symptom conflicts with AI prediction. System defers to clinical observation."
        trace.append("CRITICAL CONFLICT: Safety override triggered.")
        final_conf = None
    elif contradictions:
        display_state = "OVERRIDE"
        override_reason = f"Internal contradiction detected: {', '.join(contradictions)}"
        trace.append("LOGICAL CONTRADICTION: Safety override triggered.")
        final_conf = None
    elif conflict_level == MEDIUM:
        display_state = "CONFLICT"
        trace.append("MODERATE CONFLICT: Adjusting confidence for signal mismatch.")
        final_conf = calibrated_conf * 0.4
    
    decision = decision_engine(agent_id, pred, final_conf, conflict_level, bool(contradictions))
    trace.append(f"Final Decision: {decision}")

    # Determine qualitative Trust Status (ASHA Mode)
    if final_conf is None or "BLOCK" in decision:
        trust_status = "ACTION REQUIRED / BLOCKED"
    elif final_conf >= 0.85:
        trust_status = "STRONG TRUST"
    elif final_conf >= 0.60:
        trust_status = "VERIFY MANUALLY"
    else:
        trust_status = "UNRELIABLE / CHECK DATA"


    # 5. Build Warnings & Improvements
    improve = []
    warnings = []
    
    if clarity < 0.6:
        improve.append("Retake data input in better conditions (lighting/noise)")
        warnings.append("Input clarity is low — accuracy may be affected")
    if recency < 0.8:
        improve.append("Refresh clinical vitals (data is stale)")
        warnings.append("Vitals are old — risk may have changed")
    if completeness < 0.8:
        improve.append(f"Complete missing fields: {', '.join(payload.input_quality.missing_fields)}")
        warnings.append("Partial data used for assessment")
    
    if display_state == "OVERRIDE":
        warnings.append(f"SAFETY OVERRIDE: {override_reason}")

    # Build Response
    return {
        "final_confidence": round(final_conf, 2) if final_conf is not None else None,
        "conflict": conflict_level,
        "decision": decision,
        "display_state": display_state,
        "override_reason": override_reason,
        "evidence_for": evidence_for,
        "evidence_against": evidence_against,
        "logic_trace": trace,
        "human_trace": human_trace,
        "trust_status": trust_status,
        "clinical_protocol": protocol,
        "breakdown": {
            "data_completeness": round(completeness, 2),
            "image_quality": round(clarity, 2),
            "signal_strength": round(signal_strength, 2),
            "data_recency": round(recency, 2)
        },
        "improve": improve,
        "warnings": warnings,
        "action_blocked": "BLOCK" in decision
    }
