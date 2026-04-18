import type { Patient } from '@/types';
import { AlertTriangle } from 'lucide-react';
import { useI18n } from '@/i18n';

interface StepProps {
  formData: Partial<Patient> & { id: string };
  updateForm: (updates: Partial<Patient>) => void;
  isOnline: boolean;
}

const inputClass = "w-full bg-emerald-900/40 border border-white/10 text-white placeholder-white/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-emerald-500 transition-colors";
const labelClass = "block text-white/70 text-xs font-semibold mb-1.5 uppercase tracking-wide";

interface VitalWarnProps { value?: number; min?: number; max?: number; msg: string }
function VitalWarn({ value, min, max, msg }: VitalWarnProps) {
  if (!value) return null;
  const warn = (min !== undefined && value < min) || (max !== undefined && value > max);
  if (!warn) return null;
  return (
    <div className="flex items-center gap-1.5 mt-1.5 text-amber-400 text-xs">
      <AlertTriangle className="w-3 h-3 shrink-0" />
      <span>{msg}</span>
    </div>
  );
}

export default function Step3Vitals({ formData, updateForm }: StepProps) {
  const { t } = useI18n();
  const h = formData.heightCm;
  const w = formData.weightKg;
  const bmi = h && w ? +(w / ((h / 100) ** 2)).toFixed(1) : undefined;

  // Auto-update BMI
  if (bmi && bmi !== formData.bmi) updateForm({ bmi });

  const bmiColor =
    !bmi ? '' :
    bmi < 18.5 ? 'text-amber-400' :
    bmi < 25   ? 'text-emerald-400' :
    bmi < 30   ? 'text-amber-400' : 'text-red-400';

  return (
    <div className="space-y-5">
      <p className="text-white/40 text-xs">{t('Record current measurements. Leave blank if equipment not available.')}</p>

      <div className="grid grid-cols-3 gap-4">
        <div>
          <label className={labelClass}>{t('Height (cm)')}</label>
          <input type="number" value={formData.heightCm ?? ''} onChange={e => updateForm({ heightCm: +e.target.value || undefined })} placeholder="e.g. 158" className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>{t('Weight (kg)')}</label>
          <input type="number" value={formData.weightKg ?? ''} onChange={e => updateForm({ weightKg: +e.target.value || undefined })} placeholder="e.g. 55" className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>{t('BMI (auto)')}</label>
          <div className={`w-full bg-white/5 border border-white/8 rounded-xl px-4 py-2.5 text-sm font-bold ${bmiColor}`}>
            {bmi ?? '—'}
            {bmi && <span className="text-white/30 ml-2 font-normal text-xs">
              {bmi < 18.5 ? t('Underweight') : bmi < 25 ? t('Normal') : bmi < 30 ? t('Overweight') : t('Obese')}
            </span>}
          </div>
        </div>
      </div>

      <div>
        <label className={labelClass}>{t('Blood Group')}</label>
        <select title={t('Blood Group')} value={formData.bloodGroup ?? 'unknown'} onChange={e => updateForm({ bloodGroup: e.target.value as Patient['bloodGroup'] })} className={inputClass}>
          {['A+','A-','B+','B-','AB+','AB-','O+','O-','unknown'].map(g => <option key={g} value={g}>{g === 'unknown' ? t('Unknown') : g}</option>)}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className={labelClass}>{t('Blood Pressure')}</label>
          <div className="flex items-center gap-2">
            <input type="number" value={formData.bpSystolic ?? ''} onChange={e => updateForm({ bpSystolic: +e.target.value || undefined })} placeholder="Sys" className={inputClass} />
            <span className="text-white/40">/</span>
            <input type="number" value={formData.bpDiastolic ?? ''} onChange={e => updateForm({ bpDiastolic: +e.target.value || undefined })} placeholder="Dia" className={inputClass} />
          </div>
          <VitalWarn value={formData.bpSystolic} max={160} msg={t('High BP - consider referral')} />
          <p className="text-white/30 text-[10px] mt-1">mmHg</p>
        </div>
        <div>
          <label className={labelClass}>{t('Heart Rate')}</label>
          <input type="number" value={formData.heartRateBpm ?? ''} onChange={e => updateForm({ heartRateBpm: +e.target.value || undefined })} placeholder="bpm" className={inputClass} />
          <VitalWarn value={formData.heartRateBpm} max={120} msg={t('Tachycardia')} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className={labelClass}>{t('SpO2 (%)')}</label>
          <input type="number" value={formData.spo2Percent ?? ''} onChange={e => updateForm({ spo2Percent: +e.target.value || undefined })} placeholder="e.g. 97" min={50} max={100} className={inputClass} />
          <VitalWarn value={formData.spo2Percent} min={94} msg={t('SpO2 below normal - consider emergency referral')} />
        </div>
        <div>
          <label className={labelClass}>{t('Temperature (deg F)')}</label>
          <input type="number" value={formData.temperatureF ?? ''} onChange={e => updateForm({ temperatureF: +e.target.value || undefined })} placeholder="e.g. 98.6" className={inputClass} />
          <VitalWarn value={formData.temperatureF} max={103} msg={t('High fever')} />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div>
          <label className={labelClass}>{t('Hemoglobin (g/dL)')}</label>
          <input type="number" value={formData.hemoglobinGpdl ?? ''} onChange={e => updateForm({ hemoglobinGpdl: +e.target.value || undefined })} placeholder="e.g. 11.5" step={0.1} className={inputClass} />
          {formData.hemoglobinGpdl && formData.hemoglobinGpdl < 7 && (
            <p className="text-red-400 text-xs mt-1 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> {t('Critical - <7 g/dL')}</p>
          )}
          {formData.hemoglobinGpdl && formData.hemoglobinGpdl >= 7 && formData.hemoglobinGpdl < 10 && (
            <p className="text-amber-400 text-xs mt-1">{t('Low hemoglobin')}</p>
          )}
        </div>
        <div>
          <label className={labelClass}>{t('Blood Sugar Fasting')}</label>
          <input type="number" value={formData.bloodSugarFasting ?? ''} onChange={e => updateForm({ bloodSugarFasting: +e.target.value || undefined })} placeholder="mg/dL" className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>{t('Blood Sugar PP')}</label>
          <input type="number" value={formData.bloodSugarPP ?? ''} onChange={e => updateForm({ bloodSugarPP: +e.target.value || undefined })} placeholder="mg/dL" className={inputClass} />
        </div>
      </div>
    </div>
  );
}
