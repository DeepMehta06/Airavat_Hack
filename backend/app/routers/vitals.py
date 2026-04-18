from uuid import uuid4

from fastapi import APIRouter

from ..db import execute, fetch_all
from ..serializers import row_to_vitals


router = APIRouter(prefix="/api/patients", tags=["vitals"])


@router.post("/{patient_id}/vitals")
def create_vitals(patient_id: str, data: dict):
    vital_id = str(uuid4())
    execute(
        """
        INSERT INTO vitals_history
        (id, patient_id, weight_kg, bp_sys, bp_dia, heart_rate, spo2,
         temperature_f, hemoglobin, blood_sugar_f, blood_sugar_pp, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        [
            vital_id,
            patient_id,
            data.get("weightKg"),
            data.get("bpSys"),
            data.get("bpDia"),
            data.get("heartRate"),
            data.get("spo2"),
            data.get("temperatureF"),
            data.get("hemoglobin"),
            data.get("bloodSugarF"),
            data.get("bloodSugarPP"),
            data.get("notes"),
        ],
    )
    execute(
        """
        UPDATE patients SET
          weight_kg = COALESCE(?, weight_kg),
          bp_systolic = COALESCE(?, bp_systolic),
          bp_diastolic = COALESCE(?, bp_diastolic),
          heart_rate_bpm = COALESCE(?, heart_rate_bpm),
          spo2_percent = COALESCE(?, spo2_percent),
          temperature_f = COALESCE(?, temperature_f),
          hemoglobin_gpdl = COALESCE(?, hemoglobin_gpdl),
          blood_sugar_fasting = COALESCE(?, blood_sugar_fasting),
          blood_sugar_pp = COALESCE(?, blood_sugar_pp),
          last_updated = CURRENT_TIMESTAMP
        WHERE id = ?
        """,
        [
            data.get("weightKg"),
            data.get("bpSys"),
            data.get("bpDia"),
            data.get("heartRate"),
            data.get("spo2"),
            data.get("temperatureF"),
            data.get("hemoglobin"),
            data.get("bloodSugarF"),
            data.get("bloodSugarPP"),
            patient_id,
        ],
    )
    return {"id": vital_id}


@router.get("/{patient_id}/vitals")
def list_vitals(patient_id: str):
    rows = fetch_all(
        "SELECT * FROM vitals_history WHERE patient_id = ? ORDER BY recorded_at DESC",
        [patient_id],
    )
    return [row_to_vitals(row) for row in rows]
