import json
import os
from logger import get_override_logs
from collections import defaultdict

HEURISTICS_FILE = "heuristics.json"

def load_heuristics() -> dict:
    if os.path.exists(HEURISTICS_FILE):
        with open(HEURISTICS_FILE, "r") as f:
            return json.load(f)
    return {}

def save_heuristics(weights: dict):
    with open(HEURISTICS_FILE, "w") as f:
        json.dump(weights, f, indent=2)

def update_local_heuristics():
    """
    Nightly Cron Job Simulator:
    Reads all local interaction logs where the CHW explicitly overrode the AI.
    Adjusts standard confidence modifiers based on heuristics derived from these logs.
    """
    logs = get_override_logs()
    current_weights = load_heuristics()

    agent_overrides = defaultdict(list)
    for agent_id, inputs_meta, ai_rec, chw_rec in logs:
        meta = json.loads(inputs_meta)
        agent_overrides[agent_id].append({
            "meta": meta,
            "ai_rec": ai_rec,
            "chw_rec": chw_rec
        })

    for agent_id, cases in agent_overrides.items():
        if agent_id not in current_weights:
            current_weights[agent_id] = {}
        
        # Heuristic 1: Blur Penalty Adaptation
        # If the CHW constantly overrides the AI when the image is blurry,
        # the system learns to penalize blurry images even more heavily for this device/CHW.
        blur_overrides = [c for c in cases if c["meta"].get("image_blur_score", 0) > 0.6]
        
        if len(blur_overrides) >= 3: # Lowered threshold for hackathon demo
            # Increase the blur penalty multiplier
            current_blur_penalty = current_weights[agent_id].get("learned_blur_penalty", 1.0)
            
            # Decay confidence multiplier further by 5%
            new_penalty = max(0.5, current_blur_penalty - 0.05) 
            current_weights[agent_id]["learned_blur_penalty"] = round(new_penalty, 2)
            
            print(f"[Learner] Updated {agent_id}: learned_blur_penalty -> {new_penalty}")

        # Heuristic 2: Missing Field Adaptation
        missing_bp_overrides = [c for c in cases if "bp_systolic" in c["meta"].get("missing_fields", [])]
        if len(missing_bp_overrides) >= 2:
            current_missing_penalty = current_weights[agent_id].get("learned_missing_penalty", 1.0)
            new_penalty = max(0.5, current_missing_penalty - 0.05)
            current_weights[agent_id]["learned_missing_penalty"] = round(new_penalty, 2)
            
            print(f"[Learner] Updated {agent_id}: learned_missing_penalty -> {new_penalty}")

    save_heuristics(current_weights)
    print("Local heuristics update complete.")

if __name__ == "__main__":
    # Test execution
    update_local_heuristics()
