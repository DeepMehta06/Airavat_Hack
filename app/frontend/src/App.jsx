import { useState } from 'react';
import ConfidencePanel from './components/ConfidencePanel';
import './index.css';

// ─── PDF Generation Utility ───────────────────────────────────────────────────
function generatePDF(data, patientMode) {
  const content = `
AIRAVAT — RURAL HEALTHCARE INTELLIGENCE MESH
Clinical Assessment Report
============================================
Patient Type   : ${patientMode === 'new' ? 'New Patient' : 'Returning Patient'}
Language       : ${data._lang || 'en'}
Generated At   : ${new Date().toLocaleString()}

ASSESSMENT RESULT
-----------------
Prediction     : ${data.prediction} RISK
Decision       : ${data.decision}
Confidence     : ${data.confidence !== null ? Math.round(data.confidence * 100) + '%' : 'OVERRIDE — AI deferred to clinical observation'}
Conflict State : ${data.display_state}

EXPLANATION
-----------
${data.explanation}

UNCERTAINTY
-----------
${data.uncertainty}

DIRECTED ACTION
---------------
${data.action}

${data.override_reason ? `SAFETY OVERRIDE REASON\n----------------------\n${data.override_reason}\n` : ''}
${data.improve_confidence?.length > 0 ? `TO IMPROVE ACCURACY\n--------------------\n${data.improve_confidence.map(s => '• ' + s).join('\n')}\n` : ''}
CONFIDENCE BREAKDOWN
--------------------
Data Completeness : ${Math.round((data.confidence_breakdown?.data_completeness || 0) * 100)}%
Input Clarity     : ${Math.round((data.confidence_breakdown?.image_quality || 0) * 100)}%
Signal Strength   : ${Math.round((data.confidence_breakdown?.signal_strength || 0) * 100)}%
Data Recency      : ${Math.round((data.confidence_breakdown?.data_recency || 1) * 100)}%

============================================
DISCLAIMER: This report is AI-assisted. Always defer to qualified medical personnel.
Airavat — Offline-first Rural Health Intelligence Mesh
  `.trim();

  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `airavat_report_${Date.now()}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}

// ─── Screen 1: Patient Mode Selection ─────────────────────────────────────────
function PatientModeScreen({ onSelect }) {
  return (
    <div style={{ textAlign: 'center' }}>
      <p style={{ color: '#94a3b8', marginBottom: '40px' }}>Who are you helping today?</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {[
          { mode: 'new', emoji: '🆕', label: 'New Patient', desc: 'First visit — start fresh assessment' },
          { mode: 'old', emoji: '🔄', label: 'Returning Patient', desc: 'Following up on previous visit' },
          { mode: 'chatbot', emoji: '💬', label: 'Ask Health Doubts', desc: 'Chat with the AI assistant' },
        ].map(({ mode, emoji, label, desc }) => (
          <button
            key={mode}
            onClick={() => onSelect(mode)}
            className="action-btn btn-outline"
            style={{ flexDirection: 'column', gap: '4px', padding: '20px' }}
          >
            <span style={{ fontSize: '1.5rem' }}>{emoji}</span>
            <span style={{ fontWeight: 700, fontSize: '1.05rem' }}>{label}</span>
            <span style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 400 }}>{desc}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── Screen 2: Input Collection ───────────────────────────────────────────────
const CONDITIONS = [
  { id: 'pillar_1_maternal', label: '🩸 Maternal / Pregnancy Risk' },
  { id: 'pillar_2_tb', label: '🫁 TB Adherence' },
  { id: 'pillar_3_pesticide', label: '☠️ Pesticide Exposure' },
  { id: 'pillar_4_ulcer', label: '🦶 Foot Ulcer / Wound' },
  { id: 'pillar_5_surgical', label: '🏥 Surgical Site Infection' },
];

const SYMPTOM_MAP = {
  pillar_1_maternal: ['heavy_bleeding', 'fainting', 'very_weak_pulse', 'moderate_bleeding', 'headache'],
  pillar_2_tb: ['missed_doses_>3', 'hemoptysis', 'rapid_weight_loss', 'night_sweats'],
  pillar_3_pesticide: ['seizures', 'respiratory_distress', 'pinpoint_pupils', 'excessive_salivation'],
  pillar_4_ulcer: ['necrosis', 'black_tissue', 'pus_heavy', 'spreading_redness', 'wound_worsening'],
  pillar_5_surgical: ['high_fever', 'pus_discharge', 'wound_dehiscence', 'swelling'],
};

function InputScreen({ patientMode, onAnalyze, lang }) {
  const [condition, setCondition] = useState('');
  const [symptoms, setSymptoms] = useState([]);
  const [prediction, setPrediction] = useState('medium');
  const [blurScore, setBlurScore] = useState(0.1);
  const [imageAttached, setImageAttached] = useState(false);
  const [confidence, setConfidence] = useState(75);

  const toggleSymptom = (s) =>
    setSymptoms(prev => prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s]);

  const handleSubmit = () => {
    if (!condition) { alert('Please select a condition type.'); return; }

    const signalMap = {};
    symptoms.forEach(s => { signalMap[s] = 1.0; });

    const payload = {
      agent_id: condition,
      prediction,
      actionable_recommendation: prediction === 'high' ? 'REFER IMMEDIATELY' : 'MONITOR',
      base_model_confidence: confidence,
      strong_positive_signals: signalMap,
      strong_negative_signals: {},
      input_quality: {
        is_missing_key_vitals: false,
        image_blur_score: imageAttached ? blurScore : null,
        audio_snr: null,
        missing_fields: symptoms.length === 0 ? ['symptoms'] : []
      },
      language: lang
    };
    onAnalyze(payload);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Condition */}
      <div>
        <div className="segment-label">Condition Type</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
          {CONDITIONS.map(c => (
            <button key={c.id} onClick={() => { setCondition(c.id); setSymptoms([]); }}
              className="action-btn btn-outline"
              style={{ padding: '12px', background: condition === c.id ? 'rgba(96,165,250,0.15)' : '', borderColor: condition === c.id ? '#60a5fa' : 'rgba(255,255,255,0.1)', justifyContent: 'flex-start', gap: '8px' }}>
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Symptoms */}
      {condition && (
        <div>
          <div className="segment-label">Reported Symptoms (tap all that apply)</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '8px' }}>
            {SYMPTOM_MAP[condition]?.map(s => (
              <button key={s} onClick={() => toggleSymptom(s)}
                style={{ padding: '6px 12px', borderRadius: '20px', border: '1px solid', fontSize: '0.8rem', cursor: 'pointer', background: symptoms.includes(s) ? 'rgba(239,68,68,0.2)' : 'rgba(255,255,255,0.03)', borderColor: symptoms.includes(s) ? '#ef4444' : 'rgba(255,255,255,0.1)', color: 'white' }}>
                {symptoms.includes(s) ? '✓ ' : ''}{s.replace(/_/g, ' ')}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Image */}
      <div>
        <div className="segment-label">Attach Image / Photo</div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginTop: '8px' }}>
          <button onClick={() => setImageAttached(!imageAttached)}
            className="action-btn btn-outline" style={{ padding: '10px 20px', flex: 1 }}>
            {imageAttached ? '📸 Image Attached' : '📎 Attach Image'}
          </button>
          {imageAttached && (
            <div style={{ flex: 2 }}>
              <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginBottom: '4px' }}>
                Image Quality: {blurScore < 0.3 ? '✅ Clear' : blurScore < 0.6 ? '⚠️ Fair' : '🔴 Blurry'}
              </div>
              <input type="range" min="0" max="1" step="0.05" value={blurScore}
                onChange={e => setBlurScore(parseFloat(e.target.value))}
                style={{ width: '100%' }} />
            </div>
          )}
        </div>
      </div>

      {/* AI Risk */}
      <div>
        <div className="segment-label">Agent Risk Prediction</div>
        <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
          {['low', 'medium', 'high'].map(r => (
            <button key={r} onClick={() => setPrediction(r)}
              className="action-btn btn-outline"
              style={{ flex: 1, padding: '10px', background: prediction === r ? 'rgba(96,165,250,0.15)' : '', borderColor: prediction === r ? '#60a5fa' : 'rgba(255,255,255,0.1)' }}>
              {r.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {/* Base Confidence Slider */}
      <div>
        <div className="segment-label">Base Model Confidence: {confidence}%</div>
        <input type="range" min="20" max="100" step="5" value={confidence}
          onChange={e => setConfidence(parseInt(e.target.value))}
          style={{ width: '100%', marginTop: '8px' }} />
      </div>

      <button onClick={handleSubmit} className="action-btn btn-primary" style={{ marginTop: '10px' }}>
        🔍 Analyze with Pillar 8
      </button>
    </div>
  );
}

// ─── Screen 3: Result + CHW Override + PDF ─────────────────────────────────────
function ResultScreen({ data, agentId, onOverride, onReset, onGeneratePDF, loading }) {
  const [chwDecision, setChwDecision] = useState(null);
  const [logged, setLogged] = useState(false);

  const handleCHWAction = async (decision) => {
    setChwDecision(decision);
    const wasOverride = decision !== data.prediction;

    try {
      await fetch('http://localhost:8000/api/v1/log-interaction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          agent_id: agentId,
          inputs_meta: {
            blur_score: data.confidence_breakdown?.image_quality,
            missing_fields: []
          },
          ai_recommendation: data.prediction,
          chw_final_decision: decision
        })
      });
      setLogged(true);
      if (wasOverride) onOverride(decision);
    } catch (e) {
      console.error('Logging failed (offline ok):', e);
      setLogged(true);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px', opacity: 0.7 }}>
          🔬 Analyzing with safety engines...
        </div>
      ) : (
        <>
          <ConfidencePanel data={data} />

          {/* CHW Decision */}
          {!chwDecision && (
            <div className="confidence-card" style={{ padding: '20px' }}>
              <div className="segment-label">CHW Final Decision (Pillar 9 Learning)</div>
              <p style={{ fontSize: '0.85rem', color: '#94a3b8', margin: '8px 0 16px' }}>
                Your decision is logged locally and used to improve the AI over time.
              </p>
              <div style={{ display: 'flex', gap: '10px' }}>
                <button onClick={() => handleCHWAction(data.prediction)}
                  className="action-btn btn-primary" style={{ flex: 1, padding: '14px' }}>
                  ✅ I Agree with AI
                </button>
                <button onClick={() => handleCHWAction(data.prediction === 'HIGH' ? 'LOW' : 'HIGH')}
                  className="action-btn btn-outline" style={{ flex: 1, padding: '14px', borderColor: '#f59e0b', color: '#fcd34d' }}>
                  ✏️ I Disagree — Override
                </button>
              </div>
            </div>
          )}

          {/* Logged Feedback */}
          {logged && (
            <div style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.3)', borderRadius: '12px', padding: '12px', fontSize: '0.85rem', color: '#6ee7b7', textAlign: 'center' }}>
              ✅ Interaction logged locally (Pillar 9). No data left the device.
            </div>
          )}

          {/* PDF & Reset */}
          <div style={{ display: 'flex', gap: '10px' }}>
            <button onClick={() => onGeneratePDF(data)} className="action-btn btn-primary" style={{ flex: 1 }}>
              📄 Generate PDF Report
            </button>
            <button onClick={onReset} className="action-btn btn-outline" style={{ flex: 1 }}>
              🔄 New Assessment
            </button>
          </div>
        </>
      )}
    </div>
  );
}

// ─── Main App Orchestrator ─────────────────────────────────────────────────────
function App() {
  const [screen, setScreen] = useState('mode');   // mode → input → result
  const [patientMode, setPatientMode] = useState(null);
  const [selectedLang, setSelectedLang] = useState('en');
  const [panelData, setPanelData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [currentAgent, setCurrentAgent] = useState(null);

  const handleAnalyze = async (payload) => {
    setCurrentAgent(payload.agent_id);
    setScreen('result');
    setLoading(true);
    try {
      const res = await fetch('http://localhost:8000/api/v1/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, language: selectedLang })
      });
      const data = await res.json();
      setPanelData({ ...data, _lang: selectedLang });
    } catch (e) {
      alert('Cannot connect to backend. Is the FastAPI server running?');
      setScreen('input');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setPanelData(null);
    setPatientMode(null);
    setScreen('mode');
  };

  const SCREEN_TITLES = {
    mode: 'Who are you helping?',
    input: 'Patient Assessment',
    result: 'Safety Analysis'
  };

  return (
    <div style={{ paddingBottom: '60px' }}>
      {/* Header */}
      <div style={{ textAlign: 'center', marginBottom: '30px' }}>
        <h1 style={{ margin: '0 0 4px', fontSize: '2.2rem', fontWeight: '800', background: 'linear-gradient(to right, #60a5fa, #10b981)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
          Airavat
        </h1>
        <p style={{ color: '#94a3b8', fontSize: '0.9rem', margin: '0 0 16px' }}>Rural Healthcare Intelligence Mesh</p>

        {/* Lang Selector */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', marginBottom: '12px' }}>
          {['en', 'hi', 'mr', 'gu'].map(lang => (
            <button key={lang} onClick={() => setSelectedLang(lang)}
              className="breakdown-toggle"
              style={{ background: selectedLang === lang ? 'rgba(96,165,250,0.2)' : 'transparent', borderColor: selectedLang === lang ? '#60a5fa' : 'rgba(255,255,255,0.1)' }}>
              {lang.toUpperCase()}
            </button>
          ))}
        </div>

        {/* Breadcrumb */}
        <div style={{ fontSize: '0.7rem', letterSpacing: '1.5px', color: '#64748b', textTransform: 'uppercase' }}>
          {['Mode', 'Input', 'Analysis'].map((s, i) => {
            const screens = ['mode', 'input', 'result'];
            const active = screens.indexOf(screen) >= i;
            return (
              <span key={s}>
                <span style={{ color: active ? '#60a5fa' : '#334155', fontWeight: active ? 700 : 400 }}>{s}</span>
                {i < 2 && <span style={{ margin: '0 8px', color: '#334155' }}>→</span>}
              </span>
            );
          })}
        </div>
      </div>

      {/* Screens */}
      {screen === 'mode' && <PatientModeScreen onSelect={mode => { setPatientMode(mode); setScreen(mode === 'chatbot' ? 'chatbot' : 'input'); }} />}
      {screen === 'input' && <InputScreen patientMode={patientMode} onAnalyze={handleAnalyze} lang={selectedLang} />}
      {screen === 'result' && (
        <ResultScreen
          data={panelData}
          agentId={currentAgent}
          loading={loading}
          onOverride={(d) => console.log('CHW override recorded:', d)}
          onReset={handleReset}
          onGeneratePDF={(d) => generatePDF(d, patientMode)}
        />
      )}
      {screen === 'chatbot' && (
        <div style={{ textAlign: 'center', padding: '40px', border: '2px dashed rgba(255,255,255,0.05)', borderRadius: '20px', color: '#64748b' }}>
          <p style={{ fontSize: '2rem' }}>💬</p>
          <p>Chatbot integration coming from P6 (Voice/NLU) team.</p>
          <button onClick={handleReset} className="action-btn btn-outline" style={{ marginTop: '20px' }}>← Go Back</button>
        </div>
      )}
    </div>
  );
}

export default App;
