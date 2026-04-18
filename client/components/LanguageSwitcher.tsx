import { useI18n } from '@/i18n';

export function LanguageSwitcher() {
  const { language, setLanguage, languages, t } = useI18n();

  return (
    <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#40574B]">
      <span className="hidden lg:inline">{t('Language')}</span>
      <select
        value={language}
        onChange={(event) => setLanguage(event.target.value as 'en' | 'hi' | 'mr')}
        aria-label={t('Language')}
        className="h-9 rounded-lg border border-[#E5E7EB] bg-white px-2.5 text-xs font-semibold text-[#244236] outline-none focus:ring-2 focus:ring-[#D6E9DD]"
      >
        {languages.map((entry) => (
          <option key={entry.code} value={entry.code}>
            {entry.nativeLabel}
          </option>
        ))}
      </select>
    </label>
  );
}
