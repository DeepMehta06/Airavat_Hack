import type { Patient } from '@/types';

interface StepProps {
  formData: Partial<Patient> & { id: string };
  updateForm: (updates: Partial<Patient>) => void;
  isOnline: boolean;
}

const inputClass = "w-full bg-emerald-900/40 border border-white/10 text-white placeholder-white/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-emerald-500 transition-colors";
const labelClass = "block text-white/70 text-xs font-semibold mb-1.5 uppercase tracking-wide";

function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex gap-2">
      <button type="button" onClick={() => onChange(true)} className={`px-4 py-2 rounded-xl text-sm font-semibold border transition-all ${value ? 'bg-emerald-600/30 border-emerald-500 text-emerald-300' : 'bg-white/5 border-white/10 text-white/50'}`}>Yes</button>
      <button type="button" onClick={() => onChange(false)} className={`px-4 py-2 rounded-xl text-sm font-semibold border transition-all ${!value ? 'bg-emerald-600/30 border-emerald-500 text-emerald-300' : 'bg-white/5 border-white/10 text-white/50'}`}>No</button>
    </div>
  );
}

export default function Step9Reproductive({ formData, updateForm }: StepProps) {
  return (
    <div className="space-y-5">
      <div className="p-3 bg-emerald-500/8 border border-emerald-500/15 rounded-xl text-emerald-400/80 text-xs">
        This section is for female patients. Skip if not applicable.
      </div>

      {/* Currently Pregnant */}
      <div className="p-4 bg-white/5 rounded-xl border border-white/8">
        <div className="flex items-center justify-between mb-4">
          <label className={labelClass + ' mb-0'}>Currently Pregnant?</label>
          <Toggle value={!!formData.isPregnant} onChange={v => updateForm({ isPregnant: v })} />
        </div>

        {formData.isPregnant && (
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Weeks of Pregnancy</label>
              <input type="number" value={formData.pregnancyWeeks ?? ''} onChange={e => updateForm({ pregnancyWeeks: +e.target.value || undefined })} min={1} max={42} placeholder="1–42" className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>ANC Visits</label>
              <input type="number" value={formData.ancVisits ?? ''} onChange={e => updateForm({ ancVisits: +e.target.value || undefined })} min={0} max={15} className={inputClass} />
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className={labelClass}>LMP (Last Menstrual Period)</label>
          <input type="date" value={formData.lmpDate ?? ''} onChange={e => updateForm({ lmpDate: e.target.value })} className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>Previous Delivery Type</label>
          <select value={formData.deliveryType ?? ''} onChange={e => updateForm({ deliveryType: e.target.value })} className={inputClass}>
            <option value="">Select</option>
            {['Normal','Caesarean','Instrumental','No previous delivery'].map(o => <option key={o} value={o}>{o}</option>)}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div>
          <label className={labelClass}>Gravida (Total Pregnancies)</label>
          <input type="number" value={formData.gravida ?? ''} onChange={e => updateForm({ gravida: +e.target.value || undefined })} min={0} className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>Parity (Deliveries)</label>
          <input type="number" value={formData.parity ?? ''} onChange={e => updateForm({ parity: +e.target.value || undefined })} min={0} className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>Abortions / Miscarriages</label>
          <input type="number" value={formData.abortions ?? ''} onChange={e => updateForm({ abortions: +e.target.value || undefined })} min={0} className={inputClass} />
        </div>
      </div>

      <div className="flex items-center justify-between p-4 bg-white/5 rounded-xl border border-white/8">
        <label className={labelClass + ' mb-0'}>Currently Breastfeeding?</label>
        <Toggle value={!!formData.breastfeeding} onChange={v => updateForm({ breastfeeding: v })} />
      </div>
    </div>
  );
}
