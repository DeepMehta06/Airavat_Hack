import { VoiceInput } from '@/components/ui/VoiceInput';
import type { Patient, FamilyHistoryRecord } from '@/types';

interface StepProps {
  formData: Partial<Patient> & { id: string };
  updateForm: (updates: Partial<Patient>) => void;
  isOnline: boolean;
}

const CONDITIONS: { key: keyof FamilyHistoryRecord; label: string }[] = [
  { key: 'diabetes',     label: 'Diabetes' },
  { key: 'hypertension', label: 'Hypertension' },
  { key: 'tuberculosis', label: 'Tuberculosis' },
  { key: 'heartDisease', label: 'Heart Disease' },
  { key: 'cancer',       label: 'Cancer' },
  { key: 'mentalIllness',label: 'Mental Illness' },
  { key: 'kidneyDisease',label: 'Kidney Disease' },
  { key: 'asthma',       label: 'Asthma' },
  { key: 'sickleCell',   label: 'Sickle Cell Anemia' },
];

const inputClass = "w-full bg-emerald-900/40 border border-white/10 text-white placeholder-white/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-emerald-500 transition-colors";
const labelClass = "block text-white/70 text-xs font-semibold mb-1.5 uppercase tracking-wide";

type TriState = boolean | undefined;

function TriToggle({ value, onChange }: { value: TriState; onChange: (v: TriState) => void }) {
  return (
    <div className="flex gap-1">
      {(['yes', 'no', '?'] as const).map(opt => {
        const isActive =
          opt === 'yes' ? value === true :
          opt === 'no'  ? value === false :
          value === undefined;
        return (
          <button
            key={opt}
            type="button"
            onClick={() => onChange(opt === 'yes' ? true : opt === 'no' ? false : undefined)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
              isActive && opt === 'yes' ? 'bg-red-500/30 border border-red-500/50 text-red-300' :
              isActive && opt === 'no'  ? 'bg-emerald-600/20 border border-emerald-500/30 text-emerald-400' :
              isActive ? 'bg-white/10 border border-white/20 text-white/50' :
              'bg-white/5 border border-white/10 text-white/30'
            }`}
          >
            {opt === 'yes' ? 'Yes' : opt === 'no' ? 'No' : '?'}
          </button>
        );
      })}
    </div>
  );
}

export default function Step7Family({ formData, updateForm, isOnline }: StepProps) {
  const fh = formData.familyHistory ?? {};

  const update = (key: keyof FamilyHistoryRecord, value: boolean | string | undefined) => {
    updateForm({ familyHistory: { ...fh, [key]: value } });
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3">
        {CONDITIONS.map(c => (
          <div key={c.key} className="flex items-center justify-between p-3 bg-white/5 rounded-xl border border-white/8">
            <span className="text-white/80 text-sm">{c.label}</span>
            <TriToggle
              value={fh[c.key] as boolean | undefined}
              onChange={v => update(c.key, v)}
            />
          </div>
        ))}
      </div>

      {/* Additional Notes */}
      <div>
        <label className={labelClass}>Additional Family History Notes</label>
        <div className="flex gap-2">
          <textarea
            value={fh.notes ?? ''}
            onChange={e => update('notes', e.target.value)}
            placeholder="Any other relevant family history..."
            rows={3}
            className={`${inputClass} resize-none flex-1`}
          />
          <VoiceInput isOnline={isOnline} onTranscript={t => update('notes', (fh.notes ?? '') + ' ' + t)} fieldLabel="Family Notes" />
        </div>
      </div>
    </div>
  );
}
