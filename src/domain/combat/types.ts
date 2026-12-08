// 战斗运行时类型 — 与 models/Battle.ts 的持久化类型相区分。

import type { ProficiencyIndex } from '../../data/proficiencies'
import type { TacticId } from '../../data/tactics'
import type { Grip, WeaponType } from '../../data/weapons'
import type {
  Pos,
  Side,
  GameAction,
  BattleEvent,
  TurnDecision,
  TerrainCell,
} from '../../models/Battle'

export type { Pos, Side, GameAction, BattleEvent, TurnDecision }

export interface WeaponState {
  proficiency: ProficiencyIndex
  name: string
  type: WeaponType
  /** 单手 / 双手 / 副手（盾）。拿双手兵器时盾不挡 —— 见 loadout.ts */
  grip: Grip
  rear: number
  far: number
  toughness: number
  damage: number
  ammo?: number // 剩余弹药
  hp?: number // 盾耐久（剩余）
}

/**
 * 一条有来源、有时限的属性增减。
 *
 * 技能不再直接改 properties —— 那样派生值（攻击力、移动力）会和属性脱节，
 * 而且没有过期、没有来源、UI 也答不出「他为什么这么强」。
 * 现在一律 push 一条 modifier，实际数值由 stats.ts 算出来。
 */
export interface Modifier {
  /** 谁给的。技能名，直接显示给玩家。 */
  source: string
  /** 六维统一增减 */
  props?: number
  /** 移动点上限增减 */
  move?: number
  /** 伤害倍率，多条相乘。1 = 无影响。 */
  damageMult?: number
  /** 闪避加成（0.2 = +20 个百分点的闪避判定） */
  dodge?: number
  /** 还剩几回合；不填 = 整场有效 */
  roundsLeft?: number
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

  /**
   * 六维**底子**。整场不变 —— 技能的增减走 modifiers。
   * 要读实际值请用 stats.ts 的 propAt / propsOf，别直接读这个。
   */
  properties: number[]

  // 衍生值。
  // 注意这里**没有 baseAttack / movePointsMax** —— 它们由 stats.ts 现算，
  // 存下来就一定会和 modifiers 脱节。
  hp: number
  maxHp: number
  st: number
  maxSt: number
  /** 本回合还剩多少移动点。上限见 stats.ts 的 moveMaxOf。 */
  movePointsRemaining: number

  // 装备
  weapon: WeaponState
  secondWeapon?: WeaponState
  /**
   * 左臂上的盾（只有鱼盔斗士有）。和 weapon 同时在手：出手用 weapon 的数值，挨打时盾来挡。
   * 换成双手兵器时盾背到身后、不挡；换回单手兵器又举起来。盾碎了 hp = 0，仍留在这里。
   */
  offhand?: WeaponState

  // 状态机
  /** 生效中的属性增减。读实际数值一律走 stats.ts。 */
  modifiers: Modifier[]
  combo: number
  stun: boolean
  skip: boolean
  alive: boolean
  surrendered: boolean

  /** 战前军令（data/tactics.ts）。不填 = 照常 */
  tactic?: TacticId
  /** 稳守连着原地等了几次（见 TACTIC_HOLD.max）；出手或走动就清零 */
  holdCount?: number

  // per-fight 技能标志（如跳跃攻击只能用一次）
  usedSkillFlags: Record<string, boolean>
}

export interface BattleConfig {
  width: number
  height: number
  roundLimit: number
  seed: number
  walls?: readonly Pos[] // MVP 可空
  /** 地形特征；不传 = 按 seed 生成（见 terrain.ts），传 [] = 不要地形 */
  terrain?: readonly TerrainCell[]
}

/** 高台 / 沙坑各占哪些格子（posKey）。立柱不在这里 —— 它并进 wallSet 了 */
export interface TerrainSets {
  pit: ReadonlySet<string>
  platform: ReadonlySet<string>
}

export interface BattleContext {
  config: BattleConfig
  fighters: FighterBattleState[]
  events: BattleEvent[]
  round: number
  turnCount: number
  wallSet: ReadonlySet<string>
  /** 高台 / 沙坑；不填 = 没有 */
  terrain?: TerrainSets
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
  /**
   * 灵活脚步：这一回合已经做过的那件事。有这个字段 = 在问「还要不要再做另一件」——
   * 做过 move 就只能 attack，做过 attack 就只能 move（脚力只剩一部分）；给别的动作 = 这一回合到此为止。
   */
  followUp?: 'move' | 'attack'
}

// 把静态 Fighter 档案在战斗开局展开为 FighterBattleState 时需要的额外信息
export interface DerivedStats {
  maxHp: number
  maxSt: number
  baseAttack: number
  movePoints: number
}
