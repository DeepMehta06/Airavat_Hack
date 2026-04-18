import json
from typing import Any


def parse_json(value: Any, fallback: Any) -> Any:
    if value in (None, ""):
        return fallback
    try:
        return json.loads(value)
    except Exception:
        return fallback


def to_json(value: Any, fallback: Any) -> str:
    return json.dumps(value if value is not None else fallback)


def bool_to_int(value: Any) -> int:
    return 1 if bool(value) else 0


def row_to_patient(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "ashaWorkerId": row["asha_worker_id"],
        "fullName": row["full_name"],
        "dob": row.get("dob"),
        "ageYears": row.get("age_years"),
        "ageMonths": row.get("age_months"),
        "gender": row.get("gender") or "other",
        "maritalStatus": row.get("marital_status"),
        "aadharLast4": row.get("aadhar_last4"),
        "phone": row.get("phone"),
        "photoPath": row.get("photo_path"),
        "village": row.get("village"),
        "gramPanchayat": row.get("gram_panchayat"),
        "taluka": row.get("taluka"),
        "district": row.get("district"),
        "state": row.get("state"),
        "pinCode": row.get("pin_code"),
        "heightCm": row.get("height_cm"),
        "weightKg": row.get("weight_kg"),
        "bmi": row.get("bmi"),
        "bloodGroup": row.get("blood_group") or "unknown",
        "bpSystolic": row.get("bp_systolic"),
        "bpDiastolic": row.get("bp_diastolic"),
        "heartRateBpm": row.get("heart_rate_bpm"),
        "spo2Percent": row.get("spo2_percent"),
        "temperatureF": row.get("temperature_f"),
        "hemoglobinGpdl": row.get("hemoglobin_gpdl"),
        "bloodSugarFasting": row.get("blood_sugar_fasting"),
        "bloodSugarPP": row.get("blood_sugar_pp"),
        "occupation": row.get("occupation"),
        "educationLevel": row.get("education_level"),
        "incomeMonthlyINR": row.get("income_monthly_inr"),
        "dietType": row.get("diet_type"),
        "mealsPerDay": row.get("meals_per_day"),
        "waterSource": row.get("water_source"),
        "sanitation": row.get("sanitation"),
        "cookingFuel": row.get("cooking_fuel"),
        "tobaccoUse": row.get("tobacco_use"),
        "alcoholUse": row.get("alcohol_use"),
        "physicalActivity": row.get("physical_activity"),
        "sleepHours": row.get("sleep_hours"),
        "chiefComplaints": parse_json(row.get("chief_complaints"), []),
        "symptomDurationDays": row.get("symptom_duration_days"),
        "painScore": row.get("pain_score"),
        "currentMedications": parse_json(row.get("current_medications"), []),
        "knownAllergies": parse_json(row.get("known_allergies"), []),
        "chronicConditions": parse_json(row.get("chronic_conditions"), []),
        "pastSurgeries": parse_json(row.get("past_surgeries"), []),
        "pastHospitalizations": parse_json(row.get("past_hospitalizations"), []),
        "immunizationHistory": parse_json(row.get("immunization_history"), {}),
        "familyHistory": parse_json(row.get("family_history"), {}),
        "pesticideExposure": bool(row.get("pesticide_exposure")),
        "chemicalExposure": row.get("chemical_exposure"),
        "agriculturalWorker": bool(row.get("agricultural_worker")),
        "cropTypes": parse_json(row.get("crop_types"), []),
        "tbPatient": bool(row.get("tb_patient")),
        "tbTreatmentStart": row.get("tb_treatment_start"),
        "tbRegimen": row.get("tb_regimen"),
        "diabetic": bool(row.get("diabetic")),
        "hypertensive": bool(row.get("hypertensive")),
        "hasFootUlcer": bool(row.get("has_foot_ulcer")),
        "malnutritionGrade": row.get("malnutrition_grade"),
        "anemiaLevel": row.get("anemia_level"),
        "isPregnant": bool(row.get("is_pregnant")),
        "pregnancyWeeks": row.get("pregnancy_weeks"),
        "lmpDate": row.get("lmp_date"),
        "parity": row.get("parity"),
        "gravida": row.get("gravida"),
        "abortions": row.get("abortions"),
        "ancVisits": row.get("anc_visits"),
        "deliveryType": row.get("delivery_type"),
        "breastfeeding": bool(row.get("breastfeeding")),
        "registrationDate": row.get("registration_date"),
        "lastUpdated": row.get("last_updated"),
        "lastVisitDate": row.get("last_visit_date"),
        "ashaWorkerNotes": row.get("asha_worker_notes"),
        "status": row.get("status") or "active",
    }


PATIENT_COLUMNS = [
    ("id", "id", None),
    ("asha_worker_id", "ashaWorkerId", None),
    ("full_name", "fullName", None),
    ("dob", "dob", None),
    ("age_years", "ageYears", None),
    ("age_months", "ageMonths", None),
    ("gender", "gender", "other"),
    ("marital_status", "maritalStatus", None),
    ("aadhar_last4", "aadharLast4", None),
    ("phone", "phone", None),
    ("photo_path", "photoPath", None),
    ("village", "village", None),
    ("gram_panchayat", "gramPanchayat", None),
    ("taluka", "taluka", None),
    ("district", "district", None),
    ("state", "state", None),
    ("pin_code", "pinCode", None),
    ("height_cm", "heightCm", None),
    ("weight_kg", "weightKg", None),
    ("bmi", "bmi", None),
    ("blood_group", "bloodGroup", "unknown"),
    ("bp_systolic", "bpSystolic", None),
    ("bp_diastolic", "bpDiastolic", None),
    ("heart_rate_bpm", "heartRateBpm", None),
    ("spo2_percent", "spo2Percent", None),
    ("temperature_f", "temperatureF", None),
    ("hemoglobin_gpdl", "hemoglobinGpdl", None),
    ("blood_sugar_fasting", "bloodSugarFasting", None),
    ("blood_sugar_pp", "bloodSugarPP", None),
    ("occupation", "occupation", None),
    ("education_level", "educationLevel", None),
    ("income_monthly_inr", "incomeMonthlyINR", None),
    ("diet_type", "dietType", None),
    ("meals_per_day", "mealsPerDay", None),
    ("water_source", "waterSource", None),
    ("sanitation", "sanitation", None),
    ("cooking_fuel", "cookingFuel", None),
    ("tobacco_use", "tobaccoUse", "never"),
    ("alcohol_use", "alcoholUse", "never"),
    ("physical_activity", "physicalActivity", "light"),
    ("sleep_hours", "sleepHours", None),
    ("chief_complaints", "chiefComplaints", []),
    ("symptom_duration_days", "symptomDurationDays", None),
    ("pain_score", "painScore", None),
    ("current_medications", "currentMedications", []),
    ("known_allergies", "knownAllergies", []),
    ("chronic_conditions", "chronicConditions", []),
    ("past_surgeries", "pastSurgeries", []),
    ("past_hospitalizations", "pastHospitalizations", []),
    ("immunization_history", "immunizationHistory", {}),
    ("family_history", "familyHistory", {}),
    ("pesticide_exposure", "pesticideExposure", False),
    ("chemical_exposure", "chemicalExposure", None),
    ("agricultural_worker", "agriculturalWorker", False),
    ("crop_types", "cropTypes", []),
    ("tb_patient", "tbPatient", False),
    ("tb_treatment_start", "tbTreatmentStart", None),
    ("tb_regimen", "tbRegimen", None),
    ("diabetic", "diabetic", False),
    ("hypertensive", "hypertensive", False),
    ("has_foot_ulcer", "hasFootUlcer", False),
    ("malnutrition_grade", "malnutritionGrade", None),
    ("anemia_level", "anemiaLevel", None),
    ("is_pregnant", "isPregnant", False),
    ("pregnancy_weeks", "pregnancyWeeks", None),
    ("lmp_date", "lmpDate", None),
    ("parity", "parity", None),
    ("gravida", "gravida", None),
    ("abortions", "abortions", None),
    ("anc_visits", "ancVisits", None),
    ("delivery_type", "deliveryType", None),
    ("breastfeeding", "breastfeeding", False),
    ("registration_date", "registrationDate", None),
    ("last_updated", "lastUpdated", None),
    ("last_visit_date", "lastVisitDate", None),
    ("asha_worker_notes", "ashaWorkerNotes", None),
    ("status", "status", "active"),
]

JSON_FIELDS = {
    "chiefComplaints",
    "currentMedications",
    "knownAllergies",
    "chronicConditions",
    "pastSurgeries",
    "pastHospitalizations",
    "immunizationHistory",
    "familyHistory",
    "cropTypes",
}

BOOL_FIELDS = {
    "pesticideExposure",
    "agriculturalWorker",
    "tbPatient",
    "diabetic",
    "hypertensive",
    "hasFootUlcer",
    "isPregnant",
    "breastfeeding",
}


def patient_db_values(patient: dict[str, Any]) -> list[Any]:
    values: list[Any] = []
    for _, client_key, default in PATIENT_COLUMNS:
        value = patient.get(client_key, default)
        if client_key in JSON_FIELDS:
            value = to_json(value, default)
        elif client_key in BOOL_FIELDS:
            value = bool_to_int(value)
        values.append(value)
    return values


def row_to_session(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "patientId": row["patient_id"],
        "ashaWorkerId": row["asha_worker_id"],
        "startedAt": row.get("started_at"),
        "endedAt": row.get("ended_at"),
        "summary": row.get("summary"),
        "reportPath": row.get("report_path"),
        "primaryConcern": row.get("primary_concern"),
        "riskFlags": parse_json(row.get("risk_flags"), []),
        "overallRiskLevel": row.get("overall_risk_level"),
    }


def row_to_message(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "sessionId": row["session_id"],
        "role": row["role"],
        "content": row.get("content"),
        "imagePaths": parse_json(row.get("image_paths"), []),
        "audioPath": row.get("audio_path"),
        "transcript": row.get("transcript"),
        "inputType": row.get("input_type"),
        "confidenceScore": row.get("confidence_score"),
        "riskLevel": row.get("risk_level"),
        "checklist": parse_json(row.get("checklist"), []),
        "createdAt": row.get("created_at"),
    }


def row_to_vitals(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "patientId": row["patient_id"],
        "recordedAt": row.get("recorded_at"),
        "weightKg": row.get("weight_kg"),
        "bpSys": row.get("bp_sys"),
        "bpDia": row.get("bp_dia"),
        "heartRate": row.get("heart_rate"),
        "spo2": row.get("spo2"),
        "temperatureF": row.get("temperature_f"),
        "hemoglobin": row.get("hemoglobin"),
        "bloodSugarF": row.get("blood_sugar_f"),
        "bloodSugarPP": row.get("blood_sugar_pp"),
        "notes": row.get("notes"),
    }
