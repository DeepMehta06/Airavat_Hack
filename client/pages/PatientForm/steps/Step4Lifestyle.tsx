import { VoiceInput } from '@/components/ui/VoiceInput';
import type { Patient } from '@/types';
import { useI18n } from '@/i18n';

interface StepProps {
  formData: Partial<Patient> & { id: string };
  updateForm: (updates: Partial<Patient>) => void;
  isOnline: boolean;
}

const inputClass = "w-full bg-emerald-900/40 border border-white/10 text-white placeholder-white/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-emerald-500 transition-colors";
const labelClass = "block text-white/70 text-xs font-semibold mb-1.5 uppercase tracking-wide";

const ACTIVITY_OPTIONS = [
  { value: 'sedentary', label: 'Sedentary' },
  { value: 'light', label: 'Light' },
  { value: 'moderate', label: 'Moderate' },
  { value: 'heavy', label: 'Heavy/Labour' },
];

export default function Step4Lifestyle({ formData, updateForm, isOnline }: StepProps) {
  const { t } = useI18n();
  return (
    <div className="space-y-5">
      {/* Occupation */}
      <div>
        <label className={labelClass}>{t('Occupation')}</label>
        <div className="flex gap-2">
          <input type="text" value={formData.occupation ?? ''} onChange={e => updateForm({ occupation: e.target.value })} placeholder={t('e.g. Farmer, Housewife')} className={`${inputClass} flex-1`} />
          <VoiceInput isOnline={isOnline} onTranscript={text => updateForm({ occupation: text.trim() })} fieldLabel={t('Occupation')} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        {/* Education */}
        <div>
          <label className={labelClass}>{t('Education Level')}</label>
          <select title={t('Education Level')} value={formData.educationLevel ?? ''} onChange={e => updateForm({ educationLevel: e.target.value })} className={inputClass}>
            <option value="">{t('Select...')}</option>
            {['No formal education','Primary','Secondary','Higher Secondary','Graduate','Post-graduate'].map(o => <option key={o} value={o}>{t(o)}</option>)}
          </select>
        </div>
        {/* Income */}
        <div>
          <label className={labelClass}>{t('Monthly Income (INR)')}</label>
          <input type="number" value={formData.incomeMonthlyINR ?? ''} onChange={e => updateForm({ incomeMonthlyINR: +e.target.value || undefined })} placeholder="e.g. 8000" className={inputClass} />
        </div>
      </div>

      {/* Diet */}
      <div>
        <label className={labelClass}>{t('Diet Type')}</label>
        <div className="grid grid-cols-2 gap-2">
          {(['vegetarian','non_vegetarian','vegan','eggetarian'] as const).map(d => (
            <button key={d} type="button" onClick={() => updateForm({ dietType: d })}
              className={`py-2.5 rounded-xl border text-sm transition-all ${formData.dietType === d ? 'bg-emerald-600/30 border-emerald-500 text-emerald-300' : 'bg-white/5 border-white/10 text-white/60 hover:border-white/20'}`}>
              {d === 'non_vegetarian' ? t('Non-Veg') : d === 'eggetarian' ? t('Eggetarian') : t(d.charAt(0).toUpperCase() + d.slice(1))}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div>
          <label className={labelClass}>{t('Meals / Day')}</label>
          <select title={t('Meals / Day')} value={formData.mealsPerDay ?? ''} onChange={e => updateForm({ mealsPerDay: +e.target.value })} className={inputClass}>
            <option value="">{t('Select')}</option>
            {[1,2,3,4].map(n => <option key={n} value={n}>{n}{n===4?'+':''}</option>)}
          </select>
        </div>
        <div>
          <label className={labelClass}>{t('Water Source')}</label>
          <select title={t('Water Source')} value={formData.waterSource ?? ''} onChange={e => updateForm({ waterSource: e.target.value })} className={inputClass}>
            <option value="">{t('Select')}</option>
            {['Tap/Municipal','Borewell','Well','River/Pond','Tanker','Bottled'].map(o => <option key={o} value={o}>{t(o)}</option>)}
          </select>
        </div>
        <div>
          <label className={labelClass}>{t('Sanitation')}</label>
          <select title={t('Sanitation')} value={formData.sanitation ?? ''} onChange={e => updateForm({ sanitation: e.target.value })} className={inputClass}>
            <option value="">{t('Select')}</option>
            {['Indoor flush','Shared toilet','Open defecation','None'].map(o => <option key={o} value={o}>{t(o)}</option>)}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div>
          <label className={labelClass}>{t('Cooking Fuel')}</label>
          <select title={t('Cooking Fuel')} value={formData.cookingFuel ?? ''} onChange={e => updateForm({ cookingFuel: e.target.value })} className={inputClass}>
            <option value="">{t('Select')}</option>
            {['LPG','Wood/Biomass','Kerosene','Electric','Dung cake'].map(o => <option key={o} value={o}>{t(o)}</option>)}
          </select>
        </div>
        <div>
          <label className={labelClass}>{t('Tobacco Use')}</label>
          <select title={t('Tobacco Use')} value={formData.tobaccoUse ?? 'never'} onChange={e => updateForm({ tobaccoUse: e.target.value as Patient['tobaccoUse'] })} className={inputClass}>
            {['never','former','current_smoking','current_chewing','current_both'].map(o => (
              <option key={o} value={o}>{o === 'never' ? t('Never') : o === 'former' ? t('Former') : o === 'current_smoking' ? t('Smoking') : o === 'current_chewing' ? t('Chewing') : t('Both')}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass}>{t('Alcohol')}</label>
          <select title={t('Alcohol')} value={formData.alcoholUse ?? 'never'} onChange={e => updateForm({ alcoholUse: e.target.value as Patient['alcoholUse'] })} className={inputClass}>
            {['never','occasional','regular'].map(o => <option key={o} value={o}>{t(o.charAt(0).toUpperCase() + o.slice(1))}</option>)}
          </select>
        </div>
      </div>

      {/* Physical Activity */}
      <div>
        <label className={labelClass}>{t('Physical Activity')}</label>
        <div className="grid grid-cols-4 gap-2">
          {ACTIVITY_OPTIONS.map(o => (
            <button key={o.value} type="button" onClick={() => updateForm({ physicalActivity: o.value as Patient['physicalActivity'] })}
              className={`py-2.5 rounded-xl border text-xs transition-all ${formData.physicalActivity === o.value ? 'bg-emerald-600/30 border-emerald-500 text-emerald-300' : 'bg-white/5 border-white/10 text-white/60'}`}>
              {t(o.label)}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className={labelClass}>{t('Sleep Hours / Night')}</label>
        <input type="number" value={formData.sleepHours ?? ''} onChange={e => updateForm({ sleepHours: +e.target.value || undefined })} placeholder="e.g. 7" min={1} max={12} className={inputClass} />
      </div>
    </div>
  );
}
