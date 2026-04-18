from __future__ import annotations

import json
import os
import shutil
import subprocess
import threading
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import TextIO

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import StreamingResponse

from ..config import ROOT_DIR


router = APIRouter(tags=["voice-terminal"])

MAX_BUFFERED_EVENTS = 1200
TAIL_EVENTS_ON_CONNECT = 250
AUTO_ENTER_COOLDOWN_SEC = 0.8

COMMAND_ARGS = [
    "speech_to_text.py",
    "--mode",
    "hybrid",
    "--device",
    "cuda",
    "--model",
    "large-v3",
    "--dynamic-recording",
    "--max-duration",
    "25",
    "--silence-duration",
    "1.4",
    "--silence-threshold",
    "0.005",
    "--input-device",
    "1",
    "--language",
    "en",
    "--llm-model",
    "thewindmom/llama3-med42-8b",
    "--extractor-model",
    "thewindmom/llama3-med42-8b",
    "--chw-model",
    "thewindmom/llama3-med42-8b",
    "--med42-model",
    "thewindmom/llama3-med42-8b",
    "--max-turns",
    "6",
    "--chw-missing-threshold",
    "0",
    "--speak-chw-output",
]


class VoiceTerminalState:
    def __init__(self) -> None:
        self.process: subprocess.Popen[str] | None = None
        self.event_id = 0
        self.events: list[dict] = []
        self.condition = threading.Condition()
        self.process_lock = threading.Lock()
        self.last_auto_enter_at = 0.0


state = VoiceTerminalState()


def _iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _python_executable() -> str:
    is_windows = os.name == "nt"
    candidate = ROOT_DIR / ".venv" / ("Scripts" if is_windows else "bin") / ("python.exe" if is_windows else "python")
    if candidate.exists():
        return str(candidate)

    discovered = shutil.which("python")
    if discovered:
        return discovered

    raise HTTPException(status_code=500, detail={"error": "No python executable found"})


def _script_working_dir() -> Path:
    target = ROOT_DIR / "python"
    if not target.exists():
        raise HTTPException(status_code=500, detail={"error": f"Speech script folder not found: {target}"})
    return target


def _profile_path() -> Path:
    return _script_working_dir() / "patient_profile.json"


def _load_profile_json(path: Path) -> object | None:
    if not path.exists():
        return None

    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=500, detail={"error": f"Invalid patient profile JSON: {exc}"}) from exc


def _append_event(channel: str, text: str, kind: str = "line") -> dict:
    payload = {
        "id": 0,
        "channel": channel,
        "kind": kind,
        "text": text,
        "timestamp": _iso_now(),
    }
    with state.condition:
        state.event_id += 1
        payload["id"] = state.event_id
        state.events.append(payload)
        if len(state.events) > MAX_BUFFERED_EVENTS:
            state.events = state.events[-MAX_BUFFERED_EVENTS:]
        state.condition.notify_all()
    return payload


def _arg_value(flag: str, default: str | None = None) -> str | None:
    try:
        index = COMMAND_ARGS.index(flag)
    except ValueError:
        return default

    next_index = index + 1
    if next_index >= len(COMMAND_ARGS):
        return default
    return COMMAND_ARGS[next_index]


def _ollama_url() -> str:
    return (
        _arg_value("--ollama-url")
        or os.getenv("OLLAMA_URL")
        or "http://localhost:11434/api/generate"
    )


def _warm_models() -> None:
    configured_models = [
        _arg_value("--llm-model"),
        _arg_value("--extractor-model"),
        _arg_value("--chw-model"),
        _arg_value("--med42-model"),
    ]
    seen: set[str] = set()
    models: list[str] = []
    for model in configured_models:
        if not model or model in seen:
            continue
        seen.add(model)
        models.append(model)

    if not models:
        return

    url = _ollama_url()
    _append_event("status", f"Warming models via {url}...", kind="warmup")

    for model in models:
        payload = {
            "model": model,
            "prompt": "warmup",
            "stream": False,
            "keep_alive": "20m",
        }
        body = json.dumps(payload).encode("utf-8")
        request = urllib.request.Request(
            url,
            data=body,
            headers={"Content-Type": "application/json"},
            method="POST",
        )

        started_at = time.monotonic()
        try:
            with urllib.request.urlopen(request, timeout=90) as response:
                response.read(128)
            elapsed = time.monotonic() - started_at
            _append_event("status", f"Model warmup ready: {model} ({elapsed:.1f}s)", kind="warmup")
        except (urllib.error.URLError, TimeoutError, OSError, ValueError) as exc:
            _append_event("status", f"Model warmup skipped for {model}: {exc}", kind="warmup")


def _reset_event_buffer() -> None:
    with state.condition:
        state.event_id = 0
        state.events = []
        state.condition.notify_all()


def _should_auto_enter(line: str) -> bool:
    text = line.strip()
    if not text:
        return False

    return (
        text.startswith("Intake in progress.")
        or text.startswith("Waiting for final confirmation.")
        or text.startswith("Optional image branch before final report.")
    )


def _auto_enter_if_needed(line: str) -> None:
    if not _should_auto_enter(line):
        return

    now = time.monotonic()
    with state.process_lock:
        process = state.process
        if not _is_running(process) or process is None or process.stdin is None:
            return
        if now - state.last_auto_enter_at < AUTO_ENTER_COOLDOWN_SEC:
            return

        try:
            process.stdin.write("\n")
            process.stdin.flush()
        except OSError:
            return

        state.last_auto_enter_at = now

    _append_event("status", "Auto-triggered next recording turn.", kind="stdin")


def _read_pipe(pipe: TextIO, channel: str) -> None:
    try:
        for raw_line in iter(pipe.readline, ""):
            line = raw_line.rstrip("\r\n")
            _append_event(channel, line)
            if channel == "stdout":
                _auto_enter_if_needed(line)
    finally:
        try:
            pipe.close()
        except OSError:
            pass


def _monitor_exit(proc: subprocess.Popen[str]) -> None:
    code = proc.wait()
    _append_event("status", f"Speech process exited (code={code}).", kind="process-exit")
    with state.process_lock:
        if state.process is proc:
            state.process = None


def _is_running(proc: subprocess.Popen[str] | None) -> bool:
    return bool(proc and proc.poll() is None)


def _start_process(auto_enter: bool = True, warm_models: bool = True) -> dict:
    with state.process_lock:
        if _is_running(state.process):
            return {"running": True, "alreadyRunning": True}

        # Fresh process should start with a fresh event history for frontend rendering.
        _reset_event_buffer()

        python_exec = _python_executable()
        working_dir = _script_working_dir()

        env = os.environ.copy()
        env["PYTHONUNBUFFERED"] = "1"

        command = [python_exec, *COMMAND_ARGS]

        try:
            process = subprocess.Popen(
                command,
                cwd=working_dir,
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                bufsize=1,
                env=env,
            )
        except OSError as exc:
            raise HTTPException(status_code=500, detail={"error": f"Failed to launch speech process: {exc}"}) from exc

        state.process = process
        state.last_auto_enter_at = 0.0

    _append_event("status", f"Running: {' '.join(command)}", kind="process-start")
    _append_event("status", f"CWD: {_script_working_dir()}", kind="process-start")

    if process.stdout is not None:
        threading.Thread(target=_read_pipe, args=(process.stdout, "stdout"), daemon=True).start()
    if process.stderr is not None:
        threading.Thread(target=_read_pipe, args=(process.stderr, "stderr"), daemon=True).start()
    threading.Thread(target=_monitor_exit, args=(process,), daemon=True).start()

    if warm_models:
        _warm_models()

    if auto_enter:
        _send_stdin("\n")

    return {
        "running": True,
        "alreadyRunning": False,
        "command": command,
        "cwd": str(_script_working_dir()),
    }


def _send_stdin(payload: str) -> None:
    with state.process_lock:
        process = state.process

    if not _is_running(process):
        raise HTTPException(status_code=409, detail={"error": "Speech process is not running"})

    assert process is not None  # For type checkers.
    if process.stdin is None:
        raise HTTPException(status_code=500, detail={"error": "Speech process stdin is unavailable"})

    try:
        process.stdin.write(payload)
        process.stdin.flush()
    except OSError as exc:
        raise HTTPException(status_code=500, detail={"error": f"Failed to write to speech process: {exc}"}) from exc


def _stop_process() -> dict:
    with state.process_lock:
        process = state.process

    if not _is_running(process):
        return {"running": False, "message": "Speech process is already stopped"}

    assert process is not None

    try:
        if process.stdin is not None:
            process.stdin.write("q\n")
            process.stdin.flush()
    except OSError:
        pass

    try:
        process.wait(timeout=5)
    except subprocess.TimeoutExpired:
        process.terminate()
        try:
            process.wait(timeout=3)
        except subprocess.TimeoutExpired:
            process.kill()

    return {"running": False, "message": "Stop signal sent"}


def _events_after(cursor: int, timeout_sec: float = 20.0) -> list[dict]:
    deadline = time.monotonic() + timeout_sec
    with state.condition:
        while True:
            new_events = [event for event in state.events if int(event.get("id", 0)) > cursor]
            if new_events:
                return new_events

            remaining = deadline - time.monotonic()
            if remaining <= 0:
                return []
            state.condition.wait(timeout=remaining)


@router.get("/api/voice-terminal/status")
def voice_terminal_status():
    with state.process_lock:
        running = _is_running(state.process)

    return {
        "running": running,
        "script": "python/speech_to_text.py",
        "args": COMMAND_ARGS,
    }


@router.get("/api/voice-terminal/patient-profile")
def voice_terminal_patient_profile():
    with state.process_lock:
        running = _is_running(state.process)

    profile_path = _profile_path()
    payload = _load_profile_json(profile_path)
    if payload is None:
        return {
            "running": running,
            "available": False,
            "profile": None,
            "path": str(profile_path),
            "updatedAt": None,
        }

    updated_at = datetime.fromtimestamp(profile_path.stat().st_mtime, tz=timezone.utc).isoformat()
    return {
        "running": running,
        "available": True,
        "profile": payload,
        "path": str(profile_path),
        "updatedAt": updated_at,
    }


@router.post("/api/voice-terminal/start")
def voice_terminal_start(payload: dict | None = None):
    body = payload or {}
    auto_enter = bool(body.get("autoEnter", True))
    warm_models = bool(body.get("warmModels", True))
    result = _start_process(auto_enter=auto_enter, warm_models=warm_models)
    if result.get("alreadyRunning") and bool(body.get("recordIfRunning", True)):
        _send_stdin("\n")
        _append_event("status", "Sent Enter to continue recording.", kind="stdin")
    return result


@router.post("/api/voice-terminal/record")
def voice_terminal_record():
    _send_stdin("\n")
    _append_event("status", "Sent Enter to speech process.", kind="stdin")
    return {"success": True, "message": "Recording trigger sent"}


@router.post("/api/voice-terminal/stop")
def voice_terminal_stop():
    result = _stop_process()
    _append_event("status", "Stop requested from frontend.", kind="stop-request")
    return result


@router.get("/api/voice-terminal/stream")
def voice_terminal_stream(cursor: int = Query(default=-1, ge=-1)):
    def event_generator():
        local_cursor = cursor
        if local_cursor < 0:
            with state.condition:
                if state.events:
                    # Replay a short tail to recover lines after transient reconnects.
                    local_cursor = max(0, int(state.events[-1]["id"]) - TAIL_EVENTS_ON_CONNECT)
                else:
                    local_cursor = 0

        while True:
            events = _events_after(local_cursor)
            if not events:
                yield ": keep-alive\n\n"
                continue

            for event in events:
                local_cursor = int(event["id"])
                body = json.dumps(event, ensure_ascii=True)
                yield f"id: {event['id']}\nevent: terminal\ndata: {body}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
