from pydantic import BaseModel, Field
from typing import List, Dict, Any, Optional
from datetime import datetime

# ==============================================================================
# THE RURAL HEALTH MESH: STANDARD INTER-AGENT SCHEMA
# Share this file with the teams building Pillars 1-7
# ==============================================================================

class InputQualityMetrics(BaseModel):
    """Metrics regarding the quality of the raw input fed to the triage agent."""
    is_missing_key_vitals: bool = Field(default=False, description="True if essential vitals are missing")
    image_blur_score: Optional[float] = Field(default=None, description="0.0=sharp, 1.0=completely blurry")
    audio_snr: Optional[float] = Field(default=None, description="Signal-to-noise ratio for voice inputs")
    missing_fields: List[str] = Field(default_factory=list, description="Names of missing required fields")

class TriageAgentOutput(BaseModel):
    """The standard payload EVERY Triage Agent (Pillars 1-7) MUST send to Pillar 8."""
    agent_id: str = Field(..., description="E.g., 'pillar_1_maternal'")
    prediction: str = Field(..., description="The clinical prediction: 'low', 'medium', or 'high'")
    actionable_recommendation: str = Field(..., description="E.g., 'REFER IMMEDIATELY'")
    base_model_confidence: float = Field(..., ge=0.0, le=100.0, description="The raw confidence score from the model (0-100)")
    
    # Feature Importance (For SHAP-style Explainability)
    strong_positive_signals: Dict[str, float] = Field(
        ..., 
        description="Features pushing risk HIGH. Key: Feature name, Value: Importance weight."
    )
    strong_negative_signals: Dict[str, float] = Field(
        default_factory=dict, 
        description="Features pushing risk LOW."
    )
    
    input_quality: InputQualityMetrics
    language: str = Field(default="en", description="Target language: en | hi | mr | gu")
    recorded_at: Optional[datetime] = Field(default=None, description="ISO timestamp of when data was recorded")

class Pillar8Response(BaseModel):
    """The structured Output Pillar 8 sends to the UI (React PWA)."""
    prediction: str = Field(..., description="Low | Medium | High")
    confidence: Optional[float] = Field(..., description="Calibrated confidence (0.0 to 1.0). May be None if OVERRIDE.")
    conflict: str = Field(..., description="critical | medium | low | none")
    decision: str = Field(..., description="PROCEED | VERIFY | ALERT_REFER | BLOCK_RETAKE | BLOCK_REFER")
    
    display_state: str = Field(default="NORMAL", description="NORMAL | CONFLICT | OVERRIDE")
    override_reason: Optional[str] = Field(default=None)
    
    # Structured Explanations
    explanation: str = Field(..., description="Primary reason for the decision")
    uncertainty: str = Field(..., description="Why the system might be uncertain")
    action: str = Field(..., description="The concrete next step for the CHW")
    
    # CHW Support Fields (Refined Format)
    support_summary: str = Field(default="", description="Patient & situation summary")
    support_top_risk: str = Field(default="", description="Why this risk score was given")
    support_what_to_do: str = Field(default="", description="Actionable checklist")
    support_watch_for: str = Field(default="", description="Red flags to monitor")
    support_refer_if: str = Field(default="", description="Escalation conditions")
    
    improve_confidence: List[str] = Field(default_factory=list, description="Actionable guidance to improve accuracy")
    ui_warning_messages: List[str] = Field(default_factory=list, description="Quality or clinical warnings")
    
    # True XAI (Explainable AI) Components
    evidence_for: List[str] = Field(default_factory=list, description="Clinical signs supporting the prediction")
    evidence_against: List[str] = Field(default_factory=list, description="Clinical signs contradicting the prediction")
    logic_trace: List[str] = Field(default_factory=list, description="Step-by-step reasoning path")
    clinical_protocol: str = Field(default="Standard Triage", description="The medical protocol followed")
    
    # Human-Centric XAI (for ASHA workers)
    trust_status: str = Field(default="Ready", description="Qualitative trust: Strong Trust | Verify Manually | Unreliable")
    human_trace: List[str] = Field(default_factory=list, description="Simple instructions why trust is low")
    
    # Transparency
    confidence_breakdown: Dict[str, float] = Field(..., description="Factor-wise breakdown (Data, Clarity, Signal)")
    block_reason: Optional[str] = Field(default=None, description="Explanation for the block")
