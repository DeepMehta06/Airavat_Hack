from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException

from ..db import execute, fetch_all, fetch_one
from ..serializers import PATIENT_COLUMNS, patient_db_values, row_to_patient


router = APIRouter(prefix="/api/patients", tags=["patients"])


def ensure_asha_worker(worker_id: str) -> None:
    execute(
        """
        INSERT OR IGNORE INTO asha_workers
        (id, name, phone, password_hash)
        VALUES (?, ?, ?, ?)
        """,
        [worker_id, "Community Health Worker", f"local:{worker_id}", "local"],
    )


@router.get("")
@router.get("/")
def list_patients(workerId: str):
    rows = fetch_all(
        "SELECT * FROM patients WHERE asha_worker_id = ? ORDER BY last_updated DESC",
        [workerId],
    )
    return [row_to_patient(row) for row in rows]


@router.get("/{patient_id}")
def get_patient(patient_id: str):
    row = fetch_one("SELECT * FROM patients WHERE id = ?", [patient_id])
    if not row:
        raise HTTPException(status_code=404, detail={"error": "Patient not found"})
    return row_to_patient(row)


@router.post("")
@router.post("/")
def create_patient(patient: dict):
    if not patient.get("id") or not patient.get("ashaWorkerId") or not patient.get("fullName"):
        raise HTTPException(status_code=400, detail={"error": "id, ashaWorkerId, fullName required"})

    ensure_asha_worker(patient["ashaWorkerId"])
    patient.setdefault("registrationDate", datetime.now(timezone.utc).isoformat())
    patient.setdefault("lastUpdated", datetime.now(timezone.utc).isoformat())
    patient.setdefault("bloodGroup", "unknown")
    patient.setdefault("status", "active")

    columns = [column for column, _, _ in PATIENT_COLUMNS]
    placeholders = ",".join("?" for _ in columns)
    execute(
        f"INSERT INTO patients ({','.join(columns)}) VALUES ({placeholders})",
        patient_db_values(patient),
    )
    return {"id": patient["id"]}


@router.put("/{patient_id}")
def update_patient(patient_id: str, patient: dict):
    patient["lastUpdated"] = datetime.now(timezone.utc).isoformat()
    assignments = [f"{column}=?" for column, _, _ in PATIENT_COLUMNS if column != "id"]
    values = patient_db_values(patient)[1:]
    values.append(patient_id)
    execute(f"UPDATE patients SET {','.join(assignments)} WHERE id=?", values)
    return {"id": patient_id}
