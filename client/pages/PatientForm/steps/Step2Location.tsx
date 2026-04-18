import { VoiceInput } from '@/components/ui/VoiceInput';
import type { Patient } from '@/types';
import { useI18n } from '@/i18n';

interface StepProps {
  formData: Partial<Patient> & { id: string };
  updateForm: (updates: Partial<Patient>) => void;
  isOnline: boolean;
}

const INDIAN_STATES = [
  'Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chhattisgarh','Goa','Gujarat',
  'Haryana','Himachal Pradesh','Jharkhand','Karnataka','Kerala','Madhya Pradesh',
  'Maharashtra','Manipur','Meghalaya','Mizoram','Nagaland','Odisha','Punjab',
  'Rajasthan','Sikkim','Tamil Nadu','Telangana','Tripura','Uttar Pradesh',
  'Uttarakhand','West Bengal','Delhi','Jammu & Kashmir','Ladakh',
];

const inputClass = "w-full bg-emerald-900/40 border border-white/10 text-white placeholder-white/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-emerald-500 transition-colors";
const labelClass = "block text-white/70 text-xs font-semibold mb-1.5 uppercase tracking-wide";

export default function Step2Location({ formData, updateForm, isOnline }: StepProps) {
  const { t } = useI18n();
  const vf = (field: keyof Patient) => (t: string) => updateForm({ [field]: t.trim() } as Partial<Patient>);

  return (
    <div className="space-y-5">
      {/* Village */}
      <div>
        <label className={labelClass}>{t('Village / Wadi')} *</label>
        <div className="flex gap-2">
          <input
            type="text"
            value={formData.village ?? ''}
            onChange={e => updateForm({ village: e.target.value })}
            placeholder={t('Village name')}
            className={`${inputClass} flex-1`}
          />
          <VoiceInput isOnline={isOnline} onTranscript={vf('village')} fieldLabel={t('Village')} />
        </div>
      </div>

      {/* Gram Panchayat */}
      <div>
        <label className={labelClass}>{t('Gram Panchayat')}</label>
        <div className="flex gap-2">
          <input
            type="text"
            value={formData.gramPanchayat ?? ''}
            onChange={e => updateForm({ gramPanchayat: e.target.value })}
            placeholder={t('Gram Panchayat')}
            className={`${inputClass} flex-1`}
          />
          <VoiceInput isOnline={isOnline} onTranscript={vf('gramPanchayat')} fieldLabel={t('Gram Panchayat')} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        {/* Taluka */}
        <div>
          <label className={labelClass}>{t('Taluka / Block')}</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={formData.taluka ?? ''}
              onChange={e => updateForm({ taluka: e.target.value })}
              placeholder={t('Taluka')}
              className={`${inputClass} flex-1`}
            />
            <VoiceInput isOnline={isOnline} onTranscript={vf('taluka')} fieldLabel={t('Taluka')} />
          </div>
        </div>
        {/* District */}
        <div>
          <label className={labelClass}>{t('District')} *</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={formData.district ?? ''}
              onChange={e => updateForm({ district: e.target.value })}
              placeholder={t('District')}
              className={`${inputClass} flex-1`}
            />
            <VoiceInput isOnline={isOnline} onTranscript={vf('district')} fieldLabel={t('District')} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        {/* State */}
        <div>
          <label className={labelClass}>{t('State')}</label>
          <select
            value={formData.state ?? 'Maharashtra'}
            onChange={e => updateForm({ state: e.target.value })}
            title={t('State')}
            className={inputClass}
          >
            {INDIAN_STATES.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        {/* PIN */}
        <div>
          <label className={labelClass}>{t('PIN Code')}</label>
          <input
            type="number"
            value={formData.pinCode ?? ''}
            onChange={e => updateForm({ pinCode: e.target.value.slice(0, 6) })}
            placeholder={t('6-digit PIN')}
            className={inputClass}
          />
        </div>
      </div>
    </div>
  );
}
