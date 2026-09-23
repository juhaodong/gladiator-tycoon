// 游戏数据（data/*.ts）的显示层翻译。
// data/ 里的中文名同时是 ID（存档、技能注册表、回放都用它），所以这里一律以中文名为 key，
// 只翻译显示文本；缺失的条目回落到中文原文。

import type { RareType } from '../../data/rares'
import type { Genus } from './fighter-names'

type Six = readonly [string, string, string, string, string, string]
type Seven = readonly [string, string, string, string, string, string, string]

export interface Glossary {
  /** 文化：name = 人群/形容词；from = "来自 X" 里的地名；flavor = 人设关键词 */
  cultures: Record<string, { name: string; from: string; flavor: string }>
  weapons: Record<string, string>
  rares: Record<RareType, string>
  properties: Six
  propertiesShort: Six
  proficiencies: Seven
  talents: Record<string, string>
  /** 叙事片段。desc 里可以用人称占位符，见 pronouns */
  professions: Record<string, { name: string; nameF?: string; desc: string }>
  childHoods: Record<string, string>
  adultHoods: Record<string, string>
  reasons: Record<string, string>
  chases: Record<string, string>
  /** 人称占位符：key 是占位符名，值是 [男, 女] */
  pronouns: Record<string, readonly [string, string]>
  /** 名（音译）→ 原文拼写。见 glossary/fighter-names.ts */
  names: Record<string, string>
  /** 姓（意译）→ 本语言里的对应词 */
  familyNames: Record<string, string>
  /** 绰号名号（data/nicknames.ts EPITHET_NOUNS）。genus 给德语形容词变格用 */
  epithetNouns: Record<string, { word: string; genus?: Genus }>
  /** 绰号定语模板：{noun} = 名号；{e} = 按名号词性变化的形容词词尾（见 epithetEndings） */
  epithetModifiers: Record<string, string>
  epithetEndings?: Record<Genus, string>
}
