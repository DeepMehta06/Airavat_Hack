import { useState } from 'react';
import { VoiceInput } from '@/components/ui/VoiceInput';
import type { Patient } from '@/types';
import { X } from 'lucide-react';
import { useI18n } from '@/i18n';

interface StepProps {
  formData: Partial<Patient> & { id: string };
  updateForm: (updates: Partial<Patient>) => void;
  isOnline: boolean;
}

const COMMON_COMPLAINTS = ['Fever','Cough','Breathlessness','Chest pain','Headache','Vomiting','Diarrhea','Weakness','Swelling','Pain','Bleeding','Skin rash','Eye problem','Ear pain','Difficulty walking'];

const inputClass = "w-full bg-emerald-900/40 border border-white/10 text-white placeholder-white/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-emerald-500 transition-colors";
const labelClass = "block text-white/70 text-xs font-semibold mb-1.5 uppercase tracking-wide";

export default function Step5Complaints({ formData, updateForm, isOnline }: StepProps) {
  const { t } = useI18n();
  const [tagInput, setTagInput] = useState('');
  const complaints = formData.chiefComplaints ?? [];

  const addTag = (tag: string) => {
    const t = tag.trim();
    if (t && !complaints.includes(t)) {
      updateForm({ chiefComplaints: [...complaints, t] });
    }
    setTagInput('');
  };

  const removeTag = (tag: string) => {
    updateForm({ chiefComplaints: complaints.filter(c => c !== tag) });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag(tagInput);
    }
  };

  const handleVoice = (text: string) => {
    // Split transcript on common separators into multiple tags
    text.split(/[,，、\n]/).forEach(t => addTag(t));
  };

  return (
    <div className="space-y-5">
      {/* Chief Complaints */}
      <div>
        <label className={labelClass}>{t('Chief Complaints')} *</label>
        {/* Tag display */}
        <div className="flex flex-wrap gap-2 mb-2">
          {complaints.map(c => (
            <span key={c} className="flex items-center gap-1 bg-emerald-600/20 border border-emerald-500/30 text-emerald-300 text-xs px-2.5 py-1 rounded-full">
              {c}
              <button type="button" onClick={() => removeTag(c)}>
                <span className="sr-only">Remove complaint</span>
                <X className="w-3 h-3 opacity-60 hover:opacity-100" />
              </button>
            </span>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={tagInput}
            onChange={e => setTagInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t('Type complaint and press Enter')}
            className={`${inputClass} flex-1`}
          />
          <VoiceInput isOnline={isOnline} onTranscript={handleVoice} fieldLabel={t('Chief Complaints')} />
        </div>
        {/* Common shortcuts */}
        <div className="flex flex-wrap gap-1.5 mt-2">
          {COMMON_COMPLAINTS.map(c => (
            <button key={c} type="button" onClick={() => addTag(c)}
              className={`text-xs px-2.5 py-1 rounded-full border transition-all ${
                complaints.includes(c) ? 'bg-emerald-600/30 border-emerald-500/50 text-emerald-300' : 'bg-white/5 border-white/10 text-white/50 hover:border-white/20 hover:text-white/70'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {/* Duration */}
      <div>
        <label className={labelClass}>{t('Duration of Current Symptoms')}</label>
        <div className="flex gap-3">
          <input
            type="number"
            value={formData.symptomDurationDays ?? ''}
            onChange={e => updateForm({ symptomDurationDays: +e.target.value || undefined })}
            placeholder="e.g. 5"
            className={`${inputClass} flex-1`}
          />
          <select title={t('Duration of Current Symptoms')} className="bg-emerald-900/40 border border-white/10 text-white rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-emerald-500">
            <option value="days">{t('Days')}</option>
            <option value="weeks">{t('Weeks')}</option>
            <option value="months">{t('Months')}</option>
          </select>
        </div>
      </div>

      {/* Pain Score */}
      <div>
        <label className={labelClass}>{t('Pain Score')}</label>
        <div className="flex items-center gap-4">
          <input
            type="range"
            min={0} max={10}
            value={formData.painScore ?? 0}
            onChange={e => updateForm({ painScore: +e.target.value })}
            title={t('Pain Score')}
            aria-label={t('Pain Score')}
            className="flex-1 accent-emerald-500"
          />
          <div className="text-center min-w-[60px]">
            <span className="text-2xl">{['😊','😊','🙂','😐','😕','😟','😣','😣','😩','😩','😱'][formData.painScore ?? 0]}</span>
            <p className="text-white font-bold text-sm">{formData.painScore ?? 0}/10</p>
          </div>
        </div>
        <div className="flex justify-between text-white/30 text-[10px] mt-1">
          <span>{t('No pain')}</span><span>{t('Severe')}</span>
        </div>
      </div>
    </div>
  );
}
