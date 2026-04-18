import argparse
from collections import deque
from datetime import datetime, timezone
import json
import importlib
import os
import queue
import re
import site
import subprocess
import sys
import threading
import time
from pathlib import Path

import numpy as np
import requests
import sounddevice as sd
from scipy.io.wavfile import write
from faster_whisper import WhisperModel

sa = None

if os.name == "nt":
    import winsound


def configure_utf8_stdio() -> None:
    """Force UTF-8 for terminal text output when supported."""
    for stream_name in ("stdout", "stderr"):
        stream = getattr(sys, stream_name, None)
        reconfigure = getattr(stream, "reconfigure", None)
        if callable(reconfigure):
            try:
                reconfigure(encoding="utf-8")
            except Exception:
                continue


def to_utf8_safe_text(value: object) -> str:
    text = str(value)
    return text.encode("utf-8", errors="ignore").decode("utf-8")


configure_utf8_stdio()

DEFAULT_SAMPLE_RATE = 16000
TEMP_WAV = Path("temp.wav")
_DLL_DIR_HANDLES: list[object] = []
DEFAULT_PIPER_DIR = Path(r"C:\Users\Abhishek Chaudhari\Downloads\piper_windows_amd64\piper")
DEFAULT_PIPER_MODEL_EN = "en_US-lessac-medium.onnx"
DEFAULT_PIPER_MODEL_HI = "hi_IN-rohan-medium.onnx"
DEFAULT_PROFILE_PATH = Path("patient_profile.json")
DEFAULT_CHW_OUTPUT_PATH = Path("chw_output.txt")
DEFAULT_AGENT_FLAGS_PATH = Path("agent_risk_flags.json")
DEFAULT_TASKS_PATH = Path("chw_pending_tasks.json")
DEFAULT_SCHEDULE_PATH = Path("chw_schedule.json")
DEFAULT_SYNC_DIR = Path("sync_packets")
PATIENT_PROFILE_TEMPLATE = {
    "age": None,
    "gender": None,
    "pregnant": None,
    "symptoms": [],
    "duration": None,
    "danger_signs": {
        "bleeding": False,
        "fever": False,
        "cough_2weeks": False,
        "breathlessness": False,
        "wound_infection": False,
        "vomiting": False,
        "dizziness": False,
    },
    "medical_history": {
        "diabetes": False,
        "blood_pressure": False,
        "tb": False,
        "recent_surgery": False,
    },
    "lifestyle": {
        "smoking": None,
        "alcohol": None,
        "pesticide_exposure": None,
        "cooking_fuel": None,
    },
    "accessibility": {
        "condition_worsening": None,
        "can_visit_hospital": None,
    },
    "notes": "",
}

REQUIRED_FIELDS = [
    "age",
    "gender",
    "symptoms",
    "duration",
    "danger_signs",
    "medical_history",
    "lifestyle",
    "accessibility",
]

DONE_PHRASES = {
    "done",
    "i am done",
    "im done",
    "that's all",
    "thats all",
    "finished",
    "complete",
    "ho gaya",
    "bas",
    "हो गया",
    "बस हो गया",
    "होगया",
    "पूरा",
}

YES_PHRASES = {
    "yes",
    "y",
    "haan",
    "han",
    "yeah",
    "yep",
    "sure",
    "haan ji",
    "हां",
    "हाँ",
    "जी हाँ",
}
NO_PHRASES = {
    "no",
    "n",
    "nahi",
    "nah",
    "nope",
    "नहीं",
    "नही",
    "ना",
}

MEDICAL_SYSTEM_PROMPT = """You are a medical intake assistant.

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
- Basic info (age, gender)
- Ask pregnancy ONLY if gender is female

Turn 2:
- Symptoms + duration

Turn 3:
- Danger signs (grouped)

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
"""

MEDICAL_EXTRACTION_PROMPT = f"""Extract structured medical data from the conversation.

Output ONLY a single valid JSON object using this exact schema:
{json.dumps(PATIENT_PROFILE_TEMPLATE, ensure_ascii=False, indent=2)}

Rules:
- Use the most recent user-provided info when conflicting.
- Ignore assistant suggestions that are not confirmed by the user.
- Do not hallucinate values.
- If data is missing, keep null/false/empty-list values from schema.
- The conversation may be in English or Hindi.
- symptoms must be a JSON list of strings.
- danger_signs and medical_history values must be booleans.
- Return only JSON, no markdown and no extra text.
"""

CLINICAL_REPORT_PROMPT = """You are a clinical assistant.

Convert the following patient JSON into a structured clinical report.

Output:

Patient Overview:
...

Symptoms Summary:
...

Medical History:
...

Risk Indicators:
...

Important Notes:
...

Rules:
- Be structured and clear
- Do NOT diagnose
- Just organize information
"""

MED42_REASONING_PROMPT = """You are a medical triage assistant.

You are given a patient report.

CRITICAL THINKING RULES:
- ALWAYS prioritize recent events (e.g., injury, fall)
- Identify the MOST LIKELY cause based on context
- Do NOT say "insufficient data" if a reasonable conclusion can be made
- Avoid generic medical advice or lab tests unless absolutely necessary
- Focus on what a field worker can ACTUALLY do
- Use ONLY explicitly mentioned symptoms
- Do NOT assume symptoms not stated
- If a symptom is not mentioned, treat it as absent
- If user says "maybe" or "not sure", treat as UNKNOWN, not confirmed
- Do NOT upgrade uncertainty into facts
- Respect negative findings from the report
- If you introduce any symptom not mentioned, your answer is incorrect
- NEVER introduce vomiting, dehydration, or diabetes unless explicitly supported
- If patient_profile.image_model_output exists, use it as additional evidence.
- Use image confidence carefully: >= 0.75 strong, 0.60-0.74 moderate, < 0.60 uncertain.
- If image evidence conflicts with conversation evidence, mention the conflict and choose safer triage actions.

Output EXACTLY:

Clinical Summary:
(Include cause if likely)

Primary Concern:
(1 main issue only)

Why this is likely:
(1-2 lines linking symptoms + context)

Risk Level:
LOW / MEDIUM / HIGH

Immediate Actions:
1. ...
2. ...
3. ...

Watch For:
- ...

Refer If:
- ...
"""

CHW_FORMATTER_PROMPT = """You are a CHW assistant.

Convert the input into ACTIONABLE steps.

Rules:
- No hospital jargon
- No lab tests unless critical
- Focus on what CHW can do immediately
- Keep it SHORT and PRACTICAL

Output:

Summary:
...

Top Risk:
...

What To Do:
1. ...
2. ...
3. ...

Watch For:
- ...

Refer If:
- ...
"""

FAST_FINAL_MED42_PROMPT = """You are a medical triage assistant.

You are given a patient report.

CRITICAL THINKING RULES:
- ALWAYS prioritize recent events (e.g., injury, fall)
- Identify the MOST LIKELY cause based on context
- Do NOT say "insufficient data" if a reasonable conclusion can be made
- Avoid generic medical advice or lab tests unless absolutely necessary
- Focus on what a field worker can ACTUALLY do
- Use ONLY explicitly mentioned symptoms
- Do NOT assume symptoms not stated
- If a symptom is not mentioned, treat it as absent
- If user says "maybe" or "not sure", treat as UNKNOWN, not confirmed
- Do NOT upgrade uncertainty into facts
- Respect negative findings from the report
- If you introduce any symptom not mentioned, your answer is incorrect
- NEVER introduce vomiting, dehydration, or diabetes unless explicitly supported
- If patient_profile.image_model_output exists, use it as additional evidence.
- Use image confidence carefully: >= 0.75 strong, 0.60-0.74 moderate, < 0.60 uncertain.
- If image evidence conflicts with conversation evidence, mention the conflict and choose safer triage actions.

Output EXACTLY:

Clinical Summary:
(Include cause if likely)

Primary Concern:
(ONE most likely issue)

Why this is likely:
(1-2 lines linking symptoms + context)

Risk Level:
LOW / MEDIUM / HIGH

What To Do:
1. ...
2. ...
3. ...

Watch For:
- ...

Refer If:
- ...
"""


def configure_windows_cuda_dll_paths() -> None:
    """Adds NVIDIA runtime DLL folders from site-packages to the loader path on Windows."""
    if os.name != "nt":
        return

    # Many Windows setups install cuBLAS/cuDNN via pip wheels under site-packages.
    candidate_dirs: list[Path] = []
    for site_dir in site.getsitepackages():
        root = Path(site_dir) / "nvidia"
        candidate_dirs.extend(
            [
                root / "cublas" / "bin",
                root / "cudnn" / "bin",
                root / "cuda_nvrtc" / "bin",
            ]
        )

    user_site = Path(site.getusersitepackages()) / "nvidia"
    candidate_dirs.extend(
        [
            user_site / "cublas" / "bin",
            user_site / "cudnn" / "bin",
            user_site / "cuda_nvrtc" / "bin",
        ]
    )

    seen: set[str] = set()
    for dll_dir in candidate_dirs:
        dll_dir_str = str(dll_dir)
        if dll_dir_str in seen or not dll_dir.exists():
            continue
        seen.add(dll_dir_str)

        if hasattr(os, "add_dll_directory"):
            _DLL_DIR_HANDLES.append(os.add_dll_directory(dll_dir_str))

        os.environ["PATH"] = dll_dir_str + os.pathsep + os.environ.get("PATH", "")


def list_input_devices() -> None:
    print(f"Default devices (input, output): {sd.default.device}")
    print("Available input devices:")
    for idx, device in enumerate(sd.query_devices()):
        if device.get("max_input_channels", 0) > 0:
            print(
                f"  {idx}: {device['name']} | "
                f"max_input_channels={device['max_input_channels']} | "
                f"default_samplerate={device['default_samplerate']}"
            )


def clean_text_for_tts(text: str) -> str:
    """Removes JSON tail from model replies so spoken output stays natural."""
    cleaned = extract_response_text(text)
    cleaned = cleaned.replace("```", "")
    cleaned = re.sub(r"\s+", " ", cleaned)
    return cleaned.strip()


def extract_response_text(text: str) -> str:
    """Returns only the human-facing RESPONSE section and hides JSON payload text."""
    if "RESPONSE:" in text:
        response_block = text.split("RESPONSE:", 1)[1]
        if "JSON:" in response_block:
            return response_block.split("JSON:", 1)[0].strip()
        return response_block.strip()

    if "JSON:" in text:
        return text.split("JSON:", 1)[0].strip()

    return text.strip()


def build_language_instruction(language: str, keep_headers: bool = False) -> str:
    normalized = (language or "en").strip().lower()
    if normalized == "hi":
        if keep_headers:
            return (
                "Language instruction: Keep section headers exactly as requested in English, "
                "but write all explanation/content in simple Hindi (Devanagari)."
            )
        return "Language instruction: Respond in simple Hindi (Devanagari)."
    return "Language instruction: Respond in English."


def resolve_response_language(response_language_arg: str, stt_language: str | None) -> str:
    if response_language_arg != "auto":
        return response_language_arg
    stt = (stt_language or "").strip().lower()
    return "hi" if stt in {"hi", "hin", "hindi"} else "en"


def detect_runtime_language_from_transcript(transcript: str) -> str:
    """Heuristic runtime language detection: Devanagari => Hindi, else English."""
    if re.search(r"[\u0900-\u097F]", transcript):
        return "hi"
    return "en"


def resolve_piper_model(piper_dir: Path, configured_model: str, response_language: str) -> str:
    configured = (configured_model or "").strip()
    if configured and configured.lower() != "auto":
        return configured

    preferred = DEFAULT_PIPER_MODEL_HI if response_language == "hi" else DEFAULT_PIPER_MODEL_EN
    fallback = DEFAULT_PIPER_MODEL_EN if preferred == DEFAULT_PIPER_MODEL_HI else DEFAULT_PIPER_MODEL_HI

    if (piper_dir / preferred).exists():
        return preferred
    if (piper_dir / fallback).exists():
        print(
            f"Preferred Piper voice '{preferred}' not found. "
            f"Using fallback '{fallback}'."
        )
        return fallback

    return preferred


def limit_text_lines(text: str, max_lines: int = 3) -> str:
    """Caps displayed text to a small number of lines for conversational readability."""
    if max_lines <= 0:
        return ""
    lines = text.splitlines()
    if len(lines) <= max_lines:
        return text
    return "\n".join(lines[:max_lines]).rstrip()


def clean_chw_for_tts(text: str) -> str:
    """Cleans CHW output for short, voice-friendly playback."""
    cleaned = text.replace("**", "").replace("•", "-")
    lines = [line.strip() for line in cleaned.splitlines() if line.strip()]
    return "\n".join(lines[:6])


def extract_first_json_object(text: str) -> dict | None:
    """Extracts the first JSON object from model text, with or without a marker."""
    candidates: list[str] = []

    match = re.search(r"JSON:\s*(\{.*\})", text, re.DOTALL)
    if match:
        candidates.append(match.group(1))

    stripped = text.strip()
    if stripped.startswith("{") and stripped.endswith("}"):
        candidates.append(stripped)

    first_brace = text.find("{")
    last_brace = text.rfind("}")
    if first_brace != -1 and last_brace != -1 and first_brace < last_brace:
        candidates.append(text[first_brace : last_brace + 1])

    for candidate in candidates:
        try:
            payload = json.loads(candidate)
        except json.JSONDecodeError:
            continue
        if isinstance(payload, dict):
            return payload

    decoder = json.JSONDecoder()
    for idx, char in enumerate(text):
        if char != "{":
            continue
        try:
            payload, _ = decoder.raw_decode(text[idx:])
        except json.JSONDecodeError:
            continue
        if isinstance(payload, dict):
            return payload

    return None


def _merge_dict_booleans(target: dict, update: dict) -> None:
    for key, current_value in target.items():
        if key not in update:
            continue
        incoming = update.get(key)
        if isinstance(current_value, bool) and isinstance(incoming, bool):
            target[key] = incoming


def merge_profile(existing: dict, update: dict) -> dict:
    """Merges a model-provided update into the persisted profile without destructive empty overwrites."""
    merged = json.loads(json.dumps(existing))

    for key in ["age", "gender", "pregnant", "duration"]:
        incoming = update.get(key)
        if incoming not in (None, ""):
            merged[key] = incoming

    if isinstance(update.get("symptoms"), list):
        current_symptoms = merged.get("symptoms", [])
        seen = {str(item).strip().lower() for item in current_symptoms}
        for symptom in update["symptoms"]:
            if not isinstance(symptom, str):
                continue
            normalized = symptom.strip()
            if normalized and normalized.lower() not in seen:
                current_symptoms.append(normalized)
                seen.add(normalized.lower())
        merged["symptoms"] = current_symptoms

    if isinstance(update.get("danger_signs"), dict):
        _merge_dict_booleans(merged["danger_signs"], update["danger_signs"])
    if isinstance(update.get("medical_history"), dict):
        _merge_dict_booleans(merged["medical_history"], update["medical_history"])

    if isinstance(update.get("lifestyle"), dict):
        for key in merged["lifestyle"]:
            incoming = update["lifestyle"].get(key)
            if incoming not in (None, ""):
                merged["lifestyle"][key] = incoming

    if isinstance(update.get("accessibility"), dict):
        for key in merged["accessibility"]:
            incoming = update["accessibility"].get(key)
            if incoming not in (None, ""):
                merged["accessibility"][key] = incoming

    incoming_notes = update.get("notes")
    if isinstance(incoming_notes, str) and incoming_notes.strip():
        if merged["notes"].strip():
            merged["notes"] = f"{merged['notes'].strip()} | {incoming_notes.strip()}"
        else:
            merged["notes"] = incoming_notes.strip()

    return merged


def get_missing(profile: dict, group_answered: dict[str, bool]) -> list[str]:
    """Returns missing top-level fields so code can deterministically control questioning."""
    missing: list[str] = []

    if profile.get("age") in (None, ""):
        missing.append("age")
    if profile.get("gender") in (None, ""):
        missing.append("gender")

    gender = normalize_gender(profile.get("gender"))
    if gender == "female" and profile.get("pregnant") is None:
        missing.append("pregnant")

    if not profile.get("symptoms"):
        missing.append("symptoms")
    if profile.get("duration") in (None, ""):
        missing.append("duration")

    if not group_answered.get("danger_signs", False):
        missing.append("danger_signs")
    if not group_answered.get("medical_history", False):
        missing.append("medical_history")

    lifestyle = profile.get("lifestyle", {})
    if isinstance(lifestyle, dict) and any(value in (None, "") for value in lifestyle.values()):
        missing.append("lifestyle")

    accessibility = profile.get("accessibility", {})
    if isinstance(accessibility, dict) and any(value in (None, "") for value in accessibility.values()):
        missing.append("accessibility")

    return missing


def normalize_text(text: str) -> str:
    return text.strip().lower()


def has_done_signal(text: str) -> bool:
    lowered = normalize_text(text)
    return any(token in lowered for token in DONE_PHRASES)


def has_yes_signal(text: str) -> bool:
    lowered = normalize_text(text)
    return any(token in lowered for token in YES_PHRASES)


def has_no_signal(text: str) -> bool:
    lowered = normalize_text(text)
    return any(token in lowered for token in NO_PHRASES)


def normalize_gender(gender: object) -> str | None:
    if not isinstance(gender, str):
        return None
    lowered = gender.strip().lower()
    if lowered in {"male", "m", "man", "boy"}:
        return "male"
    if lowered in {"female", "f", "woman", "girl"}:
        return "female"
    return lowered or None


def infer_gender_from_text(text: str) -> str | None:
    lowered = normalize_text(text)

    male_patterns = [
        r"\bi am (a )?(male|man|guy|boy)\b",
        r"\bi'?m (a )?(male|man|guy|boy)\b",
        r"\bmy gender is male\b",
        r"\bi am m\b",
    ]
    female_patterns = [
        r"\bi am (a )?(female|woman|girl|lady)\b",
        r"\bi'?m (a )?(female|woman|girl|lady)\b",
        r"\bmy gender is female\b",
        r"\bi am f\b",
    ]

    if any(re.search(pattern, lowered) for pattern in male_patterns):
        return "male"
    if any(re.search(pattern, lowered) for pattern in female_patterns):
        return "female"

    return None


def infer_age_from_text(text: str) -> int | None:
    lowered = normalize_text(text)
    patterns = [
        r"\b(?:i am|i'm|im)\s+(\d{1,3})\b",
        r"\b(\d{1,3})\s*(?:years?\s*old|yrs?\s*old|yo)\b",
        r"\bage\s*(?:is)?\s*(\d{1,3})\b",
    ]

    for pattern in patterns:
        match = re.search(pattern, lowered)
        if not match:
            continue
        try:
            age = int(match.group(1))
        except (TypeError, ValueError):
            continue
        if 0 < age < 120:
            return age

    return None


def load_json_or_default(path: Path, default: object) -> object:
    if not path.exists():
        return json.loads(json.dumps(default))

    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        return json.loads(json.dumps(default))


def load_optional_json(path: Path | None) -> object | None:
    """Best-effort JSON load for optional external model outputs."""
    if path is None or not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        return None


def _extract_confidence_values(payload: object) -> list[float]:
    values: list[float] = []

    if isinstance(payload, dict):
        for key, value in payload.items():
            if key.lower() == "confidence":
                if isinstance(value, (int, float)):
                    values.append(float(value))
                elif isinstance(value, dict):
                    for nested_value in value.values():
                        if isinstance(nested_value, (int, float)):
                            values.append(float(nested_value))

            values.extend(_extract_confidence_values(value))

    elif isinstance(payload, list):
        for item in payload:
            values.extend(_extract_confidence_values(item))

    return values


def _has_expected_image_keys(payload: dict) -> bool:
    expected_keys = {
        "type",
        "prediction",
        "severity",
        "risk",
        "summary",
        "confidence",
        "recommendation",
        "recommendations",
        "valid",
        "error",
    }
    present = {str(key).lower() for key in payload.keys()}
    return bool(present & expected_keys)


def validate_image_model_output(image_data: object | None) -> tuple[object | None, list[str]]:
    """Validates optional image model JSON and returns sanitized data plus warnings."""
    warnings: list[str] = []

    if image_data is None:
        return None, warnings

    if not isinstance(image_data, dict):
        warnings.append("Image model output must be a JSON object.")
        return None, warnings

    if not _has_expected_image_keys(image_data):
        warnings.append("Image model JSON shape is unexpected; ignoring image branch.")
        return None, warnings

    confidence_values = _extract_confidence_values(image_data)
    out_of_range = [value for value in confidence_values if value < 0.0 or value > 1.0]
    if out_of_range:
        warnings.append("Image model confidence values must be between 0 and 1; ignoring image branch.")
        return None, warnings

    # Keep payload immutable for downstream logic.
    return json.loads(json.dumps(image_data)), warnings


def merge_profile_with_image_data(profile: dict, image_data: object | None) -> dict:
    """Append image model data into the conversational profile for downstream layer input."""
    merged = json.loads(json.dumps(profile)) if isinstance(profile, dict) else {}
    if image_data is not None:
        merged["image_model_output"] = image_data
    return merged


def save_json(path: Path, payload: object) -> None:
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")


def _dedupe_items(items: list[object]) -> list[object]:
    seen: set[str] = set()
    result: list[object] = []
    for item in items:
        marker = json.dumps(item, sort_keys=True, ensure_ascii=False)
        if marker in seen:
            continue
        seen.add(marker)
        result.append(item)
    return result


def export_sync_packet(
    sync_dir: Path,
    profile: dict,
    pending_tasks: object,
    schedule: object,
    agent_flags: object,
) -> Path:
    sync_dir.mkdir(parents=True, exist_ok=True)
    timestamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    packet_path = sync_dir / f"sync_{timestamp}.json"
    packet = {
        "version": 1,
        "updated_at": timestamp,
        "profile": profile,
        "pending_tasks": pending_tasks,
        "schedule": schedule,
        "agent_flags": agent_flags,
    }
    save_json(packet_path, packet)
    return packet_path


def import_sync_packets(
    sync_dir: Path,
    current_profile: dict,
    current_tasks: object,
    current_schedule: object,
    current_agent_flags: object,
) -> tuple[dict, object, object, object, int]:
    if not sync_dir.exists():
        return current_profile, current_tasks, current_schedule, current_agent_flags, 0

    merged_profile = json.loads(json.dumps(current_profile))
    merged_tasks = current_tasks
    merged_schedule = current_schedule
    merged_flags = current_agent_flags
    count = 0

    for packet_file in sorted(sync_dir.glob("sync_*.json")):
        try:
            packet = json.loads(packet_file.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            continue

        packet_profile = packet.get("profile")
        if isinstance(packet_profile, dict):
            merged_profile = merge_profile(merged_profile, packet_profile)

        packet_tasks = packet.get("pending_tasks")
        if isinstance(packet_tasks, list):
            base_tasks = merged_tasks if isinstance(merged_tasks, list) else []
            merged_tasks = _dedupe_items(base_tasks + packet_tasks)

        packet_schedule = packet.get("schedule")
        if isinstance(packet_schedule, list):
            base_schedule = merged_schedule if isinstance(merged_schedule, list) else []
            merged_schedule = _dedupe_items(base_schedule + packet_schedule)

        packet_flags = packet.get("agent_flags")
        if isinstance(packet_flags, dict):
            base_flags = merged_flags if isinstance(merged_flags, dict) else {}
            merged_flags = {**base_flags, **packet_flags}

        count += 1

    return merged_profile, merged_tasks, merged_schedule, merged_flags, count


def speak(
    text: str,
    piper_dir: Path,
    piper_model: str,
    play_async: bool = True,
    log_piper: bool = True,
) -> None:
    """Speaks text using local Piper TTS."""
    cleaned = text.strip()
    if not cleaned:
        return

    piper_exe = piper_dir / "piper.exe"
    model_path = piper_dir / piper_model
    output_path = piper_dir / "output.wav"

    if not piper_exe.exists():
        raise FileNotFoundError(f"piper.exe not found at: {piper_exe}")
    if not model_path.exists():
        raise FileNotFoundError(f"Piper model not found at: {model_path}")

    subprocess.run(
        [
            str(piper_exe),
            "--model",
            str(model_path),
            "--output_file",
            str(output_path),
        ],
        input=cleaned,
        text=True,
        encoding="utf-8",
        errors="ignore",
        cwd=str(piper_dir),
        check=True,
        stdout=None if log_piper else subprocess.DEVNULL,
        stderr=None if log_piper else subprocess.DEVNULL,
    )

    # A short pause makes turn-taking feel more natural.
    time.sleep(0.3)

    if os.name == "nt":
        flags = winsound.SND_FILENAME | (winsound.SND_ASYNC if play_async else 0)
        winsound.PlaySound(str(output_path), flags)
    else:
        global sa
        if sa is None:
            try:
                sa = importlib.import_module("simpleaudio")
            except ModuleNotFoundError:
                return

        wave_obj = sa.WaveObject.from_wave_file(str(output_path))
        play_obj = wave_obj.play()
        if not play_async:
            play_obj.wait_done()


class StreamingPiperSpeaker:
    """Streams partial doctor text to Piper sentence-by-sentence in a background queue."""

    def __init__(self, piper_dir: Path, piper_model: str) -> None:
        self.piper_dir = piper_dir
        self.piper_model = piper_model
        self._buffer = ""
        self._queue: queue.Queue[str | None] = queue.Queue()
        self._worker_thread = threading.Thread(target=self._worker, daemon=True)
        self._worker_thread.start()

    def _worker(self) -> None:
        while True:
            chunk = self._queue.get()
            if chunk is None:
                return
            try:
                speak(
                    chunk,
                    piper_dir=self.piper_dir,
                    piper_model=self.piper_model,
                    play_async=False,
                    log_piper=False,
                )
            except Exception as exc:
                print(to_utf8_safe_text(f"TTS streaming error: {exc}"))

    def feed_delta(self, text_delta: str) -> None:
        if not text_delta:
            return
        self._buffer += text_delta
        self._drain_completed_sentences()

    def _drain_completed_sentences(self) -> None:
        while True:
            newline_index = self._buffer.find("\n")
            sentence_match = re.search(r".+?[.!?](?:\s+|$)", self._buffer, re.DOTALL)

            consume_until = None
            if newline_index != -1:
                consume_until = newline_index + 1
            if sentence_match is not None:
                match_end = sentence_match.end()
                if consume_until is None or match_end < consume_until:
                    consume_until = match_end

            if consume_until is None:
                break

            sentence = self._buffer[:consume_until].strip()
            self._buffer = self._buffer[consume_until:]
            if sentence:
                self._queue.put(sentence)

    def flush_turn(self) -> None:
        trailing = self._buffer.strip()
        self._buffer = ""
        if trailing:
            self._queue.put(trailing)

    def close(self) -> None:
        self.flush_turn()
        self._queue.put(None)
        self._worker_thread.join(timeout=10)


class OfflineTranscriber:
    """Records microphone audio and transcribes it with local Faster-Whisper."""

    def __init__(
        self,
        model_name: str = "large-v3",
        device: str = "cuda",
        input_device: int | None = None,
        sample_rate: int | None = None,
    ) -> None:
        self.model = WhisperModel(model_name, device=device)
        self.input_device = input_device
        self.sample_rate = self._resolve_sample_rate(sample_rate)

    def _resolve_sample_rate(self, requested_rate: int | None) -> int:
        if requested_rate and requested_rate > 0:
            return requested_rate

        try:
            device_info = sd.query_devices(self.input_device, kind="input")
            rate = int(device_info["default_samplerate"])
            return rate if rate > 0 else DEFAULT_SAMPLE_RATE
        except Exception:
            return DEFAULT_SAMPLE_RATE

    def _write_wav(self, audio: np.ndarray) -> Path:
        if audio.size == 0:
            audio = np.zeros((1, 1), dtype="float32")

        # Convert float32 [-1.0, 1.0] to int16 PCM so wav writing is predictable.
        pcm_audio = np.int16(np.clip(audio, -1.0, 1.0) * 32767)
        write(TEMP_WAV.as_posix(), self.sample_rate, pcm_audio)
        return TEMP_WAV

    def record_audio(self, duration_sec: float) -> Path:
        print(
            f"Listening for {duration_sec:.1f}s... "
            f"(device={self.input_device}, sample_rate={self.sample_rate})"
        )
        frames = int(duration_sec * self.sample_rate)
        audio = sd.rec(
            frames,
            samplerate=self.sample_rate,
            channels=1,
            dtype="float32",
            device=self.input_device,
        )
        sd.wait()

        return self._write_wav(audio)

    def record_audio_dynamic(
        self,
        max_duration_sec: float,
        silence_duration_sec: float,
        silence_threshold: float,
    ) -> Path | None:
        print(
            "Listening... Speak now "
            f"(auto-stop after {silence_duration_sec:.1f}s silence, max {max_duration_sec:.1f}s, "
            f"device={self.input_device}, sample_rate={self.sample_rate})."
        )

        blocksize = 1024
        max_samples = int(max_duration_sec * self.sample_rate)
        silence_needed_samples = int(silence_duration_sec * self.sample_rate)
        min_active_speech_samples = int(0.6 * self.sample_rate)
        speech_start_chunks_needed = 3

        chunks: list[np.ndarray] = []
        pre_speech_chunks: deque[np.ndarray] = deque(maxlen=8)
        total_samples = 0
        silence_samples = 0
        active_speech_samples = 0
        detected_speech_chunks = 0
        speech_started = False

        with sd.InputStream(
            samplerate=self.sample_rate,
            channels=1,
            dtype="float32",
            blocksize=blocksize,
            device=self.input_device,
        ) as stream:
            while total_samples < max_samples:
                frame_count = min(blocksize, max_samples - total_samples)
                chunk, overflowed = stream.read(frame_count)
                if overflowed:
                    print("Warning: input overflow detected. Consider lowering system load.")

                chunk = np.asarray(chunk, dtype="float32")
                total_samples += len(chunk)

                rms = float(np.sqrt(np.mean(np.square(chunk))))
                if not speech_started:
                    pre_speech_chunks.append(chunk)
                    if rms >= silence_threshold:
                        detected_speech_chunks += 1
                        if detected_speech_chunks >= speech_start_chunks_needed:
                            speech_started = True
                            chunks.extend(list(pre_speech_chunks))
                            active_speech_samples += sum(len(c) for c in pre_speech_chunks)
                            silence_samples = 0
                    else:
                        detected_speech_chunks = 0
                    continue

                chunks.append(chunk)
                active_speech_samples += len(chunk)

                if rms >= silence_threshold:
                    silence_samples = 0
                else:
                    silence_samples += len(chunk)
                    if (
                        active_speech_samples >= min_active_speech_samples
                        and silence_samples >= silence_needed_samples
                    ):
                        break

        if not speech_started:
            print("No speech onset detected. Try speaking louder or lower --silence-threshold (example: 0.005).")
            return None

        if chunks:
            audio = np.concatenate(chunks, axis=0)
        else:
            audio = np.zeros((1, 1), dtype="float32")

        # Trim trailing silence that triggered stop.
        if speech_started and silence_samples > 0 and len(audio) > silence_samples:
            audio = audio[:-silence_samples]

        return self._write_wav(audio)

    def transcribe_file(self, wav_path: Path, language: str | None = None) -> str:
        segments, _ = self.model.transcribe(
            wav_path.as_posix(),
            beam_size=5,
            vad_filter=True,
            language=language,
        )
        text = " ".join(segment.text.strip() for segment in segments).strip()
        return text

    def listen_and_transcribe(
        self,
        duration_sec: float,
        language: str | None = None,
        dynamic_recording: bool = False,
        max_duration_sec: float = 20.0,
        silence_duration_sec: float = 1.2,
        silence_threshold: float = 0.01,
    ) -> str:
        if dynamic_recording:
            wav_path = self.record_audio_dynamic(
                max_duration_sec=max_duration_sec,
                silence_duration_sec=silence_duration_sec,
                silence_threshold=silence_threshold,
            )
            if wav_path is None:
                return ""
        else:
            wav_path = self.record_audio(duration_sec)

        print("Transcribing...")
        text = self.transcribe_file(wav_path, language=language)
        return text


class OllamaMedicalAssistant:
    """Keeps chat history and gets medical-intake style replies from local Ollama."""

    def __init__(
        self,
        model: str,
        extractor_model: str | None,
        response_language: str,
        url: str,
        timeout_sec: float,
        profile_path: Path,
        max_turns: int,
        debug_llm: bool = False,
    ) -> None:
        self.model = model
        self.extractor_model = extractor_model or model
        self.response_language = response_language
        self.url = url
        self.timeout_sec = timeout_sec
        self.history: list[str] = [MEDICAL_SYSTEM_PROMPT.strip()]
        self.profile_path = profile_path
        loaded_profile = load_json_or_default(profile_path, PATIENT_PROFILE_TEMPLATE)
        if isinstance(loaded_profile, dict):
            self.profile = merge_profile(PATIENT_PROFILE_TEMPLATE, loaded_profile)
        else:
            self.profile = json.loads(json.dumps(PATIENT_PROFILE_TEMPLATE))
        self.turn_count = 0
        self.max_turns = max(1, max_turns)
        self.debug_llm = debug_llm
        self.conversation_log: list[str] = []
        self.final_profile_ready = False
        self.awaiting_finalize_confirmation = False
        self.awaiting_update_details = False
        self.conversation_complete = False

        self._save_profile()

    def _save_profile(self) -> None:
        self.profile_path.write_text(
            json.dumps(self.profile, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

    def _apply_quick_profile_updates(self, user_text: str) -> None:
        changed = False

        inferred_age = infer_age_from_text(user_text)
        if inferred_age is not None and self.profile.get("age") in (None, ""):
            self.profile["age"] = inferred_age
            changed = True

        inferred_gender = infer_gender_from_text(user_text)
        current_gender = normalize_gender(self.profile.get("gender"))
        if inferred_gender and current_gender is None:
            self.profile["gender"] = inferred_gender
            changed = True

        if changed:
            self._save_profile()

    def _extract_profile_update(self) -> dict | None:
        extraction_prompt = "\n\n".join(
            [
                MEDICAL_EXTRACTION_PROMPT.strip(),
                "conversation:",
                "\n".join(self.conversation_log),
            ]
        )

        try:
            response = requests.post(
                self.url,
                json={
                    "model": self.extractor_model,
                    "prompt": extraction_prompt,
                    "stream": False,
                },
                timeout=self.timeout_sec,
            )
            response.raise_for_status()
        except requests.RequestException as exc:
            if self.debug_llm:
                print(f"Extractor request failed: {exc}")
            return None

        payload = response.json()
        raw_extraction = str(payload.get("response", "")).strip()

        if self.debug_llm:
            print("RAW EXTRACTOR:", raw_extraction)

        parsed = extract_first_json_object(raw_extraction)
        if not isinstance(parsed, dict):
            return None

        return parsed

    def update_profile_snapshot_from_conversation(self) -> bool:
        parsed = self._extract_profile_update()
        if not parsed:
            return False

        snapshot = merge_profile(PATIENT_PROFILE_TEMPLATE, parsed)
        merged = merge_profile(self.profile, snapshot)
        incoming_notes = snapshot.get("notes")
        if isinstance(incoming_notes, str) and incoming_notes.strip():
            merged["notes"] = incoming_notes.strip()
        self.profile = merged
        self._save_profile()
        return True

    def finalize_profile_from_conversation(self) -> bool:
        parsed = self._extract_profile_update()
        if not parsed:
            print("Skipping update - no JSON")
            return False

        clean_base = json.loads(json.dumps(PATIENT_PROFILE_TEMPLATE))
        self.profile = merge_profile(clean_base, parsed)
        self._save_profile()
        self.final_profile_ready = True
        return True

    def _runtime_instruction(self, user_text: str) -> str:
        turns_left = max(0, self.max_turns - self.turn_count)
        known_gender = normalize_gender(self.profile.get("gender")) or infer_gender_from_text(user_text)
        known_age = self.profile.get("age")

        known_facts: list[str] = []
        if known_age not in (None, ""):
            known_facts.append(f"age={known_age}")
        if known_gender:
            known_facts.append(f"gender={known_gender}")

        if known_facts:
            redundancy_guard = (
                "Known patient facts: "
                + ", ".join(known_facts)
                + ". Do not ask for already known facts again."
            )
        else:
            redundancy_guard = "Known patient facts: none yet."

        if known_gender == "male":
            gender_guard = (
                "Gender guard: Patient is male. Pregnancy is not applicable. "
                "Do not ask any pregnancy-related question."
            )
        elif known_gender == "female":
            gender_guard = (
                "Gender guard: Patient is female. Ask pregnancy status only if it has not been confirmed yet."
            )
        else:
            gender_guard = (
                "Gender guard: Ask about pregnancy only after gender is explicitly identified as female."
            )

        if self.awaiting_update_details:
            self.awaiting_update_details = False
            self.awaiting_finalize_confirmation = True
            self.conversation_complete = False
            return "\n".join(
                [
                "Runtime instruction: User is providing requested updates. "
                "Acknowledge updates briefly, then ask exactly: 'Is there anything you'd like to update before we finalize?'",
                redundancy_guard,
                gender_guard,
                ]
            )

        if self.awaiting_finalize_confirmation:
            if has_yes_signal(user_text):
                self.awaiting_finalize_confirmation = False
                self.awaiting_update_details = True
                self.conversation_complete = False
                return "\n".join(
                    [
                    "Runtime instruction: User wants changes before finalization. "
                    "Ask what fields they want to update. Do not finalize now.",
                    redundancy_guard,
                    gender_guard,
                    ]
                )
            if has_no_signal(user_text):
                self.awaiting_finalize_confirmation = False
                self.conversation_complete = True
                return "\n".join(
                    [
                    "Runtime instruction: User confirmed no more changes. "
                    "Provide a short final summary now.",
                    redundancy_guard,
                    gender_guard,
                    ]
                )
            self.conversation_complete = False
            return "\n".join(
                [
                "Runtime instruction: You asked for final confirmation. "
                "Ask again for clear yes/no: 'Is there anything you'd like to update before we finalize?'",
                redundancy_guard,
                gender_guard,
                ]
            )

        if has_done_signal(user_text) or self.turn_count >= self.max_turns:
            self.awaiting_finalize_confirmation = True
            self.conversation_complete = False
            return "\n".join(
                [
                "Runtime instruction: Intake is ending. "
                "Ask exactly: 'Is there anything you'd like to update before we finalize?' "
                "Do not finalize yet.",
                redundancy_guard,
                gender_guard,
                ]
            )

        self.conversation_complete = False
        return "\n".join(
            [
                "Runtime instruction: Continue structured intake with grouped, efficient questions. "
                "Cover remaining required sections naturally without repeating prior questions. "
                f"Turn budget left: {turns_left} out of {self.max_turns}.",
                redundancy_guard,
                gender_guard,
            ]
        )

    def should_run_chw(self, missing_threshold: int) -> bool:
        return self.conversation_complete

    def ask(self, user_text: str, on_visible_delta: object = None) -> str:
        self._apply_quick_profile_updates(user_text)
        self.turn_count += 1
        runtime_instruction = self._runtime_instruction(user_text)
        language_instruction = build_language_instruction(self.response_language, keep_headers=False)
        prompt = "\n".join(
            self.history + [runtime_instruction, language_instruction, f"User: {user_text}", "Doctor:"]
        )

        response = requests.post(
            self.url,
            json={
                "model": self.model,
                "prompt": prompt,
                "stream": True,
            },
            timeout=self.timeout_sec,
            stream=True,
        )
        response.raise_for_status()

        full_text = ""
        printed_chars = 0

        print("Doctor: ", end="", flush=True)
        for line in response.iter_lines(decode_unicode=True):
            if not line:
                continue

            try:
                payload = json.loads(line)
            except json.JSONDecodeError:
                continue

            token = payload.get("response", "")
            if isinstance(token, str) and token:
                full_text += token
                visible_live = limit_text_lines(extract_response_text(full_text), max_lines=3)
                if len(visible_live) > printed_chars:
                    delta = visible_live[printed_chars:]
                    print(delta, end="", flush=True)
                    if callable(on_visible_delta):
                        on_visible_delta(delta)
                    printed_chars = len(visible_live)

            if payload.get("done"):
                break

        print()

        doctor_reply = full_text.strip()
        if not doctor_reply:
            raise RuntimeError("Ollama returned an empty response.")

        visible_reply = limit_text_lines(extract_response_text(doctor_reply), max_lines=3)

        self.history.append(f"User: {user_text}")
        self.history.append(f"Doctor: {visible_reply}")
        self.conversation_log.append(f"User: {user_text}")
        self.conversation_log.append(f"Doctor: {visible_reply}")
        self.update_profile_snapshot_from_conversation()
        return visible_reply


class CHWSupportAssistant:
    """Runs a 3-stage chain: clinical structuring -> Med42 reasoning -> CHW formatting."""

    def __init__(
        self,
        model: str,
        med42_model: str,
        final_step_mode: str,
        response_language: str,
        url: str,
        timeout_sec: float,
        output_path: Path,
        debug_llm: bool = False,
    ) -> None:
        self.model = model
        self.med42_model = med42_model
        self.final_step_mode = final_step_mode
        self.response_language = response_language
        self.url = url
        self.timeout_sec = timeout_sec
        self.output_path = output_path
        self.debug_llm = debug_llm

        self._symptom_aliases = {
            "fever": ["fever", "high temperature"],
            "dizziness": ["dizziness", "dizzy", "lightheaded"],
            "vomiting": ["vomiting", "vomit", "throwing up"],
            "nausea": ["nausea", "nauseous"],
            "bleeding": ["bleeding", "bleed"],
            "breathlessness": ["breathlessness", "shortness of breath", "breathing issues"],
            "cough": ["cough", "coughing"],
            "weakness": ["weakness", "weak"],
            "dehydration": ["dehydration", "dehydrated"],
            "diabetes": ["diabetes", "diabetic"],
        }

    def _generate(self, model: str, prompt: str) -> str:
        response = requests.post(
            self.url,
            json={
                "model": model,
                "prompt": prompt,
                "stream": False,
            },
            timeout=self.timeout_sec,
        )
        response.raise_for_status()
        payload = response.json()
        text = payload.get("response", "").strip()
        if not text:
            raise RuntimeError(f"Model returned empty response: {model}")
        return text

    def _generate_stream(self, model: str, prompt: str, prefix: str | None = None) -> str:
        response = requests.post(
            self.url,
            json={
                "model": model,
                "prompt": prompt,
                "stream": True,
            },
            timeout=self.timeout_sec,
            stream=True,
        )
        response.raise_for_status()

        full_text = ""
        if prefix is not None:
            print(prefix, end="", flush=True)

        for line in response.iter_lines(decode_unicode=True):
            if not line:
                continue

            try:
                payload = json.loads(line)
            except json.JSONDecodeError:
                continue

            token = payload.get("response", "")
            if isinstance(token, str) and token:
                full_text += token
                print(token, end="", flush=True)

            if payload.get("done"):
                break

        if prefix is not None:
            print()

        text = full_text.strip()
        if not text:
            raise RuntimeError(f"Model returned empty response: {model}")
        return text

    def _extract_core_reasoning_text(self, output: str) -> str:
        pattern = re.compile(
            r"(Clinical Summary:.*?)(?:\n\s*Risk Level:|\n\s*Immediate Actions:|\n\s*What To Do:|$)",
            re.IGNORECASE | re.DOTALL,
        )
        match = pattern.search(output)
        return match.group(1).lower() if match else output.lower()

    def _profile_evidence(self, profile: dict) -> dict:
        symptoms = set()
        raw_symptoms = profile.get("symptoms", [])
        if isinstance(raw_symptoms, list):
            for item in raw_symptoms:
                if isinstance(item, str):
                    symptoms.add(item.strip().lower())

        medical_history = profile.get("medical_history", {})
        confirmed_history = set()
        if isinstance(medical_history, dict):
            if bool(medical_history.get("diabetes")):
                confirmed_history.add("diabetes")

        notes_text = ""
        notes = profile.get("notes")
        if isinstance(notes, str):
            notes_text = notes.lower()

        image_data = profile.get("image_model_output")
        image_confidences = _extract_confidence_values(image_data)

        return {
            "symptoms": symptoms,
            "confirmed_history": confirmed_history,
            "notes": notes_text,
            "image_confidences": image_confidences,
        }

    def _find_guard_violations(self, output: str, profile: dict) -> list[str]:
        evidence = self._profile_evidence(profile)
        core_text = self._extract_core_reasoning_text(output)
        violations: list[str] = []

        explicitly_allowed = set(evidence["symptoms"]) | set(evidence["confirmed_history"])
        if "dehydration" in evidence["notes"]:
            explicitly_allowed.add("dehydration")

        for canonical, aliases in self._symptom_aliases.items():
            if canonical in {"dehydration", "diabetes", "vomiting"} and canonical in explicitly_allowed:
                continue
            if canonical not in explicitly_allowed:
                if any(alias in core_text for alias in aliases):
                    violations.append(f"Introduced unsupported symptom/condition: {canonical}")

        generic_overmedicalization = ["iv fluid", "iv fluids", "cbc", "ct scan", "mri", "kidney test", "liver test"]
        for term in generic_overmedicalization:
            if term in output.lower():
                violations.append(f"Introduced generic hospital/lab advice: {term}")

        image_confidences = evidence.get("image_confidences", [])
        if image_confidences:
            max_conf = max(image_confidences)
            if max_conf < 0.6 and any(token in output.lower() for token in ["confirmed by image", "image confirms"]):
                violations.append("Overstated low-confidence image evidence as confirmed finding")

        return violations

    def _guarded_med42_generate(self, source_report: str, profile: dict) -> str:
        med42_language_instruction = build_language_instruction(self.response_language, keep_headers=True)
        med42_prompt = "\n\n".join(
            [
                MED42_REASONING_PROMPT.strip(),
                med42_language_instruction,
                "Structured patient report:",
                source_report,
            ]
        )
        med42_output = self._generate(self.med42_model, med42_prompt)
        violations = self._find_guard_violations(med42_output, profile)
        if not violations:
            return med42_output

        repair_prompt = "\n\n".join(
            [
                MED42_REASONING_PROMPT.strip(),
                med42_language_instruction,
                "Structured patient report:",
                source_report,
                "Guard violations detected in previous draft:",
                "\n".join(f"- {item}" for item in violations),
                "Rewrite fully now. Use only evidence from report."
            ]
        )
        repaired_output = self._generate(self.med42_model, repair_prompt)
        repaired_violations = self._find_guard_violations(repaired_output, profile)
        if not repaired_violations:
            return repaired_output

        # Deterministic fallback: avoid hallucination by staying strictly within profile evidence.
        symptoms = profile.get("symptoms", []) if isinstance(profile.get("symptoms"), list) else []
        symptom_line = ", ".join(str(item) for item in symptoms) if symptoms else "insufficient data"
        return "\n".join(
            [
                f"Clinical Summary:\nPatient reports: {symptom_line}.",
                "\nPrimary Concern:\nMost likely mild acute illness based on reported symptoms.",
                "\nWhy this is likely:\nReasoning is limited to explicitly reported symptoms and recent context.",
                "\nRisk Level:\nMEDIUM",
                "\nImmediate Actions:\n1. Encourage rest and oral hydration.\n2. Monitor symptoms and temperature.\n3. Reassess in 12-24 hours.",
                "\nWatch For:\n- New severe symptoms\n- Worsening weakness or persistent fever",
                "\nRefer If:\n- Red-flag symptoms appear\n- Condition worsens despite initial care",
            ]
        )

    def generate(
        self,
        profile: dict,
        image_data: object | None,
        agent_flags: object,
        pending_tasks: object,
        schedule: object,
        follow_up_question: str | None = None,
        stream_output: bool = False,
    ) -> str:
        merged_profile = merge_profile_with_image_data(profile, image_data)
        context_payload = {
            "patient_profile": merged_profile,
            "agent_risk_flags": agent_flags,
            "pending_tasks": pending_tasks,
            "schedule": schedule,
            "follow_up_question": follow_up_question or "Provide current CHW-ready summary and actions.",
        }

        if self.final_step_mode == "fast":
            fast_language_instruction = build_language_instruction(self.response_language, keep_headers=True)
            fast_prompt = "\n\n".join(
                [
                    FAST_FINAL_MED42_PROMPT.strip(),
                    fast_language_instruction,
                    "Input JSON:",
                    json.dumps(context_payload, ensure_ascii=False, indent=2),
                ]
            )
            if stream_output:
                chw_reply = self._generate_stream(self.med42_model, fast_prompt, prefix="CHW Support: ")
            else:
                chw_reply = self._generate(self.med42_model, fast_prompt)

            fast_violations = self._find_guard_violations(chw_reply, profile)
            if fast_violations:
                repair_prompt = "\n\n".join(
                    [
                        FAST_FINAL_MED42_PROMPT.strip(),
                        fast_language_instruction,
                        "Input JSON:",
                        json.dumps(context_payload, ensure_ascii=False, indent=2),
                        "Guard violations detected in previous draft:",
                        "\n".join(f"- {item}" for item in fast_violations),
                        "Rewrite now using only stated evidence.",
                    ]
                )
                chw_reply = self._generate(self.med42_model, repair_prompt)

            self.output_path.write_text(chw_reply, encoding="utf-8")
            return chw_reply

        if stream_output:
            print("Final pipeline progress: stage 1/3 clinical structuring...")

        clinical_language_instruction = build_language_instruction(self.response_language, keep_headers=True)

        clinical_prompt = "\n\n".join(
            [
                CLINICAL_REPORT_PROMPT.strip(),
                clinical_language_instruction,
                "Patient Data:",
                json.dumps(context_payload, ensure_ascii=False, indent=2),
            ]
        )
        clinical_report = self._generate(self.model, clinical_prompt)

        if stream_output:
            print("Final pipeline progress: stage 2/3 Med42 reasoning...")

        med42_output = self._guarded_med42_generate(clinical_report, profile)

        if stream_output:
            print("Final pipeline progress: stage 3/3 CHW formatting...")

        formatter_prompt = "\n\n".join(
            [
                CHW_FORMATTER_PROMPT.strip(),
                clinical_language_instruction,
                "Input:",
                med42_output,
            ]
        )
        if stream_output:
            chw_reply = self._generate_stream(self.model, formatter_prompt, prefix="CHW Support: ")
        else:
            chw_reply = self._generate(self.model, formatter_prompt)

        if self.debug_llm:
            print("CLINICAL REPORT:\n", clinical_report)
            print("MED42 OUTPUT:\n", med42_output)

        self.output_path.write_text(chw_reply, encoding="utf-8")
        return chw_reply


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Offline speech-to-text using Faster-Whisper.")
    parser.add_argument(
        "--mode",
        choices=["intake", "chw", "hybrid"],
        default="intake",
        help="Run intake mode, CHW support mode, or hybrid mode (both).",
    )
    parser.add_argument("--model", default="large-v3", help="Whisper model name")
    parser.add_argument(
        "--device",
        default="cuda",
        choices=["cuda", "cpu"],
        help="Inference device",
    )
    parser.add_argument(
        "--duration",
        type=float,
        default=5.0,
        help="Recording duration in seconds (used when dynamic mode is off)",
    )
    parser.add_argument(
        "--dynamic-recording",
        action="store_true",
        help="Use auto-stop recording based on silence instead of fixed duration.",
    )
    parser.add_argument(
        "--max-duration",
        type=float,
        default=20.0,
        help="Maximum recording time in seconds when dynamic mode is on.",
    )
    parser.add_argument(
        "--silence-duration",
        type=float,
        default=1.2,
        help="Seconds of trailing silence required to auto-stop in dynamic mode.",
    )
    parser.add_argument(
        "--silence-threshold",
        type=float,
        default=0.01,
        help="RMS threshold for speech detection in dynamic mode.",
    )
    parser.add_argument(
        "--input-device",
        type=int,
        default=None,
        help="Optional input device index from --list-input-devices output.",
    )
    parser.add_argument(
        "--sample-rate",
        type=int,
        default=None,
        help="Optional input sample rate. If omitted, uses selected device default sample rate.",
    )
    parser.add_argument(
        "--list-input-devices",
        action="store_true",
        help="List available microphone devices and exit.",
    )
    parser.add_argument(
        "--language",
        default=os.getenv("APP_LANGUAGE", None),
        help="Optional language code (example: en, hi). Auto-detect if omitted.",
    )
    parser.add_argument(
        "--llm-model",
        default="llama3",
        help="Ollama model name for doctor-style replies.",
    )
    parser.add_argument(
        "--extractor-model",
        default=None,
        help="Optional Ollama model name for final profile extraction. Defaults to --llm-model.",
    )
    parser.add_argument(
        "--response-language",
        choices=["auto", "en", "hi"],
        default=os.getenv("APP_RESPONSE_LANGUAGE", "auto"),
        help="Language for doctor/CHW outputs. 'auto' maps from --language (hi -> Hindi, else English).",
    )
    parser.add_argument(
        "--chw-model",
        default="llama3",
        help="Ollama model name for CHW support output.",
    )
    parser.add_argument(
        "--med42-model",
        default="thewindmom/llama3-med42-8b",
        help="Ollama model name for the deep medical reasoning stage.",
    )
    parser.add_argument(
        "--final-step-mode",
        choices=["quality", "fast"],
        default="quality",
        help="Final reasoning pipeline mode: quality (3-stage) or fast (single Med42 pass).",
    )
    parser.add_argument(
        "--ollama-url",
        default="http://localhost:11434/api/generate",
        help="Ollama generate endpoint URL.",
    )
    parser.add_argument(
        "--llm-timeout",
        type=float,
        default=120.0,
        help="Ollama request timeout in seconds.",
    )
    parser.add_argument(
        "--debug-llm",
        action="store_true",
        help="Print raw streamed LLM output (including JSON) for debugging.",
    )
    parser.add_argument(
        "--piper-dir",
        default=str(DEFAULT_PIPER_DIR),
        help="Folder containing piper.exe and voice model.",
    )
    parser.add_argument(
        "--piper-model",
        default=os.getenv("APP_PIPER_MODEL", "auto"),
        help="Piper model filename in the piper folder. Use 'auto' to select by response language.",
    )
    parser.add_argument(
        "--disable-tts",
        action="store_true",
        help="Disable Piper voice playback.",
    )
    parser.add_argument(
        "--profile-file",
        default=str(DEFAULT_PROFILE_PATH),
        help="Path to persist merged patient profile JSON.",
    )
    parser.add_argument(
        "--image-json-file",
        default="",
        help="Optional path to disease-image model JSON output to append into final layer input.",
    )
    parser.add_argument(
        "--wait-for-image-json",
        action="store_true",
        help="In hybrid mode, pause once before final report to optionally provide image JSON path.",
    )
    parser.add_argument(
        "--chw-output-file",
        default=str(DEFAULT_CHW_OUTPUT_PATH),
        help="File path to save latest CHW support output.",
    )
    parser.add_argument(
        "--agent-flags-file",
        default=str(DEFAULT_AGENT_FLAGS_PATH),
        help="Optional JSON file with risk flags from other agents.",
    )
    parser.add_argument(
        "--tasks-file",
        default=str(DEFAULT_TASKS_PATH),
        help="Optional JSON file with pending CHW tasks.",
    )
    parser.add_argument(
        "--schedule-file",
        default=str(DEFAULT_SCHEDULE_PATH),
        help="Optional JSON file with CHW schedule entries.",
    )
    parser.add_argument(
        "--sync-dir",
        default=str(DEFAULT_SYNC_DIR),
        help="Directory used for local sync packet import/export.",
    )
    parser.add_argument(
        "--import-sync",
        action="store_true",
        help="Import and merge sync packets from --sync-dir at startup.",
    )
    parser.add_argument(
        "--export-sync",
        action="store_true",
        help="Export a sync packet after each successful turn.",
    )
    parser.add_argument(
        "--speak-chw-output",
        action="store_true",
        help="Speak CHW output with Piper (recommended for CHW mode).",
    )
    parser.add_argument(
        "--chw-missing-threshold",
        type=int,
        default=0,
        help="Allow CHW generation in hybrid mode when missing fields are at or below this number.",
    )
    parser.add_argument(
        "--max-turns",
        type=int,
        default=6,
        help="Target maximum number of question turns for intake completion.",
    )
    parser.add_argument(
        "--run-from-profile",
        action="store_true",
        help="Skip intake conversation and run final pipeline once using existing profile file data.",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    piper_dir = Path(args.piper_dir)
    profile_path = Path(args.profile_file)
    image_json_path = Path(args.image_json_file) if args.image_json_file.strip() else None
    chw_output_path = Path(args.chw_output_file)
    agent_flags_path = Path(args.agent_flags_file)
    tasks_path = Path(args.tasks_file)
    schedule_path = Path(args.schedule_file)
    sync_dir = Path(args.sync_dir)
    response_language = resolve_response_language(args.response_language, args.language)
    piper_model = resolve_piper_model(piper_dir, args.piper_model, response_language)
    runtime_auto_language = args.response_language == "auto" and args.language is None
    language_locked = not runtime_auto_language
    image_model_data_raw = load_optional_json(image_json_path)
    image_model_data, image_warnings = validate_image_model_output(image_model_data_raw)
    image_branch_resolved = image_model_data is not None or not args.wait_for_image_json
    if image_json_path is not None:
        if image_model_data is not None:
            print(f"Image model JSON loaded: {image_json_path}")
        else:
            print(f"Warning: unable to load image model JSON: {image_json_path}")
    for warning in image_warnings:
        print(f"Warning: {warning}")

    if args.list_input_devices:
        list_input_devices()
        return

    # Start conversation runs from a clean profile. Keep profile intact when running directly from file.
    if not args.run_from_profile:
        save_json(profile_path, PATIENT_PROFILE_TEMPLATE)
        print(f"Profile reset for fresh run: {profile_path}")

    if args.device == "cuda":
        configure_windows_cuda_dll_paths()

    transcriber = OfflineTranscriber(
        model_name=args.model,
        device=args.device,
        input_device=args.input_device,
        sample_rate=args.sample_rate,
    )

    if args.import_sync:
        current_profile = load_json_or_default(profile_path, PATIENT_PROFILE_TEMPLATE)
        current_tasks = load_json_or_default(tasks_path, [])
        current_schedule = load_json_or_default(schedule_path, [])
        current_flags = load_json_or_default(agent_flags_path, {})

        merged_profile, merged_tasks, merged_schedule, merged_flags, imported_count = import_sync_packets(
            sync_dir=sync_dir,
            current_profile=current_profile if isinstance(current_profile, dict) else PATIENT_PROFILE_TEMPLATE,
            current_tasks=current_tasks,
            current_schedule=current_schedule,
            current_agent_flags=current_flags,
        )

        if imported_count > 0:
            save_json(profile_path, merged_profile)
            save_json(tasks_path, merged_tasks)
            save_json(schedule_path, merged_schedule)
            save_json(agent_flags_path, merged_flags)
            print(f"Imported {imported_count} sync packets from {sync_dir}.")

    intake_assistant: OllamaMedicalAssistant | None = None
    if args.mode in {"intake", "hybrid"}:
        intake_assistant = OllamaMedicalAssistant(
            model=args.llm_model,
            extractor_model=args.extractor_model,
            response_language=response_language,
            url=args.ollama_url,
            timeout_sec=args.llm_timeout,
            profile_path=profile_path,
            max_turns=args.max_turns,
            debug_llm=args.debug_llm,
        )

    chw_assistant: CHWSupportAssistant | None = None
    if args.mode in {"chw", "hybrid"}:
        chw_assistant = CHWSupportAssistant(
            model=args.chw_model,
            med42_model=args.med42_model,
            final_step_mode=args.final_step_mode,
            response_language=response_language,
            url=args.ollama_url,
            timeout_sec=args.llm_timeout,
            output_path=chw_output_path,
            debug_llm=args.debug_llm,
        )

    if args.run_from_profile:
        if chw_assistant is None:
            print("--run-from-profile requires --mode chw or --mode hybrid.")
            return

        latest_profile = load_json_or_default(profile_path, PATIENT_PROFILE_TEMPLATE)
        agent_flags = load_json_or_default(agent_flags_path, {})
        pending_tasks = load_json_or_default(tasks_path, [])
        schedule = load_json_or_default(schedule_path, [])

        print("Running final pipeline from existing profile...")
        chw_reply = chw_assistant.generate(
            profile=latest_profile if isinstance(latest_profile, dict) else PATIENT_PROFILE_TEMPLATE,
            image_data=image_model_data,
            agent_flags=agent_flags,
            pending_tasks=pending_tasks,
            schedule=schedule,
            follow_up_question=None,
            stream_output=True,
        )

        if not args.disable_tts and (args.mode == "chw" or args.speak_chw_output):
            speak(
                clean_chw_for_tts(chw_reply),
                piper_dir=piper_dir,
                piper_model=piper_model,
            )

        if args.export_sync:
            sync_profile = merge_profile_with_image_data(
                latest_profile if isinstance(latest_profile, dict) else PATIENT_PROFILE_TEMPLATE,
                image_model_data,
            )
            packet_path = export_sync_packet(
                sync_dir=sync_dir,
                profile=sync_profile,
                pending_tasks=pending_tasks,
                schedule=schedule,
                agent_flags=agent_flags,
            )
            print(f"Sync packet exported: {packet_path}")
        return

    print("Press Enter to start recording. Type 'q' then Enter to quit.")
    while True:
        command = input("> ").strip().lower()
        if command == "q":
            print("Exiting.")
            break

        transcript = transcriber.listen_and_transcribe(
            duration_sec=args.duration,
            language=args.language,
            dynamic_recording=args.dynamic_recording,
            max_duration_sec=args.max_duration,
            silence_duration_sec=args.silence_duration,
            silence_threshold=args.silence_threshold,
        )

        if transcript:
            if runtime_auto_language and not language_locked:
                detected_language = detect_runtime_language_from_transcript(transcript)
                response_language = detected_language
                piper_model = resolve_piper_model(piper_dir, args.piper_model, response_language)
                if intake_assistant is not None:
                    intake_assistant.response_language = response_language
                if chw_assistant is not None:
                    chw_assistant.response_language = response_language
                language_locked = True
                print(f"Detected language: {response_language}; using TTS voice: {piper_model}")

            print(f"You: {transcript}")

            latest_profile = load_json_or_default(profile_path, PATIENT_PROFILE_TEMPLATE)
            agent_flags = load_json_or_default(agent_flags_path, {})
            pending_tasks = load_json_or_default(tasks_path, [])
            schedule = load_json_or_default(schedule_path, [])

            try:
                if intake_assistant is not None:
                    doctor_tts_streamer: StreamingPiperSpeaker | None = None
                    if not args.disable_tts and args.mode in {"intake", "hybrid"}:
                        doctor_tts_streamer = StreamingPiperSpeaker(
                            piper_dir=piper_dir,
                            piper_model=piper_model,
                        )

                    doctor_reply = intake_assistant.ask(
                        transcript,
                        on_visible_delta=(doctor_tts_streamer.feed_delta if doctor_tts_streamer else None),
                    )

                    if doctor_tts_streamer is not None:
                        doctor_tts_streamer.close()

                    latest_profile = intake_assistant.profile

                run_chw = False
                if chw_assistant is not None:
                    if args.mode == "chw":
                        run_chw = True
                    elif intake_assistant is not None:
                        run_chw = intake_assistant.should_run_chw(args.chw_missing_threshold)
                    else:
                        run_chw = True

                if run_chw and chw_assistant is not None:
                    if args.mode == "hybrid" and not image_branch_resolved:
                        print("Optional image branch before final report.")
                        raw_path = input("Image JSON path (press Enter to skip): ").strip().strip('"').strip("'")
                        if raw_path and raw_path.lower() != "q":
                            selected_path = Path(raw_path)
                            if not selected_path.is_absolute():
                                selected_path = (Path.cwd() / selected_path).resolve()
                            selected_raw = load_optional_json(selected_path)
                            selected_image_data, selected_warnings = validate_image_model_output(selected_raw)
                            if selected_image_data is not None:
                                image_model_data = selected_image_data
                                print(f"Image model JSON loaded: {selected_path}")
                            else:
                                print(f"Warning: unable to load image model JSON: {selected_path}")
                            for warning in selected_warnings:
                                print(f"Warning: {warning}")
                        else:
                            print("Proceeding without image model JSON.")
                        image_branch_resolved = True

                    if args.mode == "hybrid" and intake_assistant is not None and not intake_assistant.final_profile_ready:
                        print("Finalizing profile from conversation...")
                        extraction_ok = intake_assistant.finalize_profile_from_conversation()
                        if not extraction_ok:
                            print("Final extraction failed; continue conversation and try again.")
                            continue
                        latest_profile = intake_assistant.profile

                    follow_up = transcript if args.mode == "chw" else None
                    chw_reply = chw_assistant.generate(
                        profile=latest_profile if isinstance(latest_profile, dict) else PATIENT_PROFILE_TEMPLATE,
                        image_data=image_model_data,
                        agent_flags=agent_flags,
                        pending_tasks=pending_tasks,
                        schedule=schedule,
                        follow_up_question=follow_up,
                        stream_output=True,
                    )

                    if not args.disable_tts and (args.mode == "chw" or args.speak_chw_output):
                        speak(
                            clean_chw_for_tts(chw_reply),
                            piper_dir=piper_dir,
                            piper_model=piper_model,
                        )

                    if args.mode == "hybrid":
                        print("Hybrid session complete.")
                        break
                elif args.mode == "hybrid" and intake_assistant is not None:
                    if intake_assistant.awaiting_finalize_confirmation:
                        print(
                            "Waiting for final confirmation. Please answer Yes/No "
                            "(or Hindi: हाँ/नहीं)."
                        )
                    else:
                        print(
                            "Intake in progress. Keep answering; say 'done' when ready to finalize. "
                            f"(turn {intake_assistant.turn_count}/{intake_assistant.max_turns})"
                        )

                if args.export_sync:
                    sync_profile = merge_profile_with_image_data(
                        latest_profile if isinstance(latest_profile, dict) else PATIENT_PROFILE_TEMPLATE,
                        image_model_data,
                    )
                    packet_path = export_sync_packet(
                        sync_dir=sync_dir,
                        profile=sync_profile,
                        pending_tasks=pending_tasks,
                        schedule=schedule,
                        agent_flags=agent_flags,
                    )
                    print(f"Sync packet exported: {packet_path}")
            except requests.RequestException as exc:
                print(f"LLM request failed: {exc}")
            except RuntimeError as exc:
                print(f"LLM error: {exc}")
            except FileNotFoundError as exc:
                print(f"TTS setup error: {exc}")
            except subprocess.CalledProcessError as exc:
                print(f"TTS generation failed: {exc}")
        else:
            print("No speech detected. Try again.")


if __name__ == "__main__":
    main()
