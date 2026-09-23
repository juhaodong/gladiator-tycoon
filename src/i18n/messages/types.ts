import type { zh } from './zh'

type Widen<T> = { [K in keyof T]: T[K] extends string ? string : Widen<T[K]> }

/** 所有语言的文案结构 —— 以 zh.ts 为准 */
export type Messages = Widen<typeof zh>

type Join<K extends string, P extends string> = `${K}.${P}`

type Paths<T> = {
  [K in keyof T & string]: T[K] extends string ? K : Join<K, Paths<T[K]>>
}[keyof T & string]

/** 形如 'home.stat.gold' 的文案 key */
export type MessageKey = Paths<Messages>
