import requests
import json
from datetime import datetime, timedelta, timezone

BASE_URL = "http://localhost:8000/api/v1/analyze"

def test_fix_1_completeness_floor():
    print("Testing Fix 1: Completeness Floor & Critical Fields...")
    payload = {
        "agent_id": "pillar_1_maternal",
        "prediction": "low",
        "actionable_recommendation": "Low Risk",
        "base_model_confidence": 100.0,
        "strong_positive_signals": {"normal": 1.0},
        "input_quality": {
            "missing_fields": ["bp_systolic", "bp_diastolic", "pulse_rate", "field1", "field2", "field3", "field4", "field5"]
        },
        "language": "en"
    }
    r = requests.post(BASE_URL, json=payload)
    data = r.json()
    print(f"Confidence (should be low but not negative): {data['confidence']}")
    print(f"Data Completeness multiplier: {data['confidence_breakdown']['data_completeness']}")
    assert data['confidence'] >= 0.1

def test_fix_2_audio_snr():
    print("\nTesting Fix 2: Audio SNR Penalty...")
    payload = {
        "agent_id": "pillar_6_voice",
        "prediction": "low",
        "actionable_recommendation": "Listen",
        "base_model_confidence": 100.0,
        "strong_positive_signals": {"voice": 1.0},
        "input_quality": {
            "audio_snr": 4.0, # Very noisy
            "missing_fields": []
        },
        "language": "en"
    }
    r = requests.post(BASE_URL, json=payload)
    data = r.json()
    print(f"Image Quality (actually audio clarity) score: {data['confidence_breakdown']['image_quality']}")
    assert data['confidence_breakdown']['image_quality'] < 0.5

def test_fix_3_override_state():
    print("\nTesting Fix 3: OVERRIDE State on Critical Conflict...")
    payload = {
        "agent_id": "pillar_1_maternal",
        "prediction": "low",
        "actionable_recommendation": "Low Risk",
        "base_model_confidence": 90.0,
        "strong_positive_signals": {"heavy_bleeding": 1.0},
        "input_quality": {"missing_fields": []},
        "language": "en"
    }
    r = requests.post(BASE_URL, json=payload)
    data = r.json()
    print(f"Display State: {data['display_state']}")
    print(f"Confidence: {data['confidence']}")
    assert data['display_state'] == "OVERRIDE"
    assert data['confidence'] is None

def test_fix_4_time_decay():
    print("\nTesting Fix 4: Time Decay...")
    old_time = (datetime.now(timezone.utc) - timedelta(hours=10)).isoformat()
    payload = {
        "agent_id": "pillar_1_maternal",
        "prediction": "low",
        "actionable_recommendation": "Low Risk",
        "base_model_confidence": 100.0,
        "strong_positive_signals": {"normal": 1.0},
        "input_quality": {"missing_fields": []},
        "recorded_at": old_time,
        "language": "en"
    }
    r = requests.post(BASE_URL, json=payload)
    data = r.json()
    print(f"Data Recency multiplier: {data['confidence_breakdown']['data_recency']}")
    assert data['confidence_breakdown']['data_recency'] < 0.5

def test_fix_5_contradiction():
    print("\nTesting Fix 5: Symptom Contradiction...")
    payload = {
        "agent_id": "pillar_1_maternal",
        "prediction": "low",
        "actionable_recommendation": "Low Risk",
        "base_model_confidence": 100.0,
        "strong_positive_signals": {"unresponsive": 1.0, "normal_conversation": 1.0},
        "input_quality": {"missing_fields": []},
        "language": "en"
    }
    r = requests.post(BASE_URL, json=payload)
    data = r.json()
    print(f"Display State (should be OVERRIDE): {data['display_state']}")
    print(f"Override Reason: {data['override_reason']}")
    assert "Internal contradiction" in data['override_reason']

if __name__ == "__main__":
    try:
        test_fix_1_completeness_floor()
        test_fix_2_audio_snr()
        test_fix_3_override_state()
        test_fix_4_time_decay()
        test_fix_5_contradiction()
        print("\nALL SAFETY TESTS PASSED!")
    except Exception as e:
        print(f"\nTEST FAILED: {e}")
