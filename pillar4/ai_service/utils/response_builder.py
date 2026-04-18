from __future__ import annotations


def _safe_conf(value):
    if value is None:
        return None
    try:
        return float(value)
    except Exception:
        return None


def _risk_rank(level: str) -> int:
    text = (level or "").strip().lower()
    if text == "high":
        return 3
    if text in {"moderate", "moderate risk", "medium"}:
        return 2
    return 1


def build_response(skin=None, wound=None, tb=None):
    summary = {
        "skin": skin.get("risk") if skin else "not-run",
        "wound": wound.get("severity") if wound else "not-run",
        "tb": tb if tb else "not-run",
    }

    confidence = {
        "skin": _safe_conf(skin.get("confidence")) if skin else None,
        "wound": _safe_conf(wound.get("confidence")) if wound else None,
    }

    recommendations = []

    if wound and wound.get("recommendation"):
        recommendations.append(str(wound["recommendation"]))

    if skin:
        skin_risk = (skin.get("risk") or "").strip().lower()
        if skin_risk == "high":
            recommendations.append("Urgent dermatology review is recommended")
        elif skin_risk == "medium":
            recommendations.append("Book a clinic follow-up for skin lesion assessment")

    if tb:
        tb_text = str(tb).strip().lower()
        if tb_text == "high risk":
            recommendations.append("Immediate TB adherence counseling is advised")
        elif tb_text == "moderate risk":
            recommendations.append("Monitor cough and fever and arrange TB screening")

    highest_risk_rank = max(
        _risk_rank(skin.get("risk") if skin else "low"),
        _risk_rank(tb if tb else "low"),
        3 if (wound and str(wound.get("severity", "")).lower() == "grade_4") else 1,
    )
    if highest_risk_rank >= 3:
        recommendations.append("Escalate case to higher-level care immediately")

    # Keep advice concise and avoid duplicates while preserving order.
    deduped = []
    seen = set()
    for item in recommendations:
        key = item.strip().lower()
        if key and key not in seen:
            seen.add(key)
            deduped.append(item)

    return {
        "summary": summary,
        "confidence": confidence,
        "recommendations": deduped,
    }
