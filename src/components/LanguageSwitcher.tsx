import { useI18n } from '../hooks/useI18n'
import { LOCALE_LABELS, LOCALES } from '../i18n'
import { useLocaleStore } from '../store/locale'

export function LanguageSwitcher({ className = '' }: { className?: string }) {
  const { t, locale } = useI18n()
  const setLocale = useLocaleStore((s) => s.setLocale)
  return (
    <div
      role="group"
      aria-label={t('common.language')}
      className={`inline-flex overflow-hidden rounded-sm border border-stone-700 text-xs ${className}`}
    >
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={l === locale}
          onClick={() => setLocale(l)}
          className={`px-2 py-0.5 transition ${
            l === locale
              ? 'bg-bronze-600 text-parchment-50'
              : 'text-stone-400 hover:bg-stone-800 hover:text-bronze-400'
          }`}
        >
          {LOCALE_LABELS[l]}
        </button>
      ))}
    </div>
  )
}
