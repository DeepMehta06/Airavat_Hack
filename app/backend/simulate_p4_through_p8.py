"""
P4 → P8 Bridge Simulation
==========================
Takes the raw Pillar 4 (Diabetic Foot Ulcer) API output
and feeds it through the Pillar 8 Safety Engine locally.

Run: python simulate_p4_through_p8.py
"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))

from engine import calculate_confidence
from generator import generate_explanation
from schemas import TriageAgentOutput, InputQualityMetrics

# ─── RAW P4 OUTPUT (exactly what your teammate's API returned) ──────────────
p4_raw_output = {
    "agent": "dfu",
    "patient_id": "patient_001",
    "timestamp": "2026-04-11T12:15:34.854620+00:00",
    "valid": True,
    "prediction": {"grade": 0, "confidence": 0.6408265829086304},
    "reasoning": "No visible ulcer detected.",
    "clinical": {"risk_level": "LOW", "infection_risk": "LOW", "progression": "STABLE"},
    "decision": {"action": "Basic home care. Monitor condition.", "escalation": False},
    "alert": {"message": None, "priority": "LOW"}
}

# ─── MAP P4 → P8 Schema ─────────────────────────────────────────────────────
# This is the bridge logic that YOUR P8 system applies to EVERY agent output.
# Grade 0 = no ulcer → no strong positive signals
# Grade > 0 would map to clinical signals like "necrosis", "pus_heavy" etc.

grade_to_signals = {
    0: {},                                             # Grade 0: No ulcer
    1: {"superficial_ulcer": 1.0},                    # Grade 1: Superficial
    2: {"deep_ulcer": 1.0, "infection_risk": 0.6},    # Grade 2: Deep
    3: {"necrosis": 1.0, "pus_heavy": 0.9},           # Grade 3: Deep+abscess
    4: {"black_tissue": 1.0, "pus_heavy": 1.0},       # Grade 4: Gangrene partial
    5: {"necrosis": 1.0, "black_tissue": 1.0, "spreading_redness": 1.0}, # Grade 5: Full gangrene
}

grade = p4_raw_output["prediction"]["grade"]
risk_level = p4_raw_output["clinical"]["risk_level"].lower()

p8_payload = TriageAgentOutput(
    agent_id        = "pillar_4_ulcer",
    prediction      = risk_level,
    actionable_recommendation = p4_raw_output["decision"]["action"],
    base_model_confidence     = p4_raw_output["prediction"]["confidence"] * 100,

    strong_positive_signals = grade_to_signals.get(grade, {}),
    strong_negative_signals = {"no_ulcer_detected": 1.0} if grade == 0 else {},

    input_quality = InputQualityMetrics(
        is_missing_key_vitals = False,
        image_blur_score      = None,   # P4 doesn't send blur yet — treated as unknown
        audio_snr             = None,
        missing_fields        = []
    ),
    language = "en"
)

# ─── RUN PILLAR 8 ENGINE ─────────────────────────────────────────────────────
print("=" * 60)
print("PILLAR 8 — CLINICAL SAFETY CONTROLLER")
print("Processing P4 (Diabetic Foot Ulcer) Output...")
print("=" * 60)

safety = calculate_confidence(p8_payload)
explanation = generate_explanation(
    input_data=p8_payload,
    final_conf=safety["final_confidence"],
    conflict=safety["conflict"],
    decision=safety["decision"]
)

# ─── PRINT RESULTS ───────────────────────────────────────────────────────────
print(f"\n[>] RAW P4 INPUT SUMMARY")
print(f"   Grade:        {grade} (0 = no ulcer)")
print(f"   P4 Risk:      {risk_level.upper()}")
print(f"   P4 Reasoning: {p4_raw_output['reasoning']}")
print(f"   P4 Confidence:{round(p4_raw_output['prediction']['confidence'] * 100, 1)}%")

print(f"\n[P8] PILLAR 8 SAFETY ANALYSIS")
print(f"   Display State:     {safety['display_state']}")
print(f"   Conflict Level:    {safety['conflict']}")
print(f"   Final Decision:    {safety['decision']}")

conf = safety['final_confidence']
if conf is not None:
    print(f"   Calibrated Conf:   {round(conf * 100, 1)}%")
else:
    print(f"   Calibrated Conf:   OVERRIDE (AI deferred)")

print(f"\n[==] CONFIDENCE BREAKDOWN")
bd = safety['breakdown']
for k, v in bd.items():
    bar = "#" * int(v * 20) + "." * (20 - int(v * 20))
    print(f"   {k:<22} [{bar}]  {round(v*100)}%")

print(f"\n[CHW] PLAIN-LANGUAGE EXPLANATION")
print(f"   Explanation : {explanation['explanation']}")
print(f"   Uncertainty : {explanation['uncertainty']}")
print(f"   Action      : {explanation['action']}")

if safety['warnings']:
    print(f"\n[!] WARNINGS")
    for w in safety['warnings']:
        print(f"   * {w}")

if safety['improve']:
    print(f"\n[+] TO IMPROVE CONFIDENCE")
    for s in safety['improve']:
        print(f"   * {s}")

if safety.get('override_reason'):
    print(f"\n[!!] OVERRIDE REASON: {safety['override_reason']}")

print("\n" + "=" * 60)
print("Pillar 9 would log this interaction to local SQLite")
print("CHW accept/override would adjust heuristics over time")
print("=" * 60)
