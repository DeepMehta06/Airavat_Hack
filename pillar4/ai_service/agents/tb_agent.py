from __future__ import annotations


def analyze(symptoms: str | None):
    text = (symptoms or "").strip().lower()

    if "missed doses" in text:
        return "high risk"
    if "cough" in text and "fever" in text:
        return "moderate risk"
    return "low risk"
