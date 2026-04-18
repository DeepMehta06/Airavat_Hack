import json
import random
import uuid

# Base Templates for different pillars to perturb
TEMPLATES = {
    "pillar_1_maternal": {
        "prediction": "high",
        "actionable_recommendation": "URGENT REFERRAL",
        "base_model_confidence": 95.0,
        "strong_positive_signals": {"bp_systolic": 160.0, "bp_diastolic": 100.0, "heavy_bleeding": 1.0},
        "input_quality": {
            "missing_fields": [],
            "image_blur_score": None,
            "audio_snr": None
        },
        "language": "en"
    },
    "pillar_4_ulcer": {
        "prediction": "high",
        "actionable_recommendation": "WOUND CARE REFERRAL",
        "base_model_confidence": 88.0,
        "strong_positive_signals": {"necrosis": 1.0, "pus_heavy": 1.0},
        "input_quality": {
            "missing_fields": [],
            "image_blur_score": 0.1,
            "audio_snr": None
        },
        "language": "en"
    }
}

def generate_synthetic_case(agent_id: str, rural_noise_level: float = 0.3) -> dict:
    """
    Simulates years of rural data safely by injecting noise, missing values,
    and simulated input constraints into base disease templates.
    """
    if agent_id not in TEMPLATES:
        return {}
    
    # Deep copy the template
    case = json.loads(json.dumps(TEMPLATES[agent_id]))
    case["agent_id"] = agent_id
    
    # Simulate missing fields (low literacy / rushed CHW)
    possible_fields = list(case["strong_positive_signals"].keys())
    for field in possible_fields:
        if random.random() < rural_noise_level:
            del case["strong_positive_signals"][field]
            case["input_quality"]["missing_fields"].append(field)
            
    # Simulate variable sensor/camera quality
    if "image_blur_score" in case["input_quality"] and case["input_quality"]["image_blur_score"] is not None:
        if random.random() < rural_noise_level:
            # Inject extreme blur
            case["input_quality"]["image_blur_score"] = random.uniform(0.6, 0.95)
            
    # Simulate variance in numerical vital inputs
    for key, val in case["strong_positive_signals"].items():
        if isinstance(val, (int, float)):
            variance = random.uniform(-0.15, 0.15)
            case["strong_positive_signals"][key] = val * (1.0 + variance)

    return case

def generate_batch(count: int = 100):
    """Generates a batch of dirty JSON payloads for testing Pillars 1-8."""
    batch = []
    agents = list(TEMPLATES.keys())
    for _ in range(count):
        agent = random.choice(agents)
        batch.append(generate_synthetic_case(agent, rural_noise_level=0.4))
    
    with open("synthetic_batch.json", "w") as f:
        json.dump(batch, f, indent=2)
    print(f"Generated {count} synthetic cases to synthetic_batch.json")

if __name__ == "__main__":
    generate_batch(100)
