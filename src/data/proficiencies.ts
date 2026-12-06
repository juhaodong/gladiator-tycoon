// 7 类武器熟练度，索引与 weapons.ts 的 7 件武器一一对应。
// 详见 docs/01-fighter-system.md §3。

export const PROFICIENCY_NAMES = [
  '徒手格斗',
  '单手武器',
  '双手武器',
  '盾牌掌握',
  '长杆武器',
  '投射武器',
  '弓弩掌握',
] as const

export const PROF = {
  BARE: 0,
  SINGLE: 1,
  DOUBLE: 2,
  SHIELD: 3,
  LONG: 4,
  SPIRE: 5,
  ARROW: 6,
} as const

export type ProficiencyIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6

export type ProficiencyVector = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
]
