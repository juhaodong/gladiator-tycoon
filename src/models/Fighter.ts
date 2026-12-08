// 斗士档案的持久化结构。详见 docs/01-fighter-system.md。

import type { RareType } from '../data/rares'
import type { TacticId } from '../data/tactics'
import type { PropertyVector } from '../data/properties'
import type { ProficiencyIndex, ProficiencyVector } from '../data/proficiencies'

export type FighterStatus = 'healthy' | 'injured' | 'crippled' | 'dead' | 'retired'

export type StrategistType = 'rule-based' | 'llm'

export type Gender = '他' | '她'

export interface StoryRef {
  name: string
  describe: string
}

export interface FighterRecord {
  fights: number
  wins: number
  /** 为经理挣到的赛事奖金累计 */
  goldEarned: number
}

export const EMPTY_RECORD: FighterRecord = { fights: 0, wins: 0, goldEarned: 0 }

export interface Fighter {
  id: string
  name: string
  familyName: string
  gender: Gender
  rare: RareType
  /**
   * 绰号（如「沉默的磐石」）。出生时按最突出的属性算一次就固定下来 ——
   * 属性会变，名字不该跟着漂。老存档没有这个字段，读的时候现算，
   * 见 domain/fighter/nickname.ts。
   */
  nickname?: string
  cultureName: string

  // properties / proficiencies 都是"包含文化加成"的最终值
  properties: PropertyVector
  proficiencies: ProficiencyVector

  talents: readonly string[]
  skills: readonly string[] // 含文化赠送技能

  profession: StoryRef
  childHood: StoryRef
  adultHood: StoryRef
  reason: StoryRef
  chase: StoryRef

  preferredWeapon: ProficiencyIndex // 熟练度最高的那一类武器
  value: number
  status: FighterStatus
  injuryDaysLeft?: number

  /**
   * 战绩。讣告要用（docs/06 §4.3 要求「完整生平摘要 + 收入贡献」），
   * 老存档没有这个字段 —— 读的时候一律走 `fighterRecord(f)` 兜默认值。
   */
  record?: FighterRecord

  /**
   * 最近一次进训练机构的日序号。等于今天 = 这一天花在练功上了，不能出战。
   * 见 domain/progression/training.ts。老存档没有这个字段。
   */
  trainedDay?: number
  /** 累计训练次数（引导与剧情用） */
  trainedCount?: number
  /** 上一场下的军令 —— 点将时默认沿用（docs/02 §9.1）。老存档没有 = 照常 */
  lastTactic?: TacticId

  strategist: StrategistType
  recruitedAt: number // 招募时的 dayIndex
}

/** 读战绩的唯一入口 —— 兼容没有 record 字段的老存档。 */
export function fighterRecord(f: Fighter): FighterRecord {
  return f.record ?? EMPTY_RECORD
}
