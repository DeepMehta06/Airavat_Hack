"""
Human-Centric XAI (ASHA Mode) Simulation
==========================================
Simulates how Pillar 8 justifies its decisions to ASHA 
workers using simple instructions and trust levels.
"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))

from engine import calculate_confidence
from generator import generate_explanation
from schemas import TriageAgentOutput, InputQualityMetrics

def run_simulation(case_name, grade, blur=0.0, is_stale=False):
    # Mapping P4 Grade to Clinical signals
    grade_to_signals = {
        0: {},                                             
        1: {"superficial_ulcer": 1.0},                    
        2: {"deep_ulcer": 1.0, "infection_risk": 0.6},    
        3: {"necrosis": 1.0, "pus_heavy": 0.9},           
    }

    # Set recorded_at to simulate stale data
    from datetime import datetime, timedelta, timezone
    recorded_at = datetime.now(timezone.utc)
    if is_stale:
        recorded_at = recorded_at - timedelta(hours=5)

    p8_payload = TriageAgentOutput(
        agent_id        = "pillar_4_ulcer",
        prediction      = "high" if grade >= 3 else "low",
        actionable_recommendation = "Refer to clinic within 24h" if grade >= 3 else "Basic home care",
        base_model_confidence     = 95.0, 

        strong_positive_signals = grade_to_signals.get(grade, {}),
        strong_negative_signals = {"no_ulcer_detected": 1.0} if grade == 0 else {},
        recorded_at = recorded_at,

        input_quality = InputQualityMetrics(
            is_missing_key_vitals = False,
            image_blur_score      = blur,
            audio_snr             = None,
            missing_fields        = ["bp_systolic"] if grade == 0 else [] 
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

    # ─── ASHA-CLEAN OUTPUT ────────────────────────────────────────────────────────
    print(f"\n{'='*60}")
    print(f"ASHA WORKER VIEW: {case_name}")
    print(f"{'='*60}")
    print(f"TRUST STATUS : {safety['trust_status']}")
    print(f"PREDICTION   : {p8_payload.prediction.upper()} RISK")
    
    print("\n[!] INSTRUCTIONS FOR ACCURACY:")
    if safety['human_trace']:
        for msg in safety['human_trace']:
            print(f"  {msg}")
    else:
        print("  ✅ All information is clear and fresh.")

    print("\n[📝] ACTION SUMMARY:")
    print(f"  What Happened: {explanation['summary']}")
    print(f"  What To Do   : {explanation['what_to_do']}")

    print("\n[⚠️] WATCH FOR:")
    print(f"  {explanation['watch_for']}")

    print(f"\n({safety['clinical_protocol']})")
    print(f"{'='*60}\n")

if __name__ == "__main__":
    # Case 1: High Risk with slight stale data
    run_simulation("Severe Wound Checked 5h ago", grade=3, blur=0.1, is_stale=True)

    # Case 2: Blurry Image (Quality Error)
    run_simulation("Blurry Photo Assessment", grade=2, blur=0.8)

    # Case 3: Healthy Patient with missing info
    run_simulation("Healthy Visit (Missing Form)", grade=0, blur=0.0)
