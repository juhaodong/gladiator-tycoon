// 支持的界面语言。中文是规范语言：data/ 里的中文名同时充当 ID，
// 其他语言只是显示层的翻译（见 glossary/）。

export type Locale = 'zh' | 'en' | 'de'

export const LOCALES: readonly Locale[] = ['zh', 'en', 'de']

/** 语言切换器里显示的名字（永远用该语言自己的写法） */
export const LOCALE_LABELS: Record<Locale, string> = {
  zh: '中文',
  en: 'English',
  de: 'Deutsch',
}

/** <html lang> / Intl 用的 BCP-47 标签 */
export const LOCALE_TAGS: Record<Locale, string> = {
  zh: 'zh-CN',
  en: 'en',
  de: 'de',
}

/** 让 LLM 用哪种语言写 reasoning；中文是提示词原生语言，不需要额外指示 */
export const LLM_REPLY_LANGUAGE: Record<Locale, string | undefined> = {
  zh: undefined,
  en: 'English',
  de: 'German (Deutsch)',
}

export function isLocale(x: unknown): x is Locale {
  return typeof x === 'string' && (LOCALES as readonly string[]).includes(x)
}

/** 按浏览器语言猜默认语言；猜不到回落中文 */
export function detectLocale(languages: readonly string[]): Locale {
  for (const lang of languages) {
    const base = lang.toLowerCase().split('-')[0]
    if (isLocale(base)) return base
  }
  return 'zh'
}
