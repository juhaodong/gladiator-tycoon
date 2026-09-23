export type Params = Record<string, string | number>

/** '{name}' 占位符替换；未提供的占位符原样保留 */
export function interpolate(template: string, params?: Params): string {
  if (!params) return template
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m))
}
