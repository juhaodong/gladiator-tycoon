// 斗士档案的持久化结构。详见 docs/01-fighter-system.md。

import type { RareType } from '../data/rares'
import type { PropertyVector } from '../data/properties'
import type { ProficiencyIndex, ProficiencyVector } from '../data/proficiencies'

export type FighterStatus = 'healthy' | 'injured' | 'crippled' | 'dead' | 'retired'

export type StrategistType = 'rule-based' | 'llm'

export type Gender = '他' | '她'

export interface StoryRef {
  name: string
  describe: string
}

export interface Fighter {
  id: string
  name: string
  familyName: string
  gender: Gender
  rare: RareType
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

  strategist: StrategistType
  recruitedAt: number // 招募时的 dayIndex
}
