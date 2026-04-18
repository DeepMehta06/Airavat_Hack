import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List


DB_PATH = Path(__file__).resolve().parent / "patient_records.db"


def _get_connection() -> sqlite3.Connection:
    return sqlite3.connect(DB_PATH)


def init_db() -> None:
    with _get_connection() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS patient_records (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                patient_id TEXT NOT NULL,
                timestamp TEXT NOT NULL,
                grade INTEGER NOT NULL,
                confidence REAL NOT NULL
            )
            """
        )
        conn.commit()


def save_record(patient_id: str, grade: int, confidence: float) -> None:
    timestamp = datetime.now(timezone.utc).isoformat()

    with _get_connection() as conn:
        conn.execute(
            """
            INSERT INTO patient_records (patient_id, timestamp, grade, confidence)
            VALUES (?, ?, ?, ?)
            """,
            (patient_id, timestamp, int(grade), float(confidence)),
        )
        conn.commit()


def get_patient_history(patient_id: str) -> List[Dict]:
    with _get_connection() as conn:
        conn.row_factory = sqlite3.Row
        rows = conn.execute(
            """
            SELECT id, patient_id, timestamp, grade, confidence
            FROM patient_records
            WHERE patient_id = ?
            ORDER BY timestamp ASC
            """,
            (patient_id,),
        ).fetchall()

    history: List[Dict] = []
    for row in rows:
        history.append(
            {
                "id": int(row["id"]),
                "patient_id": str(row["patient_id"]),
                "timestamp": str(row["timestamp"]),
                "grade": int(row["grade"]),
                "confidence": float(row["confidence"]),
            }
        )

    return history


def analyze_progression(history: list) -> dict:
    if len(history) < 2:
        return {
            "progression": "UNKNOWN",
            "trend_detail": "Not enough data to determine progression."
        }

    recent = history[-3:] if len(history) >= 3 else history[-2:]
    grades = [int(r["grade"]) for r in recent]

    is_increasing = all(grades[i] < grades[i+1] for i in range(len(grades)-1))
    is_decreasing = all(grades[i] > grades[i+1] for i in range(len(grades)-1))
    is_stable = all(grades[i] == grades[0] for i in range(len(grades)))

    if is_increasing:
        prog = "WORSENING"
        detail = f"Worsening trend observed over last {len(recent)} visits."
    elif is_decreasing:
        prog = "IMPROVING"
        detail = f"Improving trend observed over last {len(recent)} visits."
    elif is_stable:
        prog = "STABLE"
        detail = f"Condition remains stable over last {len(recent)} visits."
    else:
        if grades[-1] > grades[0]:
            prog = "WORSENING"
            detail = f"Overall worsening trend with fluctuations over last {len(recent)} visits."
        elif grades[-1] < grades[0]:
            prog = "IMPROVING"
            detail = f"Overall improving trend with fluctuations over last {len(recent)} visits."
        else:
            prog = "UNSTABLE"
            detail = f"Fluctuating condition observed over last {len(recent)} visits."

    return {
        "progression": prog,
        "trend_detail": detail
    }


def estimate_infection_risk(grade: int, confidence: float) -> str:
    if grade in (0, 1):
        risk = "LOW"
    elif grade == 2:
        risk = "MEDIUM"
    elif grade == 3:
        risk = "HIGH"
    else:
        raise ValueError("grade must be between 0 and 3")

    if confidence < 0.6:
        if risk == "LOW":
            return "MEDIUM"
        if risk == "MEDIUM":
            return "HIGH"

    return risk


def generate_reasoning(grade: int, confidence: float, quality: dict) -> str:
    if grade not in (0, 1, 2, 3):
        raise ValueError("grade must be between 0 and 3")

    # Severity base sentence
    if grade == 0:
        severity = "No visible ulcer detected."
    elif grade == 1:
        severity = "A superficial ulcer is detected with early-stage tissue damage visible."
    elif grade == 2:
        severity = "A moderate ulcer is detected with likely deeper tissue involvement."
    else:
        severity = "A severe ulcer is detected with high risk of infection and complications."

    # Confidence interpretation
    if confidence > 0.8:
        confidence_note = "Model confidence is high, suggesting a reliable assessment."
    elif confidence >= 0.6:
        confidence_note = "Model confidence is moderate; the prediction is plausible but should be reviewed."
    else:
        confidence_note = (
            "Model confidence is low, so this prediction should be verified clinically "
            "before any treatment decision is made."
        )

    # Per-flag quality sentences
    quality_notes = []
    if quality.get("is_blurry"):
        quality_notes.append("Image appears blurry, which may reduce prediction reliability.")
    if quality.get("is_dark"):
        quality_notes.append("Poor image visibility due to low brightness may affect accuracy.")
    if quality.get("is_low_contrast"):
        quality_notes.append("Low image contrast may obscure wound details and reduce accuracy.")

    parts = [severity, confidence_note] + quality_notes
    return " ".join(parts)
