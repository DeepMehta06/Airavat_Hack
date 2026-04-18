import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { VoiceInput } from '@/components/ui/VoiceInput';
import type { Patient, MedicationEntry, SurgeryEntry, HospitalizationEntry } from '@/types';

interface StepProps {
  formData: Partial<Patient> & { id: string };
  updateForm: (updates: Partial<Patient>) => void;
  isOnline: boolean;
}

const CHRONIC_SHORTCUTS = ['Diabetes','Hypertension','Asthma','COPD','Heart disease','Thyroid disorder','Epilepsy','HIV/AIDS','Sickle cell anemia','Malnutrition','Tuberculosis'];
const ALLERGY_SHORTCUTS = ['Penicillin','Sulfa drugs','Aspirin','Latex','Dust','Pollen','Peanuts'];
const VACCINES = ['BCG','Hepatitis B','OPV','DPT','Measles/MR','Typhoid','Tetanus (TT)','Hepatitis A','Varicella','COVID-19'];

const inputClass = "w-full bg-emerald-900/40 border border-white/10 text-white placeholder-white/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-emerald-500 transition-colors";
const labelClass = "block text-white/70 text-xs font-semibold mb-1.5 uppercase tracking-wide";

function TagInput({ tags, onAdd, onRemove, shortcuts, isOnline, label }: {
  tags: string[]; onAdd: (t: string) => void; onRemove: (t: string) => void;
  shortcuts?: string[]; isOnline: boolean; label: string;
}) {
  const [input, setInput] = useState('');
  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); if (input.trim()) { onAdd(input.trim()); setInput(''); } }
  };
  return (
    <div>
      <div className="flex flex-wrap gap-1.5 mb-2">
        {tags.map(t => (
          <span key={t} className="flex items-center gap-1 bg-emerald-600/20 border border-emerald-500/30 text-emerald-300 text-xs px-2.5 py-1 rounded-full">
            {t}<button type="button" onClick={() => onRemove(t)}><X className="w-3 h-3 opacity-60" /></button>
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <input type="text" value={input} onChange={e => setInput(e.target.value)} onKeyDown={handleKey} placeholder={`Type and press Enter`} className={`${inputClass} flex-1`} />
        <VoiceInput isOnline={isOnline} onTranscript={t => { onAdd(t.trim()); }} fieldLabel={label} />
      </div>
      {shortcuts && (
        <div className="flex flex-wrap gap-1.5 mt-2">
          {shortcuts.map(s => (
            <button key={s} type="button" onClick={() => onAdd(s)}
              className={`text-xs px-2.5 py-1 rounded-full border transition-all ${tags.includes(s) ? 'bg-emerald-600/30 border-emerald-500/50 text-emerald-300' : 'bg-white/5 border-white/10 text-white/50 hover:border-white/20'}`}>
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Step6Medical({ formData, updateForm, isOnline }: StepProps) {
  const meds = formData.currentMedications ?? [];
  const allergies = formData.knownAllergies ?? [];
  const conditions = formData.chronicConditions ?? [];
  const surgeries = formData.pastSurgeries ?? [];
  const hosps = formData.pastHospitalizations ?? [];
  const immun = formData.immunizationHistory ?? {};

  const addCondition = (t: string) => {
    if (!conditions.includes(t)) {
      const updates: Partial<Patient> = { chronicConditions: [...conditions, t] };
      if (t === 'Diabetes') updates.diabetic = true;
      if (t === 'Hypertension') updates.hypertensive = true;
      if (t === 'Tuberculosis' || t === 'TB') updates.tbPatient = true;
      updateForm(updates);
    }
  };

  const addMed = () => {
    const entry: MedicationEntry = { name: '', dose: '', frequency: '', since: '' };
    updateForm({ currentMedications: [...meds, entry] });
  };

  const updateMed = (i: number, field: keyof MedicationEntry, value: string) => {
    const next = [...meds];
    next[i] = { ...next[i], [field]: value };
    updateForm({ currentMedications: next });
  };

  const addSurgery = () => updateForm({ pastSurgeries: [...surgeries, { procedure: '', year: undefined, hospital: '' }] });
  const updateSurgery = (i: number, field: keyof SurgeryEntry, value: string | number) => {
    const next = [...surgeries];
    next[i] = { ...next[i], [field]: value };
    updateForm({ pastSurgeries: next });
  };

  const addHosp = () => updateForm({ pastHospitalizations: [...hosps, { reason: '', year: undefined, duration: '' }] });
  const updateHosp = (i: number, field: keyof HospitalizationEntry, value: string | number) => {
    const next = [...hosps];
    next[i] = { ...next[i], [field]: value };
    updateForm({ pastHospitalizations: next });
  };

  return (
    <div className="space-y-7">
      {/* Medications */}
      <div>
        <label className={labelClass}>Current Medications</label>
        <div className="space-y-2">
          {meds.map((m, i) => (
            <div key={i} className="grid grid-cols-4 gap-2 p-3 bg-white/5 rounded-xl border border-white/8">
              <input type="text" value={m.name} onChange={e => updateMed(i, 'name', e.target.value)} placeholder="Name" className={inputClass} />
              <input type="text" value={m.dose ?? ''} onChange={e => updateMed(i, 'dose', e.target.value)} placeholder="Dose" className={inputClass} />
              <select value={m.frequency ?? ''} onChange={e => updateMed(i, 'frequency', e.target.value)} className={inputClass}>
                <option value="">Frequency</option>
                {['OD','BD','TDS','QID','SOS','Weekly'].map(f => <option key={f}>{f}</option>)}
              </select>
              <div className="flex gap-1">
                <input type="text" value={m.since ?? ''} onChange={e => updateMed(i, 'since', e.target.value)} placeholder="Since" className={`${inputClass} flex-1`} />
                <button type="button" onClick={() => updateForm({ currentMedications: meds.filter((_, j) => j !== i) })} className="text-red-400 hover:text-red-300 px-2">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
          <button type="button" onClick={addMed} className="flex items-center gap-2 text-emerald-400 text-sm hover:text-emerald-300">
            <Plus className="w-4 h-4" /> Add Medication
          </button>
        </div>
      </div>

      {/* Allergies */}
      <div>
        <label className={labelClass}>Known Allergies</label>
        <TagInput tags={allergies} onAdd={t => { if (!allergies.includes(t)) updateForm({ knownAllergies: [...allergies, t] }); }} onRemove={t => updateForm({ knownAllergies: allergies.filter(a => a !== t) })} shortcuts={ALLERGY_SHORTCUTS} isOnline={isOnline} label="Allergies" />
      </div>

      {/* Chronic Conditions */}
      <div>
        <label className={labelClass}>Chronic / Ongoing Conditions</label>
        <TagInput tags={conditions} onAdd={addCondition} onRemove={t => updateForm({ chronicConditions: conditions.filter(c => c !== t) })} shortcuts={CHRONIC_SHORTCUTS} isOnline={isOnline} label="Conditions" />
        {formData.tbPatient && (
          <div className="mt-3 p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl space-y-2">
            <p className="text-amber-400 text-xs font-semibold">TB Patient Details</p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-white/50 text-[10px] uppercase">Treatment Start</label>
                <input type="date" value={formData.tbTreatmentStart ?? ''} onChange={e => updateForm({ tbTreatmentStart: e.target.value })} className={inputClass} />
              </div>
              <div>
                <label className="text-white/50 text-[10px] uppercase">Regimen</label>
                <select value={formData.tbRegimen ?? ''} onChange={e => updateForm({ tbRegimen: e.target.value })} className={inputClass}>
                  <option value="">Select</option>
                  {['Cat I','Cat II','MDR-TB','Other'].map(r => <option key={r}>{r}</option>)}
                </select>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Past Surgeries */}
      <div>
        <label className={labelClass}>Past Surgeries</label>
        <div className="space-y-2">
          {surgeries.map((s, i) => (
            <div key={i} className="grid grid-cols-4 gap-2 p-3 bg-white/5 rounded-xl border border-white/8">
              <input type="text" value={s.procedure} onChange={e => updateSurgery(i, 'procedure', e.target.value)} placeholder="Procedure" className={`${inputClass} col-span-2`} />
              <input type="number" value={s.year ?? ''} onChange={e => updateSurgery(i, 'year', +e.target.value)} placeholder="Year" className={inputClass} />
              <div className="flex gap-1">
                <input type="text" value={s.hospital ?? ''} onChange={e => updateSurgery(i, 'hospital', e.target.value)} placeholder="Hospital" className={`${inputClass} flex-1`} />
                <button type="button" onClick={() => updateForm({ pastSurgeries: surgeries.filter((_, j) => j !== i) })} className="text-red-400 px-2"><X className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
          <button type="button" onClick={addSurgery} className="flex items-center gap-2 text-emerald-400 text-sm hover:text-emerald-300">
            <Plus className="w-4 h-4" /> Add Surgery
          </button>
        </div>
      </div>

      {/* Past Hospitalizations */}
      <div>
        <label className={labelClass}>Past Hospitalizations</label>
        <div className="space-y-2">
          {hosps.map((h, i) => (
            <div key={i} className="grid grid-cols-4 gap-2 p-3 bg-white/5 rounded-xl border border-white/8">
              <input type="text" value={h.reason} onChange={e => updateHosp(i, 'reason', e.target.value)} placeholder="Reason" className={`${inputClass} col-span-2`} />
              <input type="number" value={h.year ?? ''} onChange={e => updateHosp(i, 'year', +e.target.value)} placeholder="Year" className={inputClass} />
              <div className="flex gap-1">
                <input type="text" value={h.duration ?? ''} onChange={e => updateHosp(i, 'duration', e.target.value)} placeholder="Duration" className={`${inputClass} flex-1`} />
                <button type="button" onClick={() => updateForm({ pastHospitalizations: hosps.filter((_, j) => j !== i) })} className="text-red-400 px-2"><X className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
          <button type="button" onClick={addHosp} className="flex items-center gap-2 text-emerald-400 text-sm hover:text-emerald-300">
            <Plus className="w-4 h-4" /> Add Hospitalization
          </button>
        </div>
      </div>

      {/* Immunization */}
      <div>
        <label className={labelClass}>Immunization Status</label>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {VACCINES.map(v => (
            <label key={v} className="flex items-center gap-2 cursor-pointer p-2 rounded-lg hover:bg-white/5">
              <input type="checkbox" checked={!!immun[v]} onChange={e => updateForm({ immunizationHistory: { ...immun, [v]: e.target.checked } })}
                className="accent-emerald-500 w-4 h-4" />
              <span className="text-white/70 text-xs">{v}</span>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
