export type Params = Record<string, string | number>

/**
 * 占位符替换；未提供的占位符原样保留。
 *   {name}            → params.name
 *   {n|fighter|fighters} → params.n 为 1 时取单数，否则取复数（只出词，不出数字）。
 *                       中文不需要，en / de 用它避免「1 fighters」「1 Tage」。
 */
export function interpolate(template: string, params?: Params): string {
  if (!params) return template
  return template.replace(/\{(\w+)(?:\|([^|{}]*)\|([^|{}]*))?\}/g, (m, k: string, one, other) => {
    if (!(k in params)) return m
    if (one === undefined) return String(params[k])
    return Number(params[k]) === 1 ? one : other
  })
}
