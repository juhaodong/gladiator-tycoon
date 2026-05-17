// 战斗运行时类型 — 与 models/Battle.ts 的持久化类型相区分。

import type { ProficiencyIndex } from '../../data/proficiencies'
import type { WeaponType } from '../../data/weapons'
import type { Pos, Side, GameAction, BattleEvent, TurnDecision } from '../../models/Battle'

export type { Pos, Side, GameAction, BattleEvent, TurnDecision }

export interface WeaponState {
  proficiency: ProficiencyIndex
  name: string
  type: WeaponType
  rear: number
  far: number
  toughness: number
  damage: number
  ammo?: number // 剩余弹药
  hp?: number // 盾耐久（剩余）
}

export interface Buff {
  name: string
  effect: number // 伤害倍率项；最终乘 (1 + effect)
  duration: number
  count: number
}

export interface FighterBattleState {
  id: string
  side: Side
  pos: Pos

  // 静态档案
  name: string
  familyName: string
  cultureName: string
  skills: readonly string[]

  // 6 项属性（战斗中可被技能修改）
  properties: number[] // 长度 6；用普通 number[] 因为会原地修改

  // 衍生值
  hp: number
  maxHp: number
  st: number
  maxSt: number
  baseAttack: number
  movePointsMax: number
  movePointsRemaining: number

  // 装备
  weapon: WeaponState
  secondWeapon?: WeaponState

  // 状态机
  buffs: Buff[]
  combo: number
  stun: boolean
  skip: boolean
  alive: boolean
  surrendered: boolean

  // per-fight 技能标志（如跳跃攻击只能用一次）
  usedSkillFlags: Record<string, boolean>
}

export interface BattleConfig {
  width: number
  height: number
  roundLimit: number
  seed: number
  walls?: readonly Pos[] // MVP 可空
}

export interface BattleContext {
  config: BattleConfig
  fighters: FighterBattleState[]
  events: BattleEvent[]
  round: number
  turnCount: number
  wallSet: ReadonlySet<string>
}

export interface Strategist {
  decide(input: TurnDecisionInput): Promise<TurnDecision>
}

export interface TurnDecisionInput {
  self: FighterBattleState
  allies: readonly FighterBattleState[]
  enemies: readonly FighterBattleState[]
  context: BattleContext
  availableActions: readonly GameAction[]
}

// 把静态 Fighter 档案在战斗开局展开为 FighterBattleState 时需要的额外信息
export interface DerivedStats {
  maxHp: number
  maxSt: number
  baseAttack: number
  movePoints: number
}
