// 庄园经营区域的数据翻译（data/ 里的名称、说明等）。
// 其他区域需要显示这些数据时，调用下面的 ludusText() —— 签名固定，实现归庄园经营区域。
//
// 另外几个渲染器，给「domain 产出中文 + 结构化参数」的地方用：
//   ludusIssue / ludusIssues —— 不能招 / 买 / 派 / 升 的原因（checkBuy、canTakeAnother、…的 issues）
//   ludusErrorText           —— services 抛出的 LudusError
//   ludusEventText           —— 每日随机事件正文（DailyEventOutcome.params）
// 中文一律原样返回 domain 里的文本；其他语言缺译文时也回落到中文。

import { ESTATE_TIERS } from '../../data/estate'
import { DAILY_EVENTS } from '../../data/events'
import { EXPEDITIONS } from '../../data/expeditions'
import { FACILITIES, type FacilityKey } from '../../data/facilities'
import { ASK_TIERS, BARRACKS_TIERS } from '../../data/roster'
import type { LudusIssue } from '../../domain/progression/roster'
import { interpolate, type Params } from '../interpolate'
import type { Locale } from '../locales'
import { ISSUE_SEP, ISSUE_TEXT, LUDUS_DATA, type Fields } from './ludus-data'

export type LudusKind = 'facility' | 'estate' | 'expedition' | 'event' | 'market' | 'roster'

/** 中文原文表，结构与 LUDUS_DATA 相同 —— 用来按中文文本反查 id */
const ZH: Record<LudusKind, Record<string, Fields>> = {
  facility: Object.fromEntries(
    Object.values(FACILITIES).map((d) => [
      d.key,
      {
        name: d.name,
        latin: d.en,
        blurb: d.blurb,
        effect1: d.tiers[0].effect,
        effect2: d.tiers[1].effect,
        effect3: d.tiers[2].effect,
      },
    ]),
  ),
  estate: Object.fromEntries(ESTATE_TIERS.map((t) => [t.name, { name: t.name, blurb: t.blurb }])),
  expedition: Object.fromEntries(
    Object.values(EXPEDITIONS).map((d) => [
      d.kind,
      { name: d.label, blurb: d.blurb, deathLine: d.deathLine },
    ]),
  ),
  event: Object.fromEntries(DAILY_EVENTS.map((e) => [e.kind, { name: e.title, text: e.text }])),
  market: {},
  roster: {
    ...Object.fromEntries(ASK_TIERS.map((t) => [t.key, { name: t.label, hint: t.hint }])),
    ...Object.fromEntries(BARRACKS_TIERS.map((t) => [t.label, { name: t.label }])),
  },
}

/** label（远征 / 要价档）与 title（事件）都是 name 的别名 */
function normField(field: string): string {
  return field === 'label' || field === 'title' ? 'name' : field
}

/**
 * id 可以是表里的键，也可以是中文原文（名称或该字段的中文）——
 * 例如只拿到中文档名的日报、只拿到讣告句子的阵亡信都能反查。田产还接受档位序号。
 */
function resolveId(kind: LudusKind, id: string, field: string): string | undefined {
  const table = ZH[kind]
  if (id in table) return id
  if (kind === 'estate' && /^\d+$/.test(id)) return ESTATE_TIERS[Number(id)]?.name
  for (const [key, fields] of Object.entries(table)) {
    if (fields.name === id || fields[field] === id) return key
  }
  return undefined
}

/**
 * 翻译一条庄园经营数据。id 是 data/ 里的键（英文 key 或中文名，视表而定），
 * field 是要翻译的字段（默认 'name'）。没有译文时返回 fallback（即中文原文）。
 *
 * 支持的 kind / id / field：
 *   facility   FacilityKey（或中文名）      name · blurb · latin · effect1 / effect2 / effect3
 *   estate     中文档名（或档位序号 '0'…）   name · blurb
 *   expedition ExpeditionKind（或中文名）   name(=label) · blurb · deathLine
 *   event      DailyEventKind（或中文标题） name(=title) · text（模板，正文请用 ludusEventText）
 *   roster     AskKey（cheap/market/greedy）name(=label) · hint；宿舍档名（中文）name(=label)
 *   market     目前无条目，恒返回 fallback
 */
export function ludusText(
  locale: Locale,
  kind: LudusKind,
  id: string,
  fallback: string,
  field = 'name',
): string {
  if (locale === 'zh') return fallback
  const f = normField(field)
  const key = resolveId(kind, id, f)
  if (key === undefined) return fallback
  return LUDUS_DATA[locale][kind][key]?.[f] ?? fallback
}

/** 设施的中文名；key 不认识就原样返回 */
function facilityName(locale: Locale, key: string): string {
  const def = FACILITIES[key as FacilityKey]
  return def ? ludusText(locale, 'facility', key, def.name) : key
}

/** 渲染一条原因。mapName 把斗士名（参数 name）转成当前语言的写法，通常传 i18n.givenName */
export function ludusIssue(
  locale: Locale,
  issue: LudusIssue,
  mapName?: (name: string) => string,
): string {
  const params: Params = { ...issue.params }
  if (mapName && typeof params.name === 'string') params.name = mapName(params.name)
  if (typeof params.facility === 'string') params.facility = facilityName(locale, params.facility)
  const tpl = ISSUE_TEXT[issue.code]
  return interpolate(tpl ? tpl[locale] : issue.code, params)
}

/** 多条原因用当前语言的分隔符连起来（中文「；」） */
export function ludusIssues(
  locale: Locale,
  issues: readonly LudusIssue[],
  mapName?: (name: string) => string,
): string {
  return issues.map((i) => ludusIssue(locale, i, mapName)).join(ISSUE_SEP[locale])
}

/** services 抛出的 LudusError 的形状（结构化判断，i18n 不反向依赖 services） */
interface IssueError {
  message: string
  issues: readonly LudusIssue[]
  head?: LudusIssue
}

function isIssueError(e: unknown): e is IssueError {
  return typeof e === 'object' && e !== null && Array.isArray((e as { issues?: unknown }).issues)
}

/**
 * 把 services 抛出的错误渲染成当前语言。LudusError 按 issues 重拼；
 * 其他错误原样返回 message。中文与原来 throw 的 message 逐字一致。
 */
export function ludusErrorText(
  locale: Locale,
  err: unknown,
  mapName?: (name: string) => string,
): string {
  if (!isIssueError(err)) return err instanceof Error ? err.message : String(err)
  if (locale === 'zh') return err.message
  const body = ludusIssues(locale, err.issues, mapName)
  return err.head ? ludusIssue(locale, err.head, mapName) + body : body
}

/** 可重新渲染的事件：DailyEventOutcome 满足这个形状。params 缺失（老数据）时回落到中文 text */
export interface LudusEventLike {
  kind: string
  text: string
  params?: Record<string, string | number>
}

const EVENT_NAME_PARAMS = ['a', 'b', 'name'] as const

/** 每日随机事件的正文。mapName 同 ludusIssue。 */
export function ludusEventText(
  locale: Locale,
  ev: LudusEventLike,
  mapName?: (name: string) => string,
): string {
  if (locale === 'zh' || !ev.params) return ev.text
  const tpl = LUDUS_DATA[locale].event[ev.kind]?.text
  if (!tpl) return ev.text
  const params: Params = { ...ev.params }
  if (mapName) {
    for (const k of EVENT_NAME_PARAMS) {
      const v = params[k]
      if (typeof v === 'string') params[k] = mapName(v)
    }
  }
  return interpolate(tpl, params)
}
