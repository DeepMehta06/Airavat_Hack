import os
from schemas import TriageAgentOutput
from groq import Groq

# Initialize Groq client
api_key = os.environ.get("GROQ_API_KEY", "")
client = Groq(api_key=api_key) if api_key else None

def generate_explanation(input_data: TriageAgentOutput, final_conf: float, conflict: str, decision: str) -> dict:
    """
    Takes clinical logic data and translates it into a 5-segment CHW Support format.
    Segments: Summary, Top Risk, What To Do, Watch For, Refer If.
    """
    lang = input_data.language.lower()
    strong_factors = ", ".join(input_data.strong_positive_signals.keys()) if input_data.strong_positive_signals else "no alarming clinical symptoms"
    
    conf_text = f"{int(final_conf*100)}%" if final_conf is not None else "CLINICAL OVERRIDE"
    
    # 1. LOCALIZED OFFLINE FALLBACKS
    # These are more structured now to match the "CHW Support" format
    watch_for_en = "New symptoms, increasing pain, or worsening of current condition."
    refer_if_en = "Condition worsens or fails to improve with recommended management."

    if input_data.agent_id == "pillar_1_maternal":
        watch_for_en = "Heavy bleeding, fainting, severe headache, or blurry vision."
        refer_if_en = "Refer immediately if bleeding increases or patient becomes unresponsive."
    elif input_data.agent_id == "pillar_4_ulcer":
        watch_for_en = "Increasing pain, spreading redness, foul smell, or blackening of tissue."
        refer_if_en = "Refer if wound shows signs of deep infection (pus, fever) or necrosis."

    fallbacks = {
        "en": {
            "summary": f"The patient was assessed for {input_data.agent_id.replace('_', ' ')}. Risk predicted as {input_data.prediction.upper()}.",
            "top_risk": f"Primary concern based on: {strong_factors}.",
            "what_to_do": f"1. {input_data.actionable_recommendation}\n2. " + (f"System Action: {decision.replace('_', ' ')}" if decision != "PROCEED" else "Monitor condition."),
            "watch_for": watch_for_en,
            "refer_if": refer_if_en
        },
        "hi": {
            "summary": f"रोगी का {input_data.agent_id} के लिए मूल्यांकन किया गया था। जोखिम {input_data.prediction.upper()} बताया गया है।",
            "top_risk": f"मुख्य चिंता के संकेत: {strong_factors}।",
            "what_to_do": f"1. {input_data.actionable_recommendation}\n2. स्थिति की निगरानी करें।",
            "watch_for": "नए लक्षण या स्थिति का बिगड़ना।",
            "refer_if": "यदि स्थिति बिगड़ती है या प्रबंधन में सुधार नहीं होता है।"
        }
    }

    res = fallbacks.get(lang, fallbacks["en"])

    # Adjust "What To Do" for BLOCK_RETAKE (High quality focus)
    if decision == "BLOCK_RETAKE":
        res["what_to_do"] = "⚠️ DATA QUALITY ERROR: The image/audio quality is too poor for reliable analysis. Please perform a retake in better lighting or quieter conditions before continuing."
    elif decision == "BLOCK_REFER":
        res["what_to_do"] = "🚨 SAFETY BLOCK: Serious clinical symptoms contradict AI. Follow referral protocol immediately."

    # 2. GROQ LLM ENHANCEMENT (If online)
    if api_key and client:
        lang_names = {"en": "English", "hi": "Hindi", "mr": "Marathi", "gu": "Gujarati"}
        target_lang = lang_names.get(lang, "English")
        
        prompt = f'''
        You are a senior rural healthcare assistant. 
        Explain the medical decision to a community health worker in SIMPLE {target_lang}.
        
        Follow this EXACT structure and style:
        Summary: [1-2 sentences on patient situation]
        Top Risk: [Explain WHY the risk level is {input_data.prediction} using specific signals]
        What To Do: [Numbered list of immediate actions]
        Watch For: [Bullet points of red flags]
        Refer If: [Bullet points of escalation criteria]

        Context:
        Agent: {input_data.agent_id}
        Prediction: {input_data.prediction}
        Confidence: {conf_text}
        Key Signals: {strong_factors}
        Decision: {decision}
        
        Example for LOW RISK (Healthy):
        Summary: Patient appears healthy with no reported symptoms or medical history.
        Top Risk: None identified due to patient's overall good health.
        What To Do: 1. Monitor for new symptoms. 2. Regular check-ups.
        Watch For: New symptoms like fever or pain.
        Refer If: Condition fails to improve or new alarming signs appear.

        Example for HIGH RISK (Infection):
        Summary: Patient has fever and localized pain for 4 days.
        Top Risk: Wound infection. Redness and swelling suggest bacterial infection.
        What To Do: 1. Clean and dress wound. 2. Visit clinic within 24 hours.
        Watch For: Increasing pain or worsening wound appearance.
        Refer If: Condition worsens or management fails.
        '''
        
        try:
            response = client.chat.completions.create(
                messages=[{"role": "user", "content": prompt}],
                model="llama3-8b-8192",
            )
            text = response.choices[0].message.content
            
            # Simple parsing for the 5 fields
            parsed = {}
            lines = text.split("\n")
            current_key = None
            for line in lines:
                if ":" in line and any(k in line for k in ["Summary", "Top Risk", "What To Do", "Watch For", "Refer If"]):
                    key, val = line.split(":", 1)
                    current_key = key.strip().lower().replace(" ", "_")
                    parsed[current_key] = val.strip()
                elif current_key and line.strip():
                    parsed[current_key] += " " + line.strip()

            if all(k in parsed for k in ["summary", "top_risk", "what_to_do", "watch_for", "refer_if"]):
                return parsed

        except Exception:
            pass # Fallback to res

    return {
        "summary": res["summary"],
        "top_risk": res["top_risk"],
        "what_to_do": res["what_to_do"],
        "watch_for": res["watch_for"],
        "refer_if": res["refer_if"]
    }
