import { useState } from 'react';
import { X } from 'lucide-react';
import { VoiceInput } from '@/components/ui/VoiceInput';
import type { Patient } from '@/types';

interface StepProps {
  formData: Partial<Patient> & { id: string };
  updateForm: (updates: Partial<Patient>) => void;
  isOnline: boolean;
}

const CROP_SHORTCUTS = ['Cotton','Sugarcane','Wheat','Rice','Vegetables','Grapes','Onion','Soybean'];
const inputClass = "w-full bg-emerald-900/40 border border-white/10 text-white placeholder-white/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-emerald-500 transition-colors";
const labelClass = "block text-white/70 text-xs font-semibold mb-1.5 uppercase tracking-wide";

function Toggle({ value, onChange, yesLabel = 'Yes', noLabel = 'No' }: { value: boolean; onChange: (v: boolean) => void; yesLabel?: string; noLabel?: string }) {
  return (
    <div className="flex gap-2">
      <button type="button" onClick={() => onChange(true)} className={`px-4 py-2 rounded-xl text-sm font-semibold border transition-all ${value ? 'bg-emerald-600/30 border-emerald-500 text-emerald-300' : 'bg-white/5 border-white/10 text-white/50'}`}>{yesLabel}</button>
      <button type="button" onClick={() => onChange(false)} className={`px-4 py-2 rounded-xl text-sm font-semibold border transition-all ${!value ? 'bg-emerald-600/30 border-emerald-500 text-emerald-300' : 'bg-white/5 border-white/10 text-white/50'}`}>{noLabel}</button>
    </div>
  );
}

export default function Step8Occupational({ formData, updateForm, isOnline }: StepProps) {
  const [cropInput, setCropInput] = useState('');
  const crops = formData.cropTypes ?? [];

  const addCrop = (c: string) => {
    const t = c.trim();
    if (t && !crops.includes(t)) updateForm({ cropTypes: [...crops, t] });
    setCropInput('');
  };

  return (
    <div className="space-y-5">
      {/* Agricultural worker */}
      <div className="p-4 bg-white/5 rounded-xl border border-white/8">
        <div className="flex items-center justify-between mb-3">
          <label className={labelClass + ' mb-0'}>Agricultural Worker?</label>
          <Toggle value={!!formData.agriculturalWorker} onChange={v => updateForm({ agriculturalWorker: v })} />
        </div>

        {formData.agriculturalWorker && (
          <div>
            <label className={labelClass}>Crop Types</label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {crops.map(c => (
                <span key={c} className="flex items-center gap-1 bg-emerald-600/20 border border-emerald-500/30 text-emerald-300 text-xs px-2.5 py-1 rounded-full">
                  {c}<button type="button" onClick={() => updateForm({ cropTypes: crops.filter(x => x !== c) })}><X className="w-3 h-3 opacity-60" /></button>
                </span>
              ))}
            </div>
            <input type="text" value={cropInput} onChange={e => setCropInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCrop(cropInput); }}}
              placeholder="Type crop and press Enter" className={inputClass} />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {CROP_SHORTCUTS.map(c => (
                <button key={c} type="button" onClick={() => addCrop(c)}
                  className={`text-xs px-2.5 py-1 rounded-full border transition-all ${crops.includes(c) ? 'bg-emerald-600/30 border-emerald-500/50 text-emerald-300' : 'bg-white/5 border-white/10 text-white/50 hover:border-white/20'}`}>
                  {c}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Pesticide exposure */}
      <div className="p-4 bg-white/5 rounded-xl border border-white/8">
        <div className="flex items-center justify-between mb-3">
          <label className={labelClass + ' mb-0'}>Pesticide / Chemical Exposure?</label>
          <Toggle value={!!formData.pesticideExposure} onChange={v => updateForm({ pesticideExposure: v })} />
        </div>

        {formData.pesticideExposure && (
          <div>
            <label className={labelClass}>Type of Chemicals Exposed To</label>
            <div className="flex gap-2">
              <input type="text" value={formData.chemicalExposure ?? ''} onChange={e => updateForm({ chemicalExposure: e.target.value })} placeholder="e.g. organophosphates, unknown spray" className={`${inputClass} flex-1`} />
              <VoiceInput isOnline={isOnline} onTranscript={t => updateForm({ chemicalExposure: t.trim() })} fieldLabel="Chemical Exposure" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
