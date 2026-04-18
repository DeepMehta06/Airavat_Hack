import { VoiceInput } from '@/components/ui/VoiceInput';
import type { Patient } from '@/types';
import { useI18n } from '@/i18n';

interface StepProps {
  formData: Partial<Patient> & { id: string };
  updateForm: (updates: Partial<Patient>) => void;
  isOnline: boolean;
}

const GENDER_OPTIONS = [
  { value: 'male',              label: '♂ Male' },
  { value: 'female',            label: '♀ Female' },
  { value: 'other',             label: '⚧ Other' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say' },
];

const MARITAL_OPTIONS = ['Single', 'Married', 'Widowed', 'Divorced', 'Separated'];

const inputClass = "w-full bg-emerald-900/40 border border-white/10 text-white placeholder-white/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-emerald-500 transition-colors";
const labelClass = "block text-white/70 text-xs font-semibold mb-1.5 uppercase tracking-wide";

export default function Step1Personal({ formData, updateForm, isOnline }: StepProps) {
  const { t } = useI18n();

  return (
    <div className="space-y-5">
      {/* Full Name */}
      <div>
        <label className={labelClass}>{t('Full Name')} *</label>
        <div className="flex gap-2">
          <input
            type="text"
            value={formData.fullName ?? ''}
            onChange={e => updateForm({ fullName: e.target.value })}
            placeholder={t("Patient's full name")}
            className={`${inputClass} flex-1`}
          />
          <VoiceInput
            isOnline={isOnline}
            onTranscript={t => updateForm({ fullName: t.trim() })}
            fieldLabel={t('Full Name')}
          />
        </div>
      </div>

      {/* DOB / Age toggle */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className={labelClass}>{t('Date of Birth')}</label>
          <input
            type="date"
            title={t('Date of Birth')}
            value={formData.dob ?? ''}
            onChange={e => updateForm({ dob: e.target.value })}
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>{t('Age (if DOB unknown)')}</label>
          <div className="flex gap-2">
            <input
              type="number"
              value={formData.ageYears ?? ''}
              onChange={e => updateForm({ ageYears: Number(e.target.value) || undefined })}
              placeholder={t('Yrs')}
              min={0}
              max={120}
              className={inputClass}
            />
            <input
              type="number"
              value={formData.ageMonths ?? ''}
              onChange={e => updateForm({ ageMonths: Number(e.target.value) || undefined })}
              placeholder={t('Mo')}
              min={0}
              max={11}
              className={inputClass}
            />
          </div>
        </div>
      </div>

      {/* Gender */}
      <div>
        <label className={labelClass}>{t('Gender')} *</label>
        <div className="grid grid-cols-2 gap-2">
          {GENDER_OPTIONS.map(o => (
            <button
              key={o.value}
              type="button"
              onClick={() => updateForm({ gender: o.value as Patient['gender'] })}
              className={`py-3 px-4 rounded-xl border text-sm font-medium transition-all ${
                formData.gender === o.value
                  ? 'bg-emerald-600/30 border-emerald-500 text-emerald-300'
                  : 'bg-white/5 border-white/10 text-white/60 hover:border-white/20'
              }`}
            >
              {o.value === 'male'
                ? t('Male')
                : o.value === 'female'
                  ? t('Female')
                  : o.value === 'other'
                    ? t('Other')
                    : t('Prefer not to say')}
            </button>
          ))}
        </div>
      </div>

      {/* Marital Status */}
      <div>
        <label className={labelClass}>{t('Marital Status')}</label>
        <select
          title={t('Marital Status')}
          value={formData.maritalStatus ?? ''}
          onChange={e => updateForm({ maritalStatus: e.target.value })}
          className={inputClass}
        >
          <option value="">{t('Select...')}</option>
          {MARITAL_OPTIONS.map(o => <option key={o} value={o}>{t(o)}</option>)}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-4">
        {/* Aadhar last 4 */}
        <div>
          <label className={labelClass}>{t('Aadhar Last 4 Digits')}</label>
          <input
            type="number"
            value={formData.aadharLast4 ?? ''}
            onChange={e => updateForm({ aadharLast4: e.target.value.slice(0, 4) })}
            placeholder="XXXX"
            maxLength={4}
            className={inputClass}
          />
        </div>
        {/* Phone */}
        <div>
          <label className={labelClass}>{t('Mobile Number')}</label>
          <input
            type="tel"
            value={formData.phone ?? ''}
            onChange={e => updateForm({ phone: e.target.value })}
            placeholder="+91 XXXXX XXXXX"
            className={inputClass}
          />
        </div>
      </div>

      {/* ASHA Worker Notes */}
      <div>
        <label className={labelClass}>{t('ASHA Worker Notes')}</label>
        <div className="flex gap-2">
          <textarea
            value={formData.ashaWorkerNotes ?? ''}
            onChange={e => updateForm({ ashaWorkerNotes: e.target.value })}
            placeholder={t('Initial observations...')}
            rows={3}
            className={`${inputClass} resize-none flex-1`}
          />
          <VoiceInput
            isOnline={isOnline}
            onTranscript={t => updateForm({ ashaWorkerNotes: (formData.ashaWorkerNotes ?? '') + ' ' + t })}
            fieldLabel={t('Notes')}
          />
        </div>
      </div>
    </div>
  );
}
