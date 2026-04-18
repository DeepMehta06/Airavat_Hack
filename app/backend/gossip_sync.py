import json
import os
import time

HEURISTICS_FILE = "heuristics.json"
LAST_SYNC_FILE = "last_sync.json"

def get_last_sync_timestamp() -> float:
    if os.path.exists(LAST_SYNC_FILE):
        with open(LAST_SYNC_FILE, "r") as f:
            data = json.load(f)
            return data.get("timestamp", 0)
    return 0

def update_last_sync_timestamp():
    with open(LAST_SYNC_FILE, "w") as f:
        json.dump({"timestamp": time.time()}, f)

def simulate_2g_transmission(payload: dict):
    """
    Simulates sending a highly compressed delta payload over a sketchy 2G mesh network.
    """
    payload_size = len(json.dumps(payload).encode('utf-8'))
    print(f"\n[Gossip Sync] Initiating 2G Transmission...")
    print(f"[Gossip Sync] Payload size: {payload_size} bytes")
    
    if payload_size > 5000:
        print("[Gossip Sync] ERROR: Payload too large for reliable 2G sync. Sync failed.")
        return False
        
    time.sleep(1) # Simulate network delay
    print(f"[Gossip Sync] >> Transmitting: {json.dumps(payload)}")
    time.sleep(1) # Simulate network delay
    print("[Gossip Sync] ✅ Sync Complete. Acknowledged by central mesh aggregator.")
    return True

def sync_heuristics():
    """Reads the current heuristics and synchronizes them if they have changed."""
    if not os.path.exists(HEURISTICS_FILE):
        print("No local learned heuristics to sync.")
        return

    # In a real app, we'd send just the delta since last_sync. 
    # For the hackathon, we send the whole file since it's tiny anyway.
    with open(HEURISTICS_FILE, "r") as f:
        heuristics_data = json.load(f)
        
    last_sync = get_last_sync_timestamp()
    file_modified = os.path.getmtime(HEURISTICS_FILE)
    
    if file_modified > last_sync:
        print("Changes detected. Preparing federated sync payload...")
        
        # Build 50-byte lite payload
        sync_payload = {
            "device_id": "CHW_NODE_842",
            "deltas": heuristics_data
        }
        
        success = simulate_2g_transmission(sync_payload)
        if success:
            update_last_sync_timestamp()
    else:
        print("Heuristics already in sync. No transmission needed.")

if __name__ == "__main__":
    sync_heuristics()
