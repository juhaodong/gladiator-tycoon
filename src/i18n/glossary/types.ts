// 游戏数据（data/*.ts）的显示层翻译。
// data/ 里的中文名同时是 ID（存档、技能注册表、回放都用它），所以这里一律以中文名为 key，
// 只翻译显示文本；缺失的条目回落到中文原文。

import type { RareType } from '../../data/rares'

type Six = readonly [string, string, string, string, string, string]
type Seven = readonly [string, string, string, string, string, string, string]

export interface Glossary {
  /** 文化：name = 人群/形容词；from = "来自 X" 里的地名；flavor = 人设关键词 */
  cultures: Record<string, { name: string; from: string; flavor: string }>
  /** 技能：desc = 技能说明；text = 战斗日志模板，占位符 {a} 攻方 / {d} 守方 / {s} 持有者 / {n} 数值 / {w} 武器 */
  skills: Record<string, { name: string; desc: string; text: string }>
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
  /** RuleBased / 引擎写死的 reasoning 短句 */
  reasoning: Record<string, string>
  /** 非拉丁字母的名字 → 转写 */
  names: Record<string, string>
}
