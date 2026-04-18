"""
True XAI (Explainable AI) Simulation
====================================
Simulates how Pillar 8 justifies its decisions using 
transparency, logic tracing, and evidence boards.
"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))

from engine import calculate_confidence
from generator import generate_explanation
from schemas import TriageAgentOutput, InputQualityMetrics

def run_simulation(grade, blur=0.0):
    # Mapping P4 Grade to Clinical signals
    grade_to_signals = {
        0: {},                                             # Grade 0: No ulcer
        1: {"superficial_ulcer": 1.0},                    # Grade 1: Superficial
        2: {"deep_ulcer": 1.0, "infection_risk": 0.6},    # Grade 2: Deep
        3: {"necrosis": 1.0, "pus_heavy": 0.9},           # Grade 3: Deep+abscess
    }

    p8_payload = TriageAgentOutput(
        agent_id        = "pillar_4_ulcer",
        prediction      = "high" if grade >= 3 else "low",
        actionable_recommendation = "Refer to clinic within 24h" if grade >= 3 else "Basic home care",
        base_model_confidence     = 95.0, # High raw AI confidence

        strong_positive_signals = grade_to_signals.get(grade, {}),
        strong_negative_signals = {"no_ulcer_detected": 1.0} if grade == 0 else {},

        input_quality = InputQualityMetrics(
            is_missing_key_vitals = False,
            image_blur_score      = blur,
            audio_snr             = None,
            missing_fields        = []
        ),
        language = "en"
    )

    safety = calculate_confidence(p8_payload)
    explanation = generate_explanation(
        input_data=p8_payload,
        final_conf=safety["final_confidence"],
        conflict=safety["conflict"],
        decision=safety["decision"]
    )

    # ─── OUTPUT DISPLAY ──────────────────────────────────────────────────────────
    print(f"\n{'='*60}")
    print(f"PILLAR 8 XAI REPORT: {safety['clinical_protocol']}")
    print(f"{'='*60}")
    print(f"CASE: Grade {grade} Ulcer | Blur Score: {blur}")
    print(f"PREDICTION: {p8_payload.prediction.upper()} | TRUST: {int((safety['final_confidence'] or 0)*100)}%")
    print(f"DECISION: {safety['decision']}")

    print("\n[ CLINICAL EVIDENCE BOARD ]")
    print(f"  [POS] CONFIRMING: {', '.join(safety['evidence_for']) if safety['evidence_for'] else 'None'}")
    print(f"  [NEG] CONFLICTING: {', '.join(safety['evidence_against']) if safety['evidence_against'] else 'None'}")

    print("\n[ TRANSPARENCY: LOGIC AUDIT TRACE ]")
    for step in safety['logic_trace']:
        print(f"  -> {step}")

    print("\n[ CHW SUPPORT SUMMARY ]")
    print(f"  Summary    : {explanation['summary']}")
    print(f"  Top Risk   : {explanation['top_risk']}")
    print(f"  What To Do : {explanation['what_to_do']}")

    print(f"{'='*60}\n")

if __name__ == "__main__":
    # Case 1: High Risk Infection (Clear Image)
    run_simulation(grade=3, blur=0.1)

    # Case 2: Blurry Image (Quality Error)
    run_simulation(grade=2, blur=0.8)

    # Case 3: Healthy Patient (Low Risk)
    run_simulation(grade=0, blur=0.0)
