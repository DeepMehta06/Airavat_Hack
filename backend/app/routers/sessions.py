from uuid import uuid4

from fastapi import APIRouter, HTTPException

from ..db import execute, fetch_all, fetch_one
from ..serializers import row_to_message, row_to_session, to_json


router = APIRouter(prefix="/api/sessions", tags=["sessions"])


@router.post("")
@router.post("/")
def create_session(data: dict):
    patient_id = data.get("patientId")
    worker_id = data.get("ashaWorkerId")
    if not patient_id or not worker_id:
        raise HTTPException(status_code=400, detail={"error": "patientId and ashaWorkerId required"})

    session_id = str(uuid4())
    execute(
        """
        INSERT INTO chat_sessions (id, patient_id, asha_worker_id, primary_concern)
        VALUES (?, ?, ?, ?)
        """,
        [session_id, patient_id, worker_id, data.get("primaryConcern")],
    )
    execute("UPDATE patients SET last_visit_date = CURRENT_TIMESTAMP WHERE id = ?", [patient_id])
    return {"id": session_id}


@router.get("")
@router.get("/")
def list_sessions(patientId: str):
    rows = fetch_all(
        "SELECT * FROM chat_sessions WHERE patient_id = ? ORDER BY started_at DESC",
        [patientId],
    )
    return [row_to_session(row) for row in rows]


@router.get("/{session_id}/messages")
def list_messages(session_id: str):
    rows = fetch_all(
        "SELECT * FROM chat_messages WHERE session_id = ? ORDER BY created_at ASC",
        [session_id],
    )
    return [row_to_message(row) for row in rows]


@router.post("/{session_id}/messages")
def create_message(session_id: str, data: dict):
    message_id = str(uuid4())
    execute(
        """
        INSERT INTO chat_messages
        (id, session_id, role, content, image_paths, audio_path, transcript,
         input_type, confidence_score, risk_level, checklist)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        [
            message_id,
            session_id,
            data.get("role"),
            data.get("content"),
            to_json(data.get("imagePaths"), []),
            data.get("audioPath"),
            data.get("transcript"),
            data.get("inputType") or "text",
            data.get("confidenceScore"),
            data.get("riskLevel"),
            to_json(data.get("checklist"), []),
        ],
    )
    if data.get("riskLevel"):
        execute(
            "UPDATE chat_sessions SET overall_risk_level = ? WHERE id = ?",
            [data["riskLevel"], session_id],
        )
    return {"id": message_id}


@router.post("/{session_id}/end")
def end_session(session_id: str, data: dict):
    execute(
        """
        UPDATE chat_sessions SET
          ended_at = CURRENT_TIMESTAMP,
          summary = ?,
          overall_risk_level = ?,
          risk_flags = ?
        WHERE id = ?
        """,
        [
            data.get("summary"),
            data.get("overallRiskLevel") or "low",
            to_json(data.get("riskFlags"), []),
            session_id,
        ],
    )
    return fetch_one("SELECT * FROM chat_sessions WHERE id = ?", [session_id]) or {"id": session_id}
