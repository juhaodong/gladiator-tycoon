import { create } from 'zustand'

import { detectLocale, isLocale, LOCALE_TAGS, type Locale } from '../i18n'

// 界面语言是"这台设备的偏好"，存 localStorage 即可，不进 Firestore 存档。
const STORAGE_KEY = 'gladiator-tycoon.locale'

function readStored(): Locale | undefined {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    return isLocale(v) ? v : undefined
  } catch {
    return undefined
  }
}

function initialLocale(): Locale {
  const stored = readStored()
  if (stored) return stored
  const langs =
    typeof navigator === 'undefined' ? [] : (navigator.languages ?? [navigator.language])
  return detectLocale(langs)
}

function applyToDocument(locale: Locale) {
  if (typeof document !== 'undefined') document.documentElement.lang = LOCALE_TAGS[locale]
}

interface LocaleState {
  locale: Locale
  setLocale(locale: Locale): void
}

export const useLocaleStore = create<LocaleState>((set) => {
  const locale = initialLocale()
  applyToDocument(locale)
  return {
    locale,
    setLocale(next) {
      try {
        localStorage.setItem(STORAGE_KEY, next)
      } catch {
        // 隐私模式等 —— 本次会话内仍然生效
      }
      applyToDocument(next)
      set({ locale: next })
    },
  }
})
