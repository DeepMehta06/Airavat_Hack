from __future__ import annotations

from typing import Any

try:
    from agents.tb_agent import analyze as tb_analyze
    from models import skin_model, wound_model
    from utils.response_builder import build_response
except ImportError:
    from ai_service.agents.tb_agent import analyze as tb_analyze
    from ai_service.models import skin_model, wound_model
    from ai_service.utils.response_builder import build_response


def route(mode: str, image, symptoms=None) -> Any:
    selected_mode = (mode or "").strip().lower()

    if selected_mode == "skin":
        return skin_model.predict(image)

    if selected_mode == "wound":
        return wound_model.predict(image)

    if selected_mode == "multi":
        skin_result = skin_model.predict(image)
        wound_result = wound_model.predict(image)
        tb_result = tb_analyze(symptoms)
        return build_response(skin=skin_result, wound=wound_result, tb=tb_result)

    raise ValueError("Invalid mode. Use skin, wound, or multi")
