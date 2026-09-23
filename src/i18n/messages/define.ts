import type { Locale } from '../locales'

/** 把字面量字符串类型放宽成 string —— en / de 只需结构一致，不需要逐字相同 */
export type Widen<T> = { [K in keyof T]: T[K] extends string ? string : Widen<T[K]> }

export type AreaMessages<T> = { zh: T } & Record<Exclude<Locale, 'zh'>, Widen<T>>

/**
 * 声明一个区域的三语文案。zh 决定结构，en / de 缺 key 或多 key 都会报类型错误。
 */
export function defineMessages<T>(m: {
  zh: T
  en: NoInfer<Widen<T>>
  de: NoInfer<Widen<T>>
}): AreaMessages<T> {
  return m
}
