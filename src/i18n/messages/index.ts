// 各区域文案汇总。新区域：在这里加一行 import 并放进 AREAS。
// 各区域的顶层命名空间不能重名（后者会覆盖前者）。

import type { Locale } from '../locales'
import { arena } from './arena'
import { battle } from './battle'
import { core } from './core'
import type { Widen } from './define'
import { fighters } from './fighters'
import { ludus } from './ludus'
import { scene } from './scene'
import { story } from './story'
import { codex } from './codex'

const AREAS = [core, arena, fighters, battle, ludus, scene, story, codex] as const

type ZhOf<A> = A extends { zh: infer T } ? T : never
type UnionToIntersection<U> = (U extends unknown ? (x: U) => void : never) extends (
  x: infer I,
) => void
  ? I
  : never

/** 所有语言的文案结构 —— 以各区域 zh 为准 */
export type Messages = Widen<UnionToIntersection<ZhOf<(typeof AREAS)[number]>>>

type Join<K extends string, P extends string> = `${K}.${P}`
type Paths<T> = {
  [K in keyof T & string]: T[K] extends string ? K : Join<K, Paths<T[K]>>
}[keyof T & string]

/** 形如 'home.stat.gold' 的文案 key */
export type MessageKey = Paths<Messages>

function merge(locale: Locale): Messages {
  return Object.assign({}, ...AREAS.map((a) => a[locale])) as Messages
}

export const MESSAGES: Record<Locale, Messages> = {
  zh: merge('zh'),
  en: merge('en'),
  de: merge('de'),
}
