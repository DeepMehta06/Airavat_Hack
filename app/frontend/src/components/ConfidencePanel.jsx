import React, { useState } from 'react';

export default function ConfidencePanel({ data }) {
  const [showTechnical, setShowTechnical] = useState(false);

  if (!data) return null;

  const {
    prediction,
    trust_status,
    human_trace,
    support_summary,
    support_top_risk,
    support_what_to_do,
    support_watch_for,
    support_refer_if,
    evidence_for,
    evidence_against,
    logic_trace,
    clinical_protocol,
    confidence_breakdown,
    display_state,
    decision,
    override_reason
  } = data;

  const getTheme = () => {
    if (display_state === 'OVERRIDE' || decision.includes('BLOCK')) return 'CRITICAL';
    if (prediction === 'HIGH' || display_state === 'CONFLICT') return 'MEDIUM';
    if (prediction === 'MEDIUM' || trust_status === 'UNRELIABLE / ACTION NEEDED') return 'LOW';
    return 'HIGH';
  };

  const theme = getTheme();

  return (
    <div className="confidence-card">
      {/* 1. PRIMARY TRUST STATUS (ASHA-FRIENDLY) */}
      <div className={`trust-header theme-${theme}`} style={{ textAlign: 'center', padding: '24px 16px' }}>
        <div style={{ fontSize: '0.9rem', opacity: 0.9, textTransform: 'uppercase', marginBottom: '8px', fontWeight: 700 }}>
          {clinical_protocol} Assessment
        </div>
        <div style={{ fontSize: '2.2rem', fontWeight: 950, marginBottom: '4px' }}>
          {trust_status}
        </div>
        <div style={{ fontSize: '1.1rem', opacity: 0.8 }}>
           Prediction: {prediction} RISK
        </div>
      </div>

      <div className="card-body" style={{ padding: '24px' }}>
        
        {/* 2. SIMPLE INSTRUCTIONS (HUMAN TRACE) */}
        {human_trace && human_trace.length > 0 && (
          <div style={{ marginBottom: '24px', background: 'rgba(255,255,255,0.03)', padding: '16px', borderRadius: '12px' }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#60a5fa', textTransform: 'uppercase', marginBottom: '12px' }}>
               Instructions for Accuracy
            </div>
            {human_trace.map((msg, i) => (
              <div key={i} style={{ fontSize: '1rem', color: '#e2e8f0', marginBottom: '10px', display: 'flex', gap: '10px' }}>
                 {msg}
              </div>
            ))}
          </div>
        )}

        {/* 3. CORE CLINICAL SUMMARY */}
        <div style={{ marginBottom: '24px' }}>
          <div style={{ fontSize: '1.1rem', fontWeight: 400, color: '#cbd5e1', lineHeight: '1.5' }}>
             {support_summary}
          </div>
        </div>

        {/* 4. ACTION PANEL */}
        <div style={{ marginBottom: '24px', background: theme === 'CRITICAL' ? '#450a0a' : 'rgba(16, 185, 129, 0.05)', border: `1px solid ${theme === 'CRITICAL' ? '#991b1b' : 'rgba(16, 185, 129, 0.2)'}`, borderRadius: '16px', padding: '20px' }}>
           <div style={{ fontSize: '0.8rem', fontWeight: 800, color: theme === 'CRITICAL' ? '#f87171' : '#10b981', textTransform: 'uppercase', marginBottom: '12px' }}>
              WHAT TO DO NOW
           </div>
           <div style={{ fontSize: '1.2rem', fontWeight: 700, color: '#fff', whiteSpace: 'pre-wrap' }}>
              {support_what_to_do}
           </div>
        </div>

        {/* 5. VIGILANCE PANEL */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '24px' }}>
           <div style={{ background: 'rgba(245, 158, 11, 0.05)', borderRadius: '12px', padding: '16px' }}>
              <div style={{ fontSize: '0.75rem', color: '#f59e0b', fontWeight: 800, marginBottom: '8px' }}>WATCH FOR (WARNINGS)</div>
              <div style={{ fontSize: '0.95rem', color: '#fcd34d' }}>{support_watch_for}</div>
           </div>
           <div style={{ background: 'rgba(239, 68, 68, 0.05)', borderRadius: '12px', padding: '16px' }}>
              <div style={{ fontSize: '0.75rem', color: '#ef4444', fontWeight: 800, marginBottom: '8px' }}>REFER IF</div>
              <div style={{ fontSize: '0.95rem', color: '#f87171', fontWeight: 600 }}>{support_refer_if}</div>
           </div>
        </div>

        {/* 6. ADVANCED CLINICAL ANALYTICS (Toggled for Admins/Doctors) */}
        <button 
           onClick={() => setShowTechnical(!showTechnical)}
           style={{ width: '100%', padding: '12px', background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: '8px', color: '#64748b', fontSize: '0.8rem', cursor: 'pointer' }}
        >
           {showTechnical ? 'Hide Clinical Reasoning' : 'View Clinical Reasoning & Data Math'}
        </button>

        {showTechnical && (
          <div style={{ marginTop: '20px', borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '20px' }}>
             {/* Evidence Grid */}
             <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '20px' }}>
                <div style={{ background: 'rgba(16, 185, 129, 0.05)', padding: '12px', borderRadius: '8px' }}>
                   <div style={{ fontSize: '0.7rem', color: '#10b981', fontWeight: 800, marginBottom: '8px' }}>CONFIRMING SIGNS</div>
                   {evidence_for.map((item, i) => <div key={i} style={{ fontSize: '0.8rem' }}>✅ {item}</div>)}
                </div>
                <div style={{ background: 'rgba(239, 68, 68, 0.05)', padding: '12px', borderRadius: '8px' }}>
                   <div style={{ fontSize: '0.7rem', color: '#ef4444', fontWeight: 800, marginBottom: '8px' }}>CONTRADICTIONS</div>
                   {evidence_against.map((item, i) => <div key={i} style={{ fontSize: '0.8rem' }}>❌ {item}</div>)}
                </div>
             </div>

             {/* Logic Trace */}
             <div style={{ background: '#0f172a', padding: '16px', borderRadius: '8px' }}>
                <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 800, marginBottom: '12px' }}>DETERMINISTIC LOGIC AUDIT</div>
                {logic_trace.map((step, i) => (
                  <div key={i} style={{ fontSize: '0.75rem', color: '#94a3b8', marginBottom: '4px' }}>→ {step}</div>
                ))}
             </div>
          </div>
        )}
      </div>
    </div>
  );
}
