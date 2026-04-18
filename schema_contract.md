# Pillar 8 Inter-Agent JSON Contract

**To: Teams working on Pillars 1-7**  
**From: Pillar 8 (Uncertainty & Explainability)**

To ensure the rural mesh works smoothly, Pillar 8 requires your Triage Agents to output their data in the following JSON format. Send this payload as a `POST` request to `/api/v1/analyze`.

### Request Schema (What YOU send to Pillar 8)

```json
{
  "agent_id": "pillar_1_maternal",
  "actionable_recommendation": "HIGH RISK OF HEMORRHAGE - REFER IMMEDIATELY",
  "base_model_confidence": 88.5,
  "strong_positive_signals": {
    "bp_systolic_below_90": 0.45,
    "pulse_above_110": 0.30
  },
  "strong_negative_signals": {
    "patient_age_under_35": 0.15
  },
  "input_quality": {
    "is_missing_key_vitals": false,
    "image_blur_score": null,
    "audio_snr": null,
    "missing_fields": ["delivery_time_mins", "placenta_status"]
  }
}
```

### Key Rules
1. **`base_model_confidence`**: Must be a float between `0.0` and `100.0`.
2. **`strong_positive_signals`**: These are the features that pushed your risk score UP. Provide the feature name and its weight/importance.
3. **`input_quality`**: If you analyze images (Pillar 4/5), provide `image_blur_score` (1.0 is sharp, 0.0 is completely blurry). If you handle voice (Pillar 6), provide `audio_snr`. If vitals are missing, populate `missing_fields`.

---

### Response Schema (What Pillar 8 provides to the UI)

```json
{
  "calibrated_score": 68.0,
  "trust_band": "MODERATE",
  "plain_language_explanation": "The system suggests HIGH RISK OF HEMORRHAGE - REFER IMMEDIATELY. This is mainly because of: bp_systolic_below_90, pulse_above_110. However, caution is advised because: Missing data fields: delivery_time_mins, placenta_status.",
  "action_blocked": false,
  "ui_warning_messages": [
    "Missing data fields: delivery_time_mins, placenta_status."
  ]
}
```
