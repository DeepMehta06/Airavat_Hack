from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv

# Load env variables before anything else
load_dotenv()

from schemas import TriageAgentOutput, Pillar8Response
from engine import calculate_confidence
from generator import generate_explanation
from logger import log_interaction
import uvicorn

app = FastAPI(title="Pillar 8: Clinical Safety Controller")

# Allow React PWA to talk to this API
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class InteractionLogRequest(BaseModel):
    agent_id: str
    inputs_meta: dict
    ai_recommendation: str
    chw_final_decision: str

@app.get("/")
def health_check():
    return {"status": "ok", "agent": "Pillar 8 - Safety Controller"}

@app.post("/api/v1/analyze", response_model=Pillar8Response)
def analyze_risk_and_explain(payload: TriageAgentOutput):
    """
    Main endpoint for Pillar 8.
    Calculates safety-calibrated confidence and generates structured explanations.
    """
    try:
        # 1. Run Clinical Safety Engine
        safety_results = calculate_confidence(payload)
        
        # 2. Generate Structured Explanation
        explanation_data = generate_explanation(
            input_data=payload,
            final_conf=safety_results["final_confidence"],
            conflict=safety_results["conflict"],
            decision=safety_results["decision"]
        )
        
        # 3. Construct and Return Response
        return Pillar8Response(
            prediction=payload.prediction.upper(),
            confidence=safety_results["final_confidence"],
            conflict=safety_results["conflict"],
            decision=safety_results["decision"],
            display_state=safety_results["display_state"],
            override_reason=safety_results.get("override_reason"),
            explanation=explanation_data["summary"],
            uncertainty=explanation_data["top_risk"],
            action=explanation_data["what_to_do"],
            
            # CHW Support Fields
            support_summary=explanation_data["summary"],
            support_top_risk=explanation_data["top_risk"],
            support_what_to_do=explanation_data["what_to_do"],
            support_watch_for=explanation_data["watch_for"],
            support_refer_if=explanation_data["refer_if"],
            
            # True XAI (Explainable AI) Components
            evidence_for=safety_results["evidence_for"],
            evidence_against=safety_results["evidence_against"],
            logic_trace=safety_results["logic_trace"],
            clinical_protocol=safety_results["clinical_protocol"],
            
            # Human-Centric XAI (for ASHA workers)
            trust_status=safety_results["trust_status"],
            human_trace=safety_results["human_trace"],

            improve_confidence=safety_results["improve"],
            ui_warning_messages=safety_results["warnings"],
            confidence_breakdown=safety_results["breakdown"],
            block_reason=safety_results.get("override_reason") # Alias for backward compatibility
        )

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Safety Controller Error: {str(e)}")

@app.post("/api/v1/log-interaction")
async def log_chw_interaction(payload: InteractionLogRequest):
    """
    Pillar 9 Endpoint: Logs an interaction for offline heuristic learning.
    """
    try:
        log_interaction(
            agent_id=payload.agent_id,
            inputs_meta=payload.inputs_meta,
            ai_recommendation=payload.ai_recommendation,
            chw_final_decision=payload.chw_final_decision
        )
        return {"status": "success", "message": "Interaction logged locally"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Logging Error: {str(e)}")

# For direct local testing
if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
