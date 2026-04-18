import base64
import json
import os
import re
import subprocess
import tempfile
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from random import random
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, Header, HTTPException

from ..auth import load_user_from_db, require_user, users_by_id, verify_access_token
from ..db import execute, fetch_all
from ..serializers import to_json


router = APIRouter(tags=["misc"])
session_storage: dict[str, dict] = {}
SUPPORTED_IMAGE_MODES = {"skin", "wound", "multi"}
MAX_GOSSIP_PACKETS = 500


def _env_int(name: str, default: int) -> int:
    raw = os.getenv(name)
    if raw is None:
        return default
    try:
        value = int(raw)
    except (TypeError, ValueError):
        return default
    return value if value > 0 else default


MAX_TRANSCRIPT_CHARS = _env_int("CONVERSATION_MAX_TRANSCRIPT_CHARS", 16000)
MAX_AUDIO_DATA_URI_CHARS = _env_int("CONVERSATION_MAX_AUDIO_DATA_URI_CHARS", 250000)
MAX_AUDIO_SYNTHESIS_TEXT_CHARS = _env_int("CONVERSATION_MAX_AUDIO_TEXT_CHARS", 280)


def coerce_bool(value: object, default: bool = False) -> bool:
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return bool(value)
    if isinstance(value, str):
        normalized = value.strip().lower()
        if normalized in {"1", "true", "yes", "y", "on"}:
            return True
        if normalized in {"0", "false", "no", "n", "off"}:
            return False
    return default


def resolve_optional_user(authorization: str | None = Header(default=None)) -> dict:
    fallback_user = {
        "id": "local-chw",
        "phoneNumber": "",
        "name": "Local CHW",
        "language": "en",
    }

    if not authorization or not authorization.startswith("Bearer "):
        return fallback_user

    payload = verify_access_token(authorization[7:])
    if not payload:
        return fallback_user

    user_id = payload.get("userId")
    phone_number = payload.get("phoneNumber")

    user = users_by_id.get(user_id) if user_id else None
    if not user:
        user = load_user_from_db(user_id=user_id, phone_number=phone_number)

    return user or fallback_user


def normalize_gossip_packet(packet: dict, relay_user_id: str) -> dict:
    packet_id = packet.get("packetId") or f"gossip_{int(datetime.now(timezone.utc).timestamp() * 1000)}"
    chw_id = packet.get("chwId") or relay_user_id or "local-chw"
    created_at = packet.get("createdAt") or datetime.now(timezone.utc).isoformat()
    overrides = packet.get("overrides") if isinstance(packet.get("overrides"), list) else []
    heuristics = packet.get("heuristics") if isinstance(packet.get("heuristics"), dict) else {"byDevice": {}}

    return {
        "packetId": packet_id,
        "chwId": chw_id,
        "createdAt": created_at,
        "overrides": overrides,
        "heuristics": heuristics,
        "receivedAt": datetime.now(timezone.utc).isoformat(),
        "relayBy": relay_user_id,
    }


def persist_gossip_packet(packet: dict) -> None:
    execute(
        """
        INSERT OR REPLACE INTO gossip_packets
        (packet_id, chw_id, created_at, received_at, relay_by, payload)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        [
            packet.get("packetId"),
            packet.get("chwId"),
            packet.get("createdAt"),
            packet.get("receivedAt"),
            packet.get("relayBy"),
            json.dumps(packet, ensure_ascii=False),
        ],
    )


def trim_old_gossip_packets(max_rows: int = MAX_GOSSIP_PACKETS) -> None:
    execute(
        """
        DELETE FROM gossip_packets
        WHERE packet_id NOT IN (
          SELECT packet_id
          FROM gossip_packets
          ORDER BY received_at DESC
          LIMIT ?
        )
        """,
        [max_rows],
    )


@router.get("/api/ping")
def ping():
    import os

    return {"message": os.getenv("PING_MESSAGE", "ping")}


@router.get("/api/health")
def health():
    return {"status": "ok", "time": datetime.now(timezone.utc).isoformat()}


@router.get("/api/demo")
def demo():
    return {"message": "Hello from FastAPI backend"}


@router.post("/api/conversation/next-turn")
def conversation_next_turn(payload: dict):
    transcript = str(payload.get("transcript") or "").strip()
    if not transcript:
        raise HTTPException(status_code=400, detail={"error": "transcript is required"})
    if len(transcript) > MAX_TRANSCRIPT_CHARS:
        raise HTTPException(
            status_code=413,
            detail={"error": f"transcript exceeds max length ({MAX_TRANSCRIPT_CHARS} characters)"},
        )

    language = str(payload.get("language") or "en").strip().lower()
    session_id = str(payload.get("sessionId") or "default").strip() or "default"
    llm_model = str(payload.get("llmModel") or os.getenv("INTAKE_LLM_MODEL", "llama3")).strip()
    llm_timeout = float(payload.get("llmTimeout") or os.getenv("OLLAMA_TIMEOUT_SECONDS", "60"))
    max_turns = int(payload.get("maxTurns") or 6)
    include_audio = coerce_bool(payload.get("includeAudio"), default=False)

    state_key = f"conversation::{session_id}"
    state = session_storage.setdefault(
        state_key,
        {
            "turnCount": 0,
            "askedQuestions": [],
            "lastQuestion": "",
            "lastTranscript": "",
        },
    )

    # Reset in-memory state if transcript was cleared for a fresh conversation.
    if not transcript and state.get("lastTranscript"):
        state.update({"turnCount": 0, "askedQuestions": [], "lastQuestion": "", "lastTranscript": ""})

    state["turnCount"] = int(state.get("turnCount") or 0) + 1
    current_turn = int(state.get("turnCount") or 1)
    state["lastTranscript"] = transcript

    missing_fields = detect_missing_conversation_fields(transcript)
    asked_questions = state.get("askedQuestions") if isinstance(state.get("askedQuestions"), list) else []
    asked_questions = [str(item) for item in asked_questions if isinstance(item, str)]

    doctor_question = build_llm_counter_question(
        transcript=transcript,
        language=language,
        missing_fields=missing_fields,
        asked_questions=asked_questions,
        turn_count=current_turn,
        max_turns=max_turns,
        model=llm_model,
        timeout_sec=llm_timeout,
    )

    blocked = {item.strip().lower() for item in asked_questions if item.strip()}
    last_question = str(state.get("lastQuestion") or "").strip().lower()
    if last_question:
        blocked.add(last_question)

    if not doctor_question:
        doctor_question = select_counter_question_with_skip(missing_fields, blocked)
    elif doctor_question.strip().lower() in blocked:
        doctor_question = select_counter_question_with_skip(missing_fields, blocked)

    if not missing_fields or current_turn >= max_turns:
        doctor_question = "Is there anything you'd like to update before we finalize?"

    state["lastQuestion"] = doctor_question
    state["askedQuestions"] = (asked_questions + [doctor_question])[-12:]

    audio_base64 = None
    audio_error = None
    if include_audio:
        audio_base64, audio_error = synthesize_with_piper(doctor_question, language)

    return {
        "success": True,
        "doctorQuestion": doctor_question,
        "missingFields": missing_fields,
        "audioBase64": audio_base64,
        "audioMimeType": "audio/wav" if audio_base64 else None,
        "audioError": audio_error,
    }


@router.post("/api/gossip/apply")
def gossip_apply(payload: dict, user: dict = Depends(resolve_optional_user)):
    packet = payload.get("packet") if isinstance(payload.get("packet"), dict) else payload
    if not isinstance(packet, dict):
        raise HTTPException(
            status_code=400,
            detail={"success": False, "applied": 0, "message": "Invalid packet payload"},
        )

    normalized = normalize_gossip_packet(packet, user.get("id", "local-chw"))
    persist_gossip_packet(normalized)
    trim_old_gossip_packets()

    return {
        "success": True,
        "applied": 1,
        "message": "Gossip packet stored for sync distribution",
        "packetId": normalized["packetId"],
    }


@router.get("/api/gossip/export")
def gossip_export(limit: int = 20, excludeChwId: str | None = None, since: str | None = None):
    normalized_limit = max(1, min(limit, 100))

    since_dt = parse_iso_datetime(since)
    sql = "SELECT payload FROM gossip_packets WHERE 1=1"
    params: list[object] = []

    if excludeChwId:
        sql += " AND chw_id != ?"
        params.append(excludeChwId)
    if since_dt:
        sql += " AND created_at >= ?"
        params.append(since_dt.isoformat())

    sql += " ORDER BY created_at DESC LIMIT ?"
    params.append(normalized_limit)

    rows = fetch_all(sql, params)
    packets: list[dict] = []
    for row in rows:
        payload_raw = row.get("payload")
        if not isinstance(payload_raw, str):
            continue
        try:
            parsed = json.loads(payload_raw)
            if isinstance(parsed, dict):
                packets.append(parsed)
        except json.JSONDecodeError:
            continue

    return {
        "success": True,
        "packets": packets,
        "message": "Gossip packets ready",
    }


def determine_mock_risk(input_data: dict) -> str:
    symptom_count = len(input_data.get("symptoms") or [])
    has_vitals = bool(input_data.get("vitals"))
    if symptom_count >= 5 and has_vitals:
        return "High"
    if symptom_count >= 3:
        return "Medium"
    return "Low"


def identify_missing_data(input_data: dict) -> list[str]:
    missing: list[str] = []
    vitals = input_data.get("vitals") or {}
    if not vitals.get("bloodPressure"):
        missing.append("Blood pressure not recorded")
    if not vitals.get("temperature"):
        missing.append("Temperature not recorded")
    if not vitals.get("heartRate"):
        missing.append("Heart rate not recorded")
    if not input_data.get("symptoms"):
        missing.append("No symptoms documented")
    return missing


def mock_agent_outputs() -> list[dict]:
    return [
        {
            "agentName": "Maternal Hemorrhage",
            "riskLevel": "Low",
            "confidence": 0.8,
            "explanation": "No hemorrhage risk factors detected.",
            "recommendations": ["Continue monitoring"],
            "urgency": "routine",
            "missingData": [],
        },
        {
            "agentName": "TB Adherence",
            "riskLevel": "Low",
            "confidence": 0.75,
            "explanation": "No TB-related symptoms identified.",
            "recommendations": ["Standard monitoring"],
            "adherenceScore": 90,
            "relapseRiskScore": 10,
            "urgency": "routine",
            "missingData": [],
        },
        {
            "agentName": "Pesticide Exposure",
            "riskLevel": "Low",
            "confidence": 0.70,
            "explanation": "No acute pesticide exposure symptoms.",
            "recommendations": ["Standard precautions"],
            "poisoningProbability": 0.05,
            "urgency": "routine",
            "missingData": [],
        },
    ]


TRANSCRIPT_SYMPTOM_KEYWORDS: dict[str, list[str]] = {
    "fever": ["fever", "bukhar", "jwar"],
    "cough": ["cough", "khansi"],
    "difficulty breathing": ["breathing", "shortness of breath", "saans", "breathless"],
    "dizziness": ["dizziness", "chakkar", "giddiness"],
    "heavy bleeding": ["heavy bleeding", "bleeding", "blood loss"],
    "abdominal pain": ["abdominal pain", "stomach pain", "pet dard"],
    "vomiting": ["vomiting", "vomit", "ulti"],
    "nausea": ["nausea", "queasy"],
    "diarrhea": ["diarrhea", "loose motion", "dast"],
    "foot ulcer": ["foot ulcer", "wound", "non healing wound", "ulcer"],
    "skin rash": ["rash", "itching", "lesion", "skin patch"],
    "night sweats": ["night sweats", "raat ko pasina"],
    "weight loss": ["weight loss", "wajan kam"],
}

RISK_FACTOR_KEYWORDS: dict[str, list[str]] = {
    "pregnancy": ["pregnant", "pregnancy", "trimester"],
    "diabetes": ["diabetes", "diabetic", "sugar"],
    "tb_history": ["tb", "tuberculosis"],
    "pesticide_exposure": ["pesticide", "spray", "chemical exposure"],
    "postpartum": ["postpartum", "after delivery", "recent delivery"],
}

SEVERITY_KEYWORDS = {
    "high": ["severe", "very high", "intense", "extreme", "critical"],
    "moderate": ["moderate", "persistent", "repeated"],
}

CRITICAL_SYMPTOMS = {
    "heavy bleeding",
    "difficulty breathing",
    "loss of consciousness",
    "foot ulcer",
}

CONVERSATION_FIELD_ORDER = [
    "age",
    "gender",
    "pregnancy",
    "symptoms",
    "duration",
    "severity",
    "danger_signs",
    "medical_history",
    "lifestyle",
    "accessibility",
    "vitals",
]

COUNTER_QUESTION_BY_FIELD: dict[str, str] = {
    "age": "What is the patient's age?",
    "gender": "What is the patient's gender?",
    "pregnancy": "Is the patient currently pregnant?",
    "symptoms": "Please tell me the patient's main symptoms.",
    "duration": "How long have these symptoms been present?",
    "severity": "How severe is it right now: mild, moderate, or severe?",
    "danger_signs": "Any danger signs like heavy bleeding, breathing difficulty, chest pain, or fainting?",
    "medical_history": "Any medical history like diabetes, blood pressure, TB, or recent surgery?",
    "lifestyle": "Any lifestyle details like smoking, alcohol, pesticide exposure, or cooking fuel type?",
    "accessibility": "Is the condition worsening, and can the patient reach a hospital if needed?",
    "vitals": "Do you have current vitals like blood pressure, temperature, or heart rate?",
}

INTAKE_SYSTEM_PROMPT = """You are a medical intake assistant.

Your goal:
Collect all required patient information within 5-6 turns.

Rules:
- Ask questions in SMALL GROUPS (2-3 related questions only)
- DO NOT ask too many questions in one turn
- Keep each response under 2-3 lines
- Be conversational, not overwhelming
- Do NOT repeat questions
- Do NOT mention JSON

Structure your flow:

Turn 1:
- Basic info (age, gender, pregnancy)

Turn 2:
- Symptoms + duration

Turn 3:
- Danger signs

Turn 4:
- Medical history

Turn 5:
- Lifestyle + accessibility

Final:
- Ask if anything to update

IMPORTANT:
If you ask more than 3 questions at once, your response is incorrect.

Each question should feel like a natural conversation, not a checklist.

At the end, ask exactly:
"Is there anything you'd like to update before we finalize?"

Return only the next doctor question(s) text.
"""


def build_language_instruction(language: str) -> str:
    return "Respond in simple Hindi (Devanagari)." if language.startswith("hi") else "Respond in English."


def normalize_question_text(text: str) -> str:
    cleaned = text.strip()
    cleaned = re.sub(r"^doctor\s*:\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = cleaned.replace("```", "").strip()
    cleaned = re.sub(r"\s+", " ", cleaned)
    # Keep questions short enough for turn-taking and TTS.
    return cleaned[:320].strip()


def build_runtime_instruction(missing_fields: list[str], turn_count: int, max_turns: int) -> str:
    if turn_count >= max_turns:
        return "Ask exactly: Is there anything you'd like to update before we finalize?"

    if not missing_fields:
        return "Ask exactly: Is there anything you'd like to update before we finalize?"

    turns_left = max(0, max_turns - turn_count)
    return (
        "Focus on the highest-priority missing fields first, without repeating already asked prompts. "
        f"Missing fields now: {', '.join(missing_fields)}. "
        f"Turn budget left: {turns_left}."
    )


def call_ollama_generate(model: str, prompt: str, timeout_sec: float) -> str | None:
    ollama_url = os.getenv("OLLAMA_URL", "http://localhost:11434/api/generate")
    body = json.dumps(
        {
            "model": model,
            "prompt": prompt,
            "stream": False,
        }
    ).encode("utf-8")

    request = urllib.request.Request(ollama_url, data=body, method="POST")
    request.add_header("Content-Type", "application/json")
    request.add_header("Content-Length", str(len(body)))

    try:
        with urllib.request.urlopen(request, timeout=max(5.0, timeout_sec)) as response:
            raw = response.read().decode("utf-8", errors="replace")
    except Exception:
        return None

    try:
        payload = json.loads(raw) if raw.strip() else {}
    except json.JSONDecodeError:
        return None

    value = payload.get("response")
    return str(value).strip() if isinstance(value, str) else None


def select_counter_question_with_skip(missing_fields: list[str], blocked_questions: set[str]) -> str:
    for field in CONVERSATION_FIELD_ORDER:
        if field not in missing_fields:
            continue
        candidate = COUNTER_QUESTION_BY_FIELD[field]
        if candidate.strip().lower() not in blocked_questions:
            return candidate
    return select_counter_question(missing_fields)


def build_llm_counter_question(
    transcript: str,
    language: str,
    missing_fields: list[str],
    asked_questions: list[str],
    turn_count: int,
    max_turns: int,
    model: str,
    timeout_sec: float,
) -> str | None:
    runtime_instruction = build_runtime_instruction(missing_fields, turn_count, max_turns)
    prompt = "\n\n".join(
        [
            INTAKE_SYSTEM_PROMPT.strip(),
            build_language_instruction(language),
            runtime_instruction,
            f"Previously asked questions: {asked_questions[-6:]}",
            f"Current transcript: {transcript}",
            "Doctor:",
        ]
    )

    response = call_ollama_generate(model=model, prompt=prompt, timeout_sec=timeout_sec)
    if not response:
        return None

    normalized = normalize_question_text(response)
    return normalized or None

DEFAULT_EN_PIPER_MODEL = "en_US-lessac-medium.onnx"
DEFAULT_HI_PIPER_MODEL = "hi_IN-rohan-medium.onnx"


def dedupe_preserve_order(values: list[str]) -> list[str]:
    seen: set[str] = set()
    ordered: list[str] = []
    for value in values:
        key = value.strip().lower()
        if not key or key in seen:
            continue
        seen.add(key)
        ordered.append(value.strip())
    return ordered


def detect_missing_conversation_fields(transcript: str) -> list[str]:
    text = transcript.lower().strip()
    if not text:
        return [
            "age",
            "gender",
            "pregnancy",
            "symptoms",
            "duration",
            "severity",
            "danger_signs",
            "medical_history",
            "lifestyle",
            "accessibility",
            "vitals",
        ]

    parsed = parse_transcript(text)
    missing: list[str] = []

    age_present = re.search(r"\b(age\s*\d{1,3}|\d{1,3}\s*(years|yrs|year)\s*old)\b", text) is not None
    if not age_present:
        missing.append("age")

    gender_present = re.search(r"\b(male|female|man|woman|boy|girl)\b", text) is not None
    if not gender_present:
        missing.append("gender")

    gender_is_female = re.search(r"\b(female|woman|girl)\b", text) is not None
    pregnancy_info_present = re.search(
        r"\b(pregnan|not pregnant|not-pregnant|no pregnancy|not expecting|expecting|gestation|trimester)\b",
        text,
    ) is not None
    if gender_is_female and not pregnancy_info_present:
        missing.append("pregnancy")

    has_freeform_symptom_signal = re.search(
        r"\b(symptom|pain|ache|fever|cough|cold|rash|itch|vomit|nausea|dizzy|weak|breathless|breathing|wound|ulcer)\b",
        text,
    ) is not None
    if not parsed.get("symptoms") and not has_freeform_symptom_signal:
        missing.append("symptoms")

    duration_present = parse_duration(text) is not None or re.search(r"\b(today|yesterday|since)\b", text) is not None
    if not duration_present:
        missing.append("duration")

    severity_present = any(token in text for token in ["mild", "moderate", "severe", "very severe", "extreme"])
    if not severity_present:
        missing.append("severity")

    has_bp = re.search(r"\b\d{2,3}\s*/\s*\d{2,3}\b", text) is not None
    has_temp = re.search(r"\b\d{2,3}(?:\.\d+)?\s*(?:f|c|fahrenheit|celsius|degree)\b", text) is not None
    has_hr = re.search(r"\b(heart\s*rate|pulse)\s*\d{2,3}\b", text) is not None

    has_danger_signs = any(
        token in text
        for token in [
            "heavy bleeding",
            "bleeding",
            "breathing difficulty",
            "shortness of breath",
            "fainting",
            "unconscious",
            "chest pain",
        ]
    )
    has_danger_signs_negative = re.search(
        r"\b(no danger signs|no bleeding|no chest pain|no fainting|no breathing difficulty|no shortness of breath)\b",
        text,
    ) is not None
    if not (has_danger_signs or has_danger_signs_negative):
        missing.append("danger_signs")

    has_medical_history = re.search(
        r"\b(diabetes|diabetic|blood pressure|hypertension|tb|tuberculosis|surgery|operation|no medical history|medical history)\b",
        text,
    ) is not None
    if not has_medical_history:
        missing.append("medical_history")

    has_lifestyle = re.search(
        r"\b(smoking|smoker|alcohol|drinks|tobacco|pesticide|spray|cooking fuel|lpg|wood|biomass)\b",
        text,
    ) is not None
    if not has_lifestyle:
        missing.append("lifestyle")

    has_accessibility = re.search(
        r"\b(worsening|getting worse|improving|can visit hospital|cannot visit hospital|transport|reach hospital)\b",
        text,
    ) is not None
    if not has_accessibility:
        missing.append("accessibility")

    if not (has_bp or has_temp or has_hr):
        missing.append("vitals")

    ordered_missing: list[str] = []
    for field in CONVERSATION_FIELD_ORDER:
        if field in missing:
            ordered_missing.append(field)
    return ordered_missing


def select_counter_question(missing_fields: list[str]) -> str:
    for field in CONVERSATION_FIELD_ORDER:
        if field in missing_fields:
            return COUNTER_QUESTION_BY_FIELD[field]
    return "Thank you. If there is anything else important, please add it before stopping the conversation."


def resolve_piper_paths(language: str) -> tuple[Path | None, Path | None, str | None]:
    configured_executable = os.getenv("PIPER_EXECUTABLE_PATH")
    configured_dir = os.getenv("PIPER_DIR")

    exe_path: Path | None = None
    if configured_executable:
        exe_path = Path(configured_executable).expanduser()
    elif configured_dir:
        base_dir = Path(configured_dir).expanduser()
        exe_path = base_dir / ("piper.exe" if os.name == "nt" else "piper")
    else:
        default_download_dir = Path.home() / "Downloads" / "piper_windows_amd64" / "piper"
        candidate = default_download_dir / "piper.exe"
        if candidate.exists():
            exe_path = candidate

    if not exe_path or not exe_path.exists():
        return None, None, "Piper executable not found"

    model_env = "PIPER_MODEL_HI" if language.startswith("hi") else "PIPER_MODEL_EN"
    configured_model = os.getenv(model_env)
    if configured_model:
        model_path = Path(configured_model).expanduser()
        if not model_path.is_absolute():
            model_path = exe_path.parent / model_path
    else:
        default_model = DEFAULT_HI_PIPER_MODEL if language.startswith("hi") else DEFAULT_EN_PIPER_MODEL
        model_path = exe_path.parent / default_model

    if not model_path.exists():
        return exe_path, None, f"Piper model not found: {model_path.name}"

    return exe_path, model_path, None


def synthesize_with_piper(question_text: str, language: str) -> tuple[str | None, str | None]:
    cleaned = " ".join(question_text.strip().split())
    if not cleaned:
        return None, "No text to synthesize"

    if len(cleaned) > MAX_AUDIO_SYNTHESIS_TEXT_CHARS:
        truncated = cleaned[:MAX_AUDIO_SYNTHESIS_TEXT_CHARS]
        cleaned = truncated.rsplit(" ", 1)[0] or truncated

    exe_path, model_path, resolve_error = resolve_piper_paths(language)
    if resolve_error or not exe_path or not model_path:
        return None, resolve_error or "Piper setup unavailable"

    temp_file: str | None = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=".wav") as output_file:
            temp_file = output_file.name

        command = [str(exe_path), "--model", str(model_path), "--output_file", temp_file]
        result = subprocess.run(
            command,
            input=cleaned,
            text=True,
            capture_output=True,
            timeout=30,
            check=False,
        )

        if result.returncode != 0:
            stderr_message = (result.stderr or "").strip() or "Piper command failed"
            return None, stderr_message

        if not temp_file or not os.path.exists(temp_file):
            return None, "Piper did not produce audio output"

        with open(temp_file, "rb") as audio_file:
            audio_bytes = audio_file.read()

        if not audio_bytes:
            return None, "Generated audio file is empty"

        encoded = base64.b64encode(audio_bytes).decode("ascii")
        data_uri = f"data:audio/wav;base64,{encoded}"
        if len(data_uri) > MAX_AUDIO_DATA_URI_CHARS:
            return (
                None,
                f"Generated audio too large ({len(data_uri)} chars). Increase CONVERSATION_MAX_AUDIO_DATA_URI_CHARS to allow it.",
            )
        return data_uri, None
    except Exception as exc:
        return None, str(exc)
    finally:
        if temp_file and os.path.exists(temp_file):
            try:
                os.remove(temp_file)
            except OSError:
                pass


def parse_duration(transcript: str) -> str | None:
    match = re.search(r"(\d+)\s*(hour|hours|day|days|week|weeks|month|months)", transcript, flags=re.IGNORECASE)
    if not match:
        return None
    quantity = match.group(1)
    unit = match.group(2).lower()
    return f"{quantity} {unit}"


def infer_severity(transcript: str) -> str:
    text = transcript.lower()
    if any(keyword in text for keyword in SEVERITY_KEYWORDS["high"]):
        return "high"
    if any(keyword in text for keyword in SEVERITY_KEYWORDS["moderate"]):
        return "moderate"
    return "low"


def parse_transcript(transcript: str) -> dict:
    text = transcript.lower()
    symptoms: list[str] = []
    for symptom, keywords in TRANSCRIPT_SYMPTOM_KEYWORDS.items():
        if any(keyword in text for keyword in keywords):
            symptoms.append(symptom)

    risk_factors: list[str] = []
    for factor, keywords in RISK_FACTOR_KEYWORDS.items():
        if any(keyword in text for keyword in keywords):
            risk_factors.append(factor)

    preliminary_flags: list[str] = []
    if any(symptom in symptoms for symptom in CRITICAL_SYMPTOMS):
        preliminary_flags.append("critical_symptom_detected")
    if "pregnancy" in risk_factors and "heavy bleeding" in symptoms:
        preliminary_flags.append("maternal_emergency_possible")
    if "tb_history" in risk_factors and "cough" in symptoms:
        preliminary_flags.append("tb_followup_required")

    return {
        "symptoms": dedupe_preserve_order(symptoms),
        "duration": parse_duration(transcript),
        "severity": infer_severity(transcript),
        "contextualNotes": transcript.strip(),
        "riskFactors": dedupe_preserve_order(risk_factors),
        "preliminaryFlags": dedupe_preserve_order(preliminary_flags),
    }


def normalize_conversation_evidence(request_payload: dict, input_data: dict) -> dict:
    evidence = request_payload.get("voiceEvidence") if isinstance(request_payload.get("voiceEvidence"), dict) else {}
    input_voice = input_data.get("voiceEvidence") if isinstance(input_data.get("voiceEvidence"), dict) else {}

    transcript = ""
    if isinstance(evidence.get("transcript"), str):
        transcript = evidence["transcript"].strip()
    if not transcript and isinstance(input_voice.get("transcript"), str):
        transcript = input_voice["transcript"].strip()
    if not transcript and isinstance(request_payload.get("transcript"), str):
        transcript = str(request_payload.get("transcript")).strip()
    if not transcript and isinstance(input_data.get("notes"), str):
        transcript = str(input_data.get("notes")).strip()

    confidence_raw = evidence.get("confidence", input_voice.get("confidence", 70))
    try:
        confidence = float(confidence_raw)
    except (TypeError, ValueError):
        confidence = 70.0

    source_raw = evidence.get("source", input_voice.get("source", "text"))
    source = str(source_raw).lower()
    if source not in {"voice", "text"}:
        source = "voice" if source in {"groq_whisper", "local_whisper"} else "text"

    return {
        "transcript": transcript,
        "confidence": round(clamp(confidence, 0.0, 100.0), 2),
        "source": source,
        "capturedAt": datetime.now(timezone.utc).isoformat(),
    }


def build_structured_profile(input_data: dict, conversation_evidence: dict) -> tuple[dict, dict]:
    transcript = str(conversation_evidence.get("transcript") or "").strip()
    parsed = parse_transcript(transcript) if transcript else {
        "symptoms": [],
        "duration": None,
        "severity": "low",
        "contextualNotes": "",
        "riskFactors": [],
        "preliminaryFlags": [],
    }

    input_symptoms = input_data.get("symptoms") if isinstance(input_data.get("symptoms"), list) else []
    input_symptoms = [str(item) for item in input_symptoms if isinstance(item, str)]
    profile_symptoms = dedupe_preserve_order(input_symptoms + parsed["symptoms"])

    vitals = input_data.get("vitals") if isinstance(input_data.get("vitals"), dict) else {}
    input_notes = str(input_data.get("notes") or "").strip()
    combined_notes = "\n".join(part for part in [input_notes, parsed["contextualNotes"]] if part).strip()

    input_risk_factors = input_data.get("riskFactors") if isinstance(input_data.get("riskFactors"), list) else []
    input_risk_factors = [str(item) for item in input_risk_factors if isinstance(item, str)]

    input_flags = input_data.get("preliminaryFlags") if isinstance(input_data.get("preliminaryFlags"), list) else []
    input_flags = [str(item) for item in input_flags if isinstance(item, str)]

    structured_profile = {
        "symptoms": profile_symptoms,
        "vitals": vitals,
        "notes": combined_notes,
        "riskFactors": dedupe_preserve_order(input_risk_factors + parsed["riskFactors"]),
        "preliminaryFlags": dedupe_preserve_order(input_flags + parsed["preliminaryFlags"]),
        "duration": parsed["duration"],
        "severity": parsed["severity"],
    }

    canonical_input = {
        **input_data,
        "symptoms": structured_profile["symptoms"],
        "vitals": structured_profile["vitals"],
        "notes": structured_profile["notes"],
        "voiceEvidence": conversation_evidence,
        "timestamp": input_data.get("timestamp") or datetime.now(timezone.utc).isoformat(),
    }

    return structured_profile, canonical_input


def risk_to_urgency(risk_level: str) -> str:
    normalized = normalize_risk_level(risk_level)
    if normalized == "High":
        return "emergency"
    if normalized == "Medium":
        return "urgent"
    return "routine"


def model_output(
    agent_name: str,
    risk_level: str,
    confidence: float,
    explanation: str,
    recommendations: list[str],
    missing_data: list[str],
) -> dict:
    normalized_risk = normalize_risk_level(risk_level)
    return {
        "agentName": agent_name,
        "riskLevel": normalized_risk,
        "confidence": round(clamp(confidence, 25.0, 98.0), 2),
        "explanation": explanation,
        "recommendations": recommendations,
        "urgency": risk_to_urgency(normalized_risk),
        "missingData": missing_data,
    }


def image_risk_hint(image_analysis: dict) -> str:
    risk_value = str(image_analysis.get("riskLevel") or "").lower()
    summary = str(image_analysis.get("summary") or "").lower()
    if any(token in risk_value for token in ["high", "severe"]) or "high" in summary:
        return "High"
    if any(token in risk_value for token in ["medium", "moderate"]) or "moderate" in summary:
        return "Medium"
    return "Low"


def run_rule_based_models(profile: dict, image_analysis: dict) -> list[dict]:
    symptoms = [str(item).lower() for item in profile.get("symptoms") or []]
    risk_factors = {str(item).lower() for item in profile.get("riskFactors") or []}
    preliminary_flags = {str(item).lower() for item in profile.get("preliminaryFlags") or []}

    maternal_risk = "Low"
    maternal_explanation = "No maternal emergency indicators identified."
    if "heavy bleeding" in symptoms or "maternal_emergency_possible" in preliminary_flags:
        maternal_risk = "High"
        maternal_explanation = "Heavy bleeding indicator detected in conversation/profile evidence."
    elif "pregnancy" in risk_factors and (
        "dizziness" in symptoms or "abdominal pain" in symptoms
    ):
        maternal_risk = "Medium"
        maternal_explanation = "Pregnancy with concerning symptoms requires urgent follow-up."

    tb_signals = sum(
        1
        for keyword in ["cough", "night sweats", "weight loss", "fever"]
        if keyword in symptoms
    )
    tb_risk = "High" if tb_signals >= 3 else "Medium" if tb_signals >= 2 else "Low"
    tb_explanation = (
        "Multiple TB adherence/red-flag symptoms detected."
        if tb_risk != "Low"
        else "No strong TB risk pattern detected from available evidence."
    )

    pesticide_risk = "Low"
    pesticide_explanation = "No strong pesticide exposure pattern detected."
    if "pesticide_exposure" in risk_factors and (
        "vomiting" in symptoms or "nausea" in symptoms or "dizziness" in symptoms
    ):
        pesticide_risk = "High"
        pesticide_explanation = "Exposure history with acute compatible symptoms detected."
    elif "pesticide_exposure" in risk_factors:
        pesticide_risk = "Medium"
        pesticide_explanation = "Exposure history present; monitor for toxic symptom progression."

    image_hint = image_risk_hint(image_analysis)

    dfu_risk = "Low"
    dfu_explanation = "No diabetic-foot red flag found from profile."
    if "diabetes" in risk_factors and (
        "foot ulcer" in symptoms or image_hint in {"Medium", "High"}
    ):
        dfu_risk = "High" if image_hint == "High" or "foot ulcer" in symptoms else "Medium"
        dfu_explanation = "Diabetes plus wound/ulcer indicators suggest DFU risk."

    skin_risk = "High" if image_hint == "High" and "skin rash" in symptoms else "Medium" if (
        image_hint == "Medium" or "skin rash" in symptoms
    ) else "Low"
    skin_explanation = (
        "Skin model detected likely active pathology." if skin_risk != "Low" else "Skin indicators are not strongly abnormal."
    )

    missing_data = []
    vitals = profile.get("vitals") if isinstance(profile.get("vitals"), dict) else {}
    if not vitals.get("bloodPressure"):
        missing_data.append("bloodPressure")
    if not vitals.get("temperature"):
        missing_data.append("temperature")

    return [
        model_output(
            "Maternal Hemorrhage",
            maternal_risk,
            87 if maternal_risk == "High" else 73 if maternal_risk == "Medium" else 62,
            maternal_explanation,
            [
                "Assess active bleeding and estimate blood loss immediately",
                "Escalate to higher facility if instability signs are present",
            ]
            if maternal_risk != "Low"
            else ["Continue routine maternal monitoring"],
            missing_data,
        ),
        model_output(
            "TB Adherence",
            tb_risk,
            84 if tb_risk == "High" else 70 if tb_risk == "Medium" else 58,
            tb_explanation,
            [
                "Screen sputum/confirmatory diagnostics per TB protocol",
                "Counsel strict treatment adherence and follow-up",
            ]
            if tb_risk != "Low"
            else ["Maintain routine TB symptom surveillance"],
            missing_data,
        ),
        model_output(
            "Pesticide Exposure",
            pesticide_risk,
            82 if pesticide_risk == "High" else 68 if pesticide_risk == "Medium" else 56,
            pesticide_explanation,
            [
                "Move patient away from exposure source",
                "Initiate poisoning protocol and urgent referral if symptoms worsen",
            ]
            if pesticide_risk != "Low"
            else ["Continue counseling on safe handling and PPE"],
            missing_data,
        ),
        model_output(
            "Diabetic Foot",
            dfu_risk,
            88 if dfu_risk == "High" else 72 if dfu_risk == "Medium" else 60,
            dfu_explanation,
            [
                "Inspect wound depth and infection signs",
                "Urgent foot-care referral for high-risk diabetic lesion",
            ]
            if dfu_risk != "Low"
            else ["Educate on daily diabetic foot inspection"],
            missing_data,
        ),
        model_output(
            "Skin Disease",
            skin_risk,
            80 if skin_risk == "High" else 69 if skin_risk == "Medium" else 57,
            skin_explanation,
            [
                "Document lesion progression and distribution",
                "Refer for dermatology review when progression is rapid",
            ]
            if skin_risk != "Low"
            else ["Observe skin condition and review on follow-up"],
            missing_data,
        ),
    ]


def apply_rule_engine(agent_outputs: list[dict], profile: dict) -> tuple[list[dict], str | None, list[str]]:
    adjusted = [{**output} for output in agent_outputs]
    alerts: list[str] = []

    high_count = sum(1 for output in adjusted if normalize_risk_level(output.get("riskLevel")) == "High")
    medium_count = sum(1 for output in adjusted if normalize_risk_level(output.get("riskLevel")) == "Medium")

    override_risk: str | None = None
    symptoms = {str(item).lower() for item in profile.get("symptoms") or []}
    flags = {str(item).lower() for item in profile.get("preliminaryFlags") or []}

    if any(symptom in symptoms for symptom in CRITICAL_SYMPTOMS) or "critical_symptom_detected" in flags:
        override_risk = "High"
        alerts.append("Critical symptom detected. Final risk escalated to High by rule engine.")

    if high_count == 0 and medium_count >= 2:
        override_risk = "High"
        alerts.append("Multiple medium-risk model outputs detected. Rule engine escalated final risk to High.")

    if high_count >= 2:
        alerts.append("Multiple high-risk conditions detected. Immediate escalation recommended.")

    for output in adjusted:
        risk_level = normalize_risk_level(output.get("riskLevel"))
        output["riskLevel"] = risk_level
        output["urgency"] = risk_to_urgency(risk_level)

    return adjusted, override_risk, alerts


def build_prioritized_conditions(agent_outputs: list[dict]) -> list[dict]:
    def sort_key(output: dict) -> tuple[int, float]:
        risk_order = {"High": 0, "Medium": 1, "Low": 2}
        risk = normalize_risk_level(output.get("riskLevel"))
        confidence = confidence_to_percent(float(output.get("confidence") or 0.0))
        return risk_order.get(risk, 3), -confidence

    ordered = sorted(agent_outputs, key=sort_key)
    return [
        {
            "sourceModel": output.get("agentName", "Unknown Model"),
            "riskLevel": normalize_risk_level(output.get("riskLevel")),
            "confidence": round(confidence_to_percent(float(output.get("confidence") or 0.0)), 2),
            "summary": output.get("explanation") or "No explanation provided",
        }
        for output in ordered
    ]


def normalize_risk_level(value: object) -> str:
    if not isinstance(value, str):
        return "Low"
    normalized = value.strip().lower()
    if normalized == "high":
        return "High"
    if normalized == "medium":
        return "Medium"
    return "Low"


def aggregate_final_risk(agent_outputs: list[dict]) -> str:
    high_count = 0
    medium_count = 0

    for output in agent_outputs:
        level = normalize_risk_level(output.get("riskLevel"))
        if level == "High":
            high_count += 1
        elif level == "Medium":
            medium_count += 1

    if high_count > 0:
        return "High"
    if medium_count > 0:
        return "Medium"
    return "Low"


def coerce_model_outputs(raw_outputs: object) -> list[dict]:
    if not isinstance(raw_outputs, list):
        return []

    normalized: list[dict] = []
    for index, output in enumerate(raw_outputs):
        if not isinstance(output, dict):
            continue

        model_name = output.get("agentName") if isinstance(output.get("agentName"), str) else f"Model {index + 1}"
        risk_level = normalize_risk_level(output.get("riskLevel"))
        confidence_raw = output.get("confidence")
        if isinstance(confidence_raw, (int, float)):
            confidence = float(confidence_raw)
        else:
            confidence = 0.0

        recommendations = output.get("recommendations") if isinstance(output.get("recommendations"), list) else []
        recommendations = [str(item) for item in recommendations if isinstance(item, (str, int, float))]

        normalized.append(
            {
                **output,
                "agentName": model_name,
                "riskLevel": risk_level,
                "confidence": confidence,
                "recommendations": recommendations,
            }
        )

    return normalized


def build_recommendations(agent_outputs: list[dict], trust_status: str) -> list[str]:
    recommendations: list[str] = []
    seen: set[str] = set()

    for output in agent_outputs:
        level = normalize_risk_level(output.get("riskLevel"))
        if level == "Low":
            continue
        for recommendation in output.get("recommendations") or []:
            if not isinstance(recommendation, str):
                continue
            cleaned = recommendation.strip()
            if not cleaned or cleaned in seen:
                continue
            recommendations.append(cleaned)
            seen.add(cleaned)

    if trust_status != "STRONG_TRUST":
        extra = "Verify critical findings manually before final referral"
        if extra not in seen:
            recommendations.insert(0, extra)

    if not recommendations:
        recommendations.append("Continue monitoring and reassess if symptoms change")

    return recommendations


def build_risk_summary(agent_outputs: list[dict]) -> list[dict]:
    summary: list[dict] = []
    for output in agent_outputs:
        summary.append(
            {
                "sourceModel": output.get("agentName", "Unknown Model"),
                "riskLevel": normalize_risk_level(output.get("riskLevel")),
                "confidence": round(confidence_to_percent(float(output.get("confidence") or 0.0)), 2),
                "summary": output.get("explanation") or "No explanation provided",
            }
        )
    return summary


def build_dynamic_checklist(agent_outputs: list[dict], trust_status: str) -> list[dict]:
    checklist: list[dict] = []
    item_index = 1

    for output in agent_outputs:
        risk_level = normalize_risk_level(output.get("riskLevel"))
        if risk_level == "Low":
            continue

        recs = output.get("recommendations") or []
        if not recs:
            recs = [f"Review findings from {output.get('agentName', 'model')}"]

        for recommendation in recs[:2]:
            checklist.append(
                {
                    "id": f"chk_{item_index}",
                    "title": str(recommendation),
                    "sourceModel": output.get("agentName", "Unknown Model"),
                    "riskLevel": risk_level,
                    "status": "pending",
                    "notes": "",
                }
            )
            item_index += 1

    if trust_status != "STRONG_TRUST":
        checklist.insert(
            0,
            {
                "id": "chk_verify_manual",
                "title": "Manually verify key findings before referral",
                "sourceModel": "Safety Controller",
                "riskLevel": "Medium",
                "status": "pending",
                "notes": "",
            },
        )

    if not checklist:
        checklist.append(
            {
                "id": "chk_monitor",
                "title": "Continue routine monitoring and document follow-up",
                "sourceModel": "Safety Controller",
                "riskLevel": "Low",
                "status": "pending",
                "notes": "",
            }
        )

    return checklist


def image_service_fallback(summary: str) -> dict:
    return {
        "provider": "image-service",
        "valid": False,
        "confidence": 0,
        "riskLevel": "Unknown",
        "summary": summary,
        "raw": {},
    }


def clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def confidence_to_percent(value: float) -> float:
    # Supports either 0..1 confidence values or 0..100 percentages.
    return value * 100.0 if value <= 1.0 else value


def parse_iso_datetime(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        normalized = value.replace("Z", "+00:00")
        parsed = datetime.fromisoformat(normalized)
        if parsed.tzinfo is None:
            return parsed.replace(tzinfo=timezone.utc)
        return parsed.astimezone(timezone.utc)
    except ValueError:
        return None


def compute_completeness_multiplier(input_data: dict) -> tuple[float, list[str], list[str]]:
    vitals = input_data.get("vitals") or {}
    symptoms = input_data.get("symptoms") or []

    missing_count = 0
    if not vitals.get("bloodPressure"):
        missing_count += 1
    if not vitals.get("temperature"):
        missing_count += 1
    if not vitals.get("heartRate"):
        missing_count += 1
    if len(symptoms) == 0:
        missing_count += 1

    multiplier = clamp(1.0 - (0.08 * missing_count), 0.65, 1.0)
    logic_trace = [f"Completeness multiplier set to {multiplier:.2f} from {missing_count} missing signal(s)."]
    human_trace = []

    if missing_count > 0:
        human_trace.append("Some key vitals or symptoms are missing. Please update patient details.")

    return multiplier, logic_trace, human_trace


def compute_clarity_multiplier(input_data: dict) -> tuple[float, list[str], list[str]]:
    image_data = input_data.get("imageAnalysis") or {}
    voice_data = input_data.get("voiceEvidence") or {}
    multiplier = 1.0
    logic_trace: list[str] = []
    human_trace: list[str] = []

    image_valid = image_data.get("valid")
    if image_valid is False:
        multiplier *= 0.80
        logic_trace.append("Penalized clarity by 20% because image quality is marked invalid.")
        human_trace.append("Image quality is low. Please retake a clearer photo.")

    image_confidence = image_data.get("confidence")
    if isinstance(image_confidence, (int, float)) and image_confidence < 0.60:
        multiplier *= 0.90
        logic_trace.append("Penalized clarity by 10% because image confidence is below 0.60.")
        human_trace.append("Image model confidence is low. Verify findings manually.")

    noise_level = voice_data.get("noiseLevel")
    if isinstance(noise_level, (int, float)) and noise_level > 0.40:
        multiplier *= 0.90
        logic_trace.append("Penalized clarity by 10% because voice noise level is high.")
        human_trace.append("Audio is noisy. Re-record voice input in a quieter place.")

    voice_confidence = voice_data.get("confidence")
    if isinstance(voice_confidence, (int, float)):
        voice_percent = confidence_to_percent(float(voice_confidence))
        if voice_percent < 60:
            multiplier *= 0.92
            logic_trace.append("Penalized clarity by 8% because transcript confidence is below 60%.")
            human_trace.append("Voice transcription confidence is low. Confirm symptoms manually.")

    multiplier = clamp(multiplier, 0.60, 1.0)
    if not logic_trace:
        logic_trace.append("Clarity multiplier remains 1.00 (input quality looks acceptable).")

    return multiplier, logic_trace, human_trace


def compute_recency_multiplier(input_data: dict) -> tuple[float, list[str], list[str]]:
    timestamp = parse_iso_datetime(input_data.get("timestamp"))
    vitals = input_data.get("vitals") or {}
    vitals_timestamp = parse_iso_datetime(vitals.get("lastMeasuredAt"))
    reference_time = vitals_timestamp or timestamp

    if not reference_time:
        return 0.90, ["Recency multiplier set to 0.90 due to missing timestamps."], [
            "Measurement time is missing. Capture fresh vitals if possible.",
        ]

    age_minutes = max(0.0, (datetime.now(timezone.utc) - reference_time).total_seconds() / 60.0)

    if age_minutes <= 30:
        multiplier = 1.0
    elif age_minutes <= 120:
        multiplier = 0.94
    elif age_minutes <= 360:
        multiplier = 0.88
    else:
        multiplier = 0.80

    logic_trace = [f"Recency multiplier set to {multiplier:.2f} with data age {age_minutes:.1f} minutes."]
    human_trace = []
    if multiplier < 0.90:
        human_trace.append("Patient data may be old. Recheck vitals for safer triage.")

    return multiplier, logic_trace, human_trace


def compute_signal_strength_multiplier(
    input_data: dict, agent_outputs: list[dict]
) -> tuple[float, list[str], list[str]]:
    symptoms = input_data.get("symptoms") or []
    vitals = input_data.get("vitals") or {}

    strong_signal_count = 0
    if len(symptoms) >= 4:
        strong_signal_count += 1
    if vitals.get("bloodPressure") and vitals.get("heartRate"):
        strong_signal_count += 1

    high_risk_agents = sum(1 for output in agent_outputs if output.get("riskLevel") == "High")
    medium_risk_agents = sum(1 for output in agent_outputs if output.get("riskLevel") == "Medium")
    if high_risk_agents > 0 or medium_risk_agents >= 2:
        strong_signal_count += 1

    if strong_signal_count >= 3:
        multiplier = 1.0
    elif strong_signal_count == 2:
        multiplier = 0.95
    elif strong_signal_count == 1:
        multiplier = 0.90
    else:
        multiplier = 0.85

    logic_trace = [f"Signal strength multiplier set to {multiplier:.2f} with score {strong_signal_count}/3."]
    human_trace = []
    if multiplier < 0.92:
        human_trace.append("Clinical signals are weak. Cross-check symptoms and vitals manually.")

    return multiplier, logic_trace, human_trace


def build_model_contributions(agent_outputs: list[dict]) -> list[dict]:
    contributions: list[dict] = []
    for output in agent_outputs:
        confidence_percent = confidence_to_percent(float(output.get("confidence") or 0.0))
        if output.get("riskLevel") == "High":
            weight = 1.3
        elif output.get("riskLevel") == "Medium":
            weight = 1.0
        else:
            weight = 0.7

        contributions.append(
            {
                "modelName": output.get("agentName", "Unknown Agent"),
                "pillar": output.get("agentName", "General"),
                "riskLevel": output.get("riskLevel", "Low"),
                "confidence": round(confidence_percent, 2),
                "weight": weight,
                "summary": output.get("explanation", "No explanation available."),
            }
        )
    return contributions


def build_evidence_board(input_data: dict, agent_outputs: list[dict]) -> tuple[list[dict], list[dict]]:
    evidence_for: list[dict] = []
    evidence_against: list[dict] = []

    for output in agent_outputs:
        item = {
            "source": output.get("agentName", "Unknown Agent"),
            "detail": output.get("explanation", "No details available."),
            "protocol": output.get("agentName", "General"),
        }
        if output.get("riskLevel") in {"High", "Medium"}:
            evidence_for.append({**item, "impact": "positive"})
        else:
            evidence_against.append({**item, "impact": "negative"})

    image_data = input_data.get("imageAnalysis") or {}
    if image_data:
        if image_data.get("valid") is False:
            evidence_against.append(
                {
                    "source": "Image Model",
                    "detail": "Image quality rejected by quality checks.",
                    "impact": "negative",
                    "protocol": "P4/P5",
                }
            )
        else:
            evidence_for.append(
                {
                    "source": "Image Model",
                    "detail": "Image analysis submitted and considered in triage.",
                    "impact": "positive",
                    "protocol": "P4/P5",
                }
            )

    voice_data = input_data.get("voiceEvidence") or {}
    if voice_data.get("transcript"):
        evidence_for.append(
            {
                "source": "Voice Model",
                "detail": "Transcript evidence included for symptom context.",
                "impact": "positive",
                "protocol": "P6",
            }
        )

    return evidence_for, evidence_against


def build_safety_assessment(input_data: dict, agent_outputs: list[dict]) -> dict:
    if agent_outputs:
        base_confidence = sum(
            confidence_to_percent(float(output.get("confidence") or 0.0))
            for output in agent_outputs
        ) / len(agent_outputs)
    else:
        base_confidence = 60.0

    completeness, completeness_logic, completeness_human = compute_completeness_multiplier(input_data)
    clarity, clarity_logic, clarity_human = compute_clarity_multiplier(input_data)
    recency, recency_logic, recency_human = compute_recency_multiplier(input_data)
    signal_strength, signal_logic, signal_human = compute_signal_strength_multiplier(input_data, agent_outputs)

    calibrated_confidence = base_confidence * completeness * clarity * recency * signal_strength
    calibrated_confidence = round(clamp(calibrated_confidence, 0.0, 100.0), 2)

    if calibrated_confidence >= 75:
        trust_status = "STRONG_TRUST"
    elif calibrated_confidence >= 50:
        trust_status = "VERIFY_MANUALLY"
    else:
        trust_status = "UNRELIABLE"

    evidence_for, evidence_against = build_evidence_board(input_data, agent_outputs)

    logic_trace = (
        [f"Base confidence: {base_confidence:.2f}%"]
        + completeness_logic
        + clarity_logic
        + recency_logic
        + signal_logic
        + [f"Calibrated confidence: {calibrated_confidence:.2f}%", f"Trust status: {trust_status}"]
    )
    human_trace = (
        completeness_human
        + clarity_human
        + recency_human
        + signal_human
    )

    if trust_status == "UNRELIABLE":
        human_trace.append("AI result is unreliable right now. Refer to manual protocol checklist.")
    elif trust_status == "VERIFY_MANUALLY":
        human_trace.append("Please verify critical findings manually before final referral.")

    model_contributions = build_model_contributions(agent_outputs)

    return {
        "baseConfidence": round(base_confidence, 2),
        "calibratedConfidence": calibrated_confidence,
        "trustStatus": trust_status,
        "multipliers": {
            "completeness": round(completeness, 2),
            "clarity": round(clarity, 2),
            "recency": round(recency, 2),
            "signalStrength": round(signal_strength, 2),
        },
        "logicTrace": logic_trace,
        "humanTrace": human_trace,
        "evidenceFor": evidence_for,
        "evidenceAgainst": evidence_against,
        "modelContributions": model_contributions,
    }


def decode_base64_image(image_base64: str) -> tuple[bytes, str]:
    trimmed = image_base64.strip()
    match = re.match(r"^data:([^;]+);base64,(.+)$", trimmed, flags=re.IGNORECASE | re.DOTALL)

    mime_type = "image/jpeg"
    raw_base64 = trimmed
    if match:
        mime_type = match.group(1)
        raw_base64 = match.group(2)

    normalized = "".join(raw_base64.split())
    try:
        image_bytes = base64.b64decode(normalized, validate=True)
    except Exception as exc:  # pragma: no cover - defensive branch
        raise HTTPException(
            status_code=400,
            detail={"success": False, "error": f"Invalid base64 image payload: {exc}"},
        ) from exc

    if not image_bytes:
        raise HTTPException(
            status_code=400,
            detail={"success": False, "error": "Invalid base64 image payload."},
        )

    return image_bytes, mime_type


def build_multipart_body(
    fields: dict[str, str],
    file_field: str,
    file_name: str,
    mime_type: str,
    file_bytes: bytes,
) -> tuple[bytes, str]:
    boundary = f"----AiravatBoundary{int(datetime.now(timezone.utc).timestamp() * 1000)}"
    crlf = "\r\n"
    body = bytearray()

    for key, value in fields.items():
        body.extend(f"--{boundary}{crlf}".encode("utf-8"))
        body.extend(f'Content-Disposition: form-data; name="{key}"{crlf}{crlf}'.encode("utf-8"))
        body.extend(str(value).encode("utf-8"))
        body.extend(crlf.encode("utf-8"))

    body.extend(f"--{boundary}{crlf}".encode("utf-8"))
    body.extend(
        f'Content-Disposition: form-data; name="{file_field}"; filename="{file_name}"{crlf}'.encode(
            "utf-8"
        )
    )
    body.extend(f"Content-Type: {mime_type}{crlf}{crlf}".encode("utf-8"))
    body.extend(file_bytes)
    body.extend(crlf.encode("utf-8"))
    body.extend(f"--{boundary}--{crlf}".encode("utf-8"))

    return bytes(body), boundary


def normalize_image_analysis_payload(payload: dict) -> dict:
    if not isinstance(payload, dict):
        return {
            "provider": "generic",
            "valid": False,
            "confidence": None,
            "grade": None,
            "riskLevel": None,
            "summary": "Image model returned non-object payload.",
            "raw": payload,
        }

    prediction = payload.get("prediction") if isinstance(payload.get("prediction"), dict) else {}
    clinical = payload.get("clinical") if isinstance(payload.get("clinical"), dict) else {}
    decision = payload.get("decision") if isinstance(payload.get("decision"), dict) else {}

    raw_confidence = prediction.get("confidence")
    confidence: float | None = None
    if isinstance(raw_confidence, (int, float)):
        confidence = float(raw_confidence)

    grade = prediction.get("grade") if prediction else payload.get("grade")
    risk_level = (
        clinical.get("risk_level")
        or payload.get("riskLevel")
        or payload.get("overall_risk")
    )

    valid = payload.get("valid")
    if not isinstance(valid, bool):
        valid = True

    provider = "dfu" if prediction or clinical else "generic"
    summary = decision.get("action") or payload.get("reasoning") or "Image analysis complete."

    return {
        "provider": provider,
        "valid": valid,
        "confidence": confidence,
        "grade": grade,
        "riskLevel": risk_level,
        "summary": summary,
        "raw": payload,
    }


@router.post("/api/image-analyze")
def image_analyze(payload: dict):
    image_base64 = payload.get("imageBase64")
    mode = payload.get("mode")

    if not image_base64 or not mode:
        raise HTTPException(
            status_code=400,
            detail={"success": False, "error": "Missing required fields: imageBase64 and mode"},
        )

    if mode not in SUPPORTED_IMAGE_MODES:
        raise HTTPException(
            status_code=400,
            detail={"success": False, "error": "Invalid mode. Use skin, wound, or multi."},
        )

    image_bytes, parsed_mime_type = decode_base64_image(image_base64)
    mime_type = payload.get("mimeType") or parsed_mime_type or "image/jpeg"
    file_name = payload.get("fileName") or "capture.jpg"
    symptoms = (payload.get("symptoms") or "").strip()
    patient_id = payload.get("patientId") or payload.get("sessionId") or "temp-patient"

    image_service_url = os.getenv("IMAGE_ANALYSIS_URL", "http://127.0.0.1:8001/dfu/analyze")
    parsed_url = urlparse(image_service_url)

    fields: dict[str, str]
    if parsed_url.path.endswith("/dfu/analyze"):
        # Pillar4 DFU service contract
        fields = {"patient_id": str(patient_id)}
    else:
        fields = {"mode": mode}
        if symptoms:
            fields["symptoms"] = symptoms
        fields["patient_id"] = str(patient_id)

    body, boundary = build_multipart_body(
        fields=fields,
        file_field="image",
        file_name=file_name,
        mime_type=mime_type,
        file_bytes=image_bytes,
    )

    timeout_ms = int(os.getenv("IMAGE_ANALYSIS_TIMEOUT_MS", "20000"))
    timeout_seconds = max(1.0, timeout_ms / 1000)

    request = urllib.request.Request(image_service_url, data=body, method="POST")
    request.add_header("Content-Type", f"multipart/form-data; boundary={boundary}")
    request.add_header("Content-Length", str(len(body)))

    try:
        with urllib.request.urlopen(request, timeout=timeout_seconds) as response:
            raw_response = response.read().decode("utf-8", errors="replace")
    except urllib.error.HTTPError as exc:
        return {
            "success": True,
            "result": image_service_fallback(f"Service unavailable (HTTP {exc.code})"),
        }
    except OSError as exc:
        return {
            "success": True,
            "result": image_service_fallback("Service unavailable"),
        }

    try:
        response_payload = json.loads(raw_response) if raw_response.strip() else {}
    except json.JSONDecodeError:
        response_payload = {"raw": raw_response}

    normalized = normalize_image_analysis_payload(response_payload)

    return {"success": True, "result": normalized}


@router.post("/api/analyze")
def analyze(request: dict, user: dict = Depends(require_user)):
    # Backward compatibility endpoint delegates to the full unified pipeline.
    payload = request if isinstance(request, dict) else {}
    if not payload.get("chwProfile"):
        payload["chwProfile"] = {
            "id": user.get("id") or "local-chw",
            "name": user.get("name") or "Local CHW",
            "region": user.get("region") or "Unknown",
            "language": user.get("language") or "en",
            "createdAt": datetime.now(timezone.utc).isoformat(),
            "updatedAt": datetime.now(timezone.utc).isoformat(),
        }
    return analyze_complete(payload, user)


@router.post("/api/analyze-complete")
def analyze_complete(request: dict, user: dict = Depends(resolve_optional_user)):
    if not isinstance(request, dict):
        raise HTTPException(status_code=400, detail={"success": False, "error": "Invalid request payload"})

    session_id = f"session_{int(datetime.now().timestamp() * 1000)}"
    pipeline_alerts: list[str] = []

    chw_profile = request.get("chwProfile") if isinstance(request.get("chwProfile"), dict) else {}
    input_data = request.get("input") if isinstance(request.get("input"), dict) else {}

    # 1) Voice input / conversation ingestion
    try:
        conversation_evidence = normalize_conversation_evidence(request, input_data)
    except Exception as exc:
        conversation_evidence = {
            "transcript": str(input_data.get("notes") or ""),
            "confidence": 55.0,
            "source": "text",
            "capturedAt": datetime.now(timezone.utc).isoformat(),
        }
        pipeline_alerts.append(f"Conversation ingestion fallback activated: {exc}")

    # 2) Conversation -> structured patient profile (single source of truth)
    try:
        profile, canonical_input = build_structured_profile(input_data, conversation_evidence)
    except Exception as exc:
        profile = {
            "symptoms": input_data.get("symptoms") if isinstance(input_data.get("symptoms"), list) else [],
            "vitals": input_data.get("vitals") if isinstance(input_data.get("vitals"), dict) else {},
            "notes": str(input_data.get("notes") or conversation_evidence.get("transcript") or ""),
            "riskFactors": [],
            "preliminaryFlags": [],
            "duration": None,
            "severity": "low",
        }
        canonical_input = {
            "symptoms": profile["symptoms"],
            "vitals": profile["vitals"],
            "notes": profile["notes"],
            "voiceEvidence": conversation_evidence,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
        pipeline_alerts.append(f"Profile generation fallback activated: {exc}")

    # 3) Optional image analysis (non-breaking)
    image_analysis = {}
    try:
        if isinstance(request.get("imageAnalysis"), dict):
            image_analysis = request.get("imageAnalysis") or {}
        elif isinstance(canonical_input.get("imageAnalysis"), dict):
            image_analysis = canonical_input.get("imageAnalysis") or {}

        image_payload = request.get("imagePayload") if isinstance(request.get("imagePayload"), dict) else None
        if image_payload:
            image_response = image_analyze(image_payload)
            if isinstance(image_response, dict):
                image_analysis = image_response.get("result") or image_analysis
    except Exception as exc:
        image_analysis = image_service_fallback("Image service failed, using fallback")
        pipeline_alerts.append(f"Image analysis fallback activated: {exc}")

    canonical_input["imageAnalysis"] = image_analysis

    # 4) Multi-model execution (provided outputs or backend execution)
    try:
        provided_outputs = coerce_model_outputs(request.get("modelOutputs"))
        agent_outputs = provided_outputs if provided_outputs else run_rule_based_models(profile, image_analysis)
    except Exception as exc:
        agent_outputs = run_rule_based_models(profile, image_analysis)
        pipeline_alerts.append(f"Model execution fallback activated: {exc}")

    # 5) Decision tree + rules
    try:
        adjusted_outputs, override_risk, rule_alerts = apply_rule_engine(agent_outputs, profile)
        pipeline_alerts.extend(rule_alerts)
    except Exception as exc:
        adjusted_outputs = agent_outputs
        override_risk = None
        pipeline_alerts.append(f"Rule engine fallback activated: {exc}")

    # 6) Pillar 8 aggregation
    try:
        safety_assessment = build_safety_assessment(canonical_input, adjusted_outputs)
    except Exception as exc:
        safety_assessment = {
            "baseConfidence": 50.0,
            "calibratedConfidence": 50.0,
            "trustStatus": "VERIFY_MANUALLY",
            "multipliers": {
                "completeness": 0.9,
                "clarity": 0.9,
                "recency": 0.9,
                "signalStrength": 0.9,
            },
            "logicTrace": ["Safety assessment fallback used."],
            "humanTrace": ["Please verify critical findings manually."],
            "evidenceFor": [],
            "evidenceAgainst": [],
            "modelContributions": build_model_contributions(adjusted_outputs),
        }
        pipeline_alerts.append(f"Pillar 8 fallback activated: {exc}")

    final_risk_level = override_risk or aggregate_final_risk(adjusted_outputs)
    if safety_assessment.get("trustStatus") == "UNRELIABLE" and final_risk_level == "Low":
        final_risk_level = "Medium"
        pipeline_alerts.append("Confidence is low; final risk was conservatively escalated to Medium.")

    confidence_score = float(safety_assessment.get("calibratedConfidence") or 0.0)
    trust_status = str(safety_assessment.get("trustStatus") or "VERIFY_MANUALLY")

    recommendations = build_recommendations(adjusted_outputs, trust_status)
    risk_summary = build_risk_summary(adjusted_outputs)
    checklist = build_dynamic_checklist(adjusted_outputs, trust_status)
    prioritized_conditions = build_prioritized_conditions(adjusted_outputs)
    alerts = dedupe_preserve_order([str(item) for item in pipeline_alerts if str(item).strip()])

    result = {
        "finalRiskLevel": final_risk_level,
        "confidenceScore": confidence_score,
        "clinicalAgentOutputs": adjusted_outputs,
        "referralOutput": {
            "shouldRefer": final_risk_level != "Low",
            "referralType": "emergency_hospital" if final_risk_level == "High" else "refer_clinic" if final_risk_level == "Medium" else "monitor_home",
            "referTo": "hospital" if final_risk_level == "High" else "clinic" if final_risk_level == "Medium" else "chw_monitor",
            "instructions": (
                "Use manual verification checklist before final referral."
                if trust_status != "STRONG_TRUST"
                else "Proceed with standard protocol."
            ),
            "urgency": "emergency" if final_risk_level == "High" else "urgent" if final_risk_level == "Medium" else "routine",
        },
        "combinedExplanation": "Unified pipeline executed: conversation -> profile -> image -> models -> rules -> Pillar 8 aggregation.",
        "missingData": identify_missing_data(canonical_input),
        "prioritizedConditions": prioritized_conditions,
        "checklist": checklist,
        "recommendations": recommendations,
        "riskSummary": risk_summary,
        "alerts": alerts,
        "safetyAssessment": safety_assessment,
        "sessionId": session_id,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }

    session_storage[session_id] = {
        "id": session_id,
        "chwId": chw_profile.get("id") or user.get("id") or "local-chw",
        "timestamp": result["timestamp"],
        "input": canonical_input,
        "result": result,
    }

    return {
        "success": True,
        "result": result,
        "profile": profile,
    }


@router.get("/api/history")
def history(chwId: str | None = None, limit: int = 10, _user: dict = Depends(require_user)):
    if not chwId:
        return {"sessions": []}
    sessions = [
        session for session in session_storage.values() if session.get("chwId") == chwId
    ]
    sessions.sort(key=lambda session: session.get("timestamp", ""), reverse=True)
    return {"sessions": sessions[:limit]}


@router.post("/api/sync")
def sync(data: dict, _user: dict = Depends(require_user)):
    items = data.get("items")
    chw_id = data.get("chwId")
    if items is None or not chw_id:
        raise HTTPException(
            status_code=400,
            detail={"success": False, "synced": 0, "failed": 0, "message": "Missing required fields"},
        )
    for item in items:
        session_storage[item["id"]] = item
    return {
        "success": True,
        "synced": len(items),
        "failed": 0,
        "message": f"Successfully synced {len(items)} item(s)",
    }


@router.post("/api/sync/session")
def sync_session(session: dict):
    execute(
        """
        INSERT OR REPLACE INTO chat_sessions
        (id, patient_id, asha_worker_id, started_at, overall_risk_level)
        VALUES (?, ?, ?, ?, ?)
        """,
        [
            session.get("id"),
            session.get("patientId"),
            session.get("chwId"),
            session.get("timestamp"),
            (session.get("result") or {}).get("finalRiskLevel", "low"),
        ],
    )
    return {"success": True}
