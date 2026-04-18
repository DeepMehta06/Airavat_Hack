import sqlite3
import json
import time
from typing import Dict, Any

DB_PATH = "pillar9_learning.db"
MAX_LOG_RECORDS = 1000

def init_db():
    """Initializes the local SQLite database for Pillar 9 logging."""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS interactions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp INTEGER NOT NULL,
            agent_id TEXT NOT NULL,
            inputs_meta TEXT NOT NULL,
            ai_recommendation TEXT NOT NULL,
            chw_final_decision TEXT NOT NULL,
            was_overridden BOOLEAN NOT NULL
        )
    """)
    conn.commit()
    conn.close()

def log_interaction(agent_id: str, inputs_meta: Dict[str, Any], ai_recommendation: str, chw_final_decision: str):
    """
    Logs an interaction securely offline. Strips out patient identifiers by design
    since inputs_meta only contains statistical metadata like missing_fields and blur_score.
    """
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    was_overridden = ai_recommendation.upper() != chw_final_decision.upper()
    timestamp = int(time.time())
    
    cursor.execute("""
        INSERT INTO interactions (timestamp, agent_id, inputs_meta, ai_recommendation, chw_final_decision, was_overridden)
        VALUES (?, ?, ?, ?, ?, ?)
    """, (timestamp, agent_id, json.dumps(inputs_meta), ai_recommendation.upper(), chw_final_decision.upper(), was_overridden))
    
    conn.commit()
    
    # Ring Buffer Logic: Keep only the latest MAX_LOG_RECORDS
    cursor.execute("SELECT COUNT(*) FROM interactions")
    count = cursor.fetchone()[0]
    if count > MAX_LOG_RECORDS:
        excess = count - MAX_LOG_RECORDS
        cursor.execute("DELETE FROM interactions WHERE id IN (SELECT id FROM interactions ORDER BY id ASC LIMIT ?)", (excess,))
        conn.commit()
        
    conn.close()

def get_override_logs(agent_id: str = None) -> list:
    """Retrieves all override records for heuristic learning."""
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()
    
    if agent_id:
        cursor.execute("SELECT inputs_meta, ai_recommendation, chw_final_decision FROM interactions WHERE was_overridden = 1 AND agent_id = ?", (agent_id,))
    else:
        cursor.execute("SELECT agent_id, inputs_meta, ai_recommendation, chw_final_decision FROM interactions WHERE was_overridden = 1")
        
    rows = cursor.fetchall()
    conn.close()
    
    return rows

# Initialize DB on import
init_db()
