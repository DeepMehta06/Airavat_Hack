import requests
import json

BASE_URL = "http://localhost:8000/api/v1/analyze"

def test_scenario(payload, label):
    print(f"\n🚀 Testing Scenario: {label}")
    try:
        response = requests.post(BASE_URL, json=payload)
        if response.status_code == 200:
            res = response.json()
            print(f"✅ Prediction: {res['prediction']} | Decision: {res['decision']}")
            print(f"📊 Confidence: {int(res['confidence']*100)}% | Conflict: {res['conflict']}")
            print(f"💬 Explanation: {res['explanation']}")
            print(f"🏥 Suggested Action: {res['action']}")
            if res.get('block_reason'):
                print(f"🛑 BLOCK REASON: {res['block_reason']}")
        else:
            print(f"❌ Error {response.status_code}: {response.text}")
    except Exception as e:
        print(f"🔌 Connection error: {e}")

# SCENARIO 1: AI Mistake Overridden (Maternal)
test_scenario({
    "agent_id": "pillar_1_maternal",
    "prediction": "low", 
    "actionable_recommendation": "Low Risk",
    "base_model_confidence": 85.0,
    "strong_positive_signals": { "heavy_bleeding": 1.0, "fainting": 1.0 },
    "strong_negative_signals": {},
    "input_quality": { "is_missing_key_vitals": False, "missing_fields": [] },
    "language": "en"
}, "P1: AI Mistake (Emergency Symptom Overrides Low Risk)")

# SCENARIO 2: Blurry Image (Ulcer)
test_scenario({
    "agent_id": "pillar_4_ulcer",
    "prediction": "high",
    "actionable_recommendation": "Wound Tracking",
    "base_model_confidence": 75.0,
    "strong_positive_signals": { "wound": 0.5 },
    "strong_negative_signals": {},
    "input_quality": { "is_missing_key_vitals": False, "image_blur_score": 0.85, "missing_fields": [] }, # Very blurry, clarity ~0.15
    "language": "en"
}, "P4: Data Quality (Blurry Image Blocks Action)")
