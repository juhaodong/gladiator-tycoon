// 庄园经营区域的数据翻译（data/ 里的名称、说明等）。
// 其他区域需要显示这些数据时，调用下面的 ludusText() —— 签名固定，实现归庄园经营区域。

import type { Locale } from '../locales'

export type LudusKind = 'facility' | 'estate' | 'expedition' | 'event' | 'market' | 'roster'

/**
 * 翻译一条庄园经营数据。id 是 data/ 里的键（英文 key 或中文名，视表而定），
 * field 是要翻译的字段（默认 'name'）。没有译文时返回 fallback（即中文原文）。
 */
export function ludusText(
  locale: Locale,
  kind: LudusKind,
  id: string,
  fallback: string,
  field = 'name',
): string {
  void locale
  void kind
  void id
  void field
  return fallback
}
