// 战斗运行时与回放的持久化结构。详见 docs/02-combat-system.md / docs/08-llm-agent-system.md §7-8。

import type { TicketPriceId } from '../data/audience'
import type { TacticId } from '../data/tactics'
import type { TerrainKind } from '../data/terrain'
import type { MatchTier } from '../data/tournaments'
import type { Fighter } from './Fighter'

export type Side = 'blue' | 'red'
export type Pos = readonly [number, number]

/** 一格地形特征（立柱 / 高台 / 沙坑）。见 data/terrain.ts */
export interface TerrainCell {
  pos: Pos
  kind: TerrainKind
}

export type GameAction =
  | { type: 'move'; to: Pos }
  | { type: 'attack'; targetId: string }
  | { type: 'switch_weapon' }
  | { type: 'rest' }
  | { type: 'getup' }
  | { type: 'reblance' }
  | { type: 'surrender' }

export interface TurnDecision {
  action: GameAction
  reasoning?: string
}

/** skill-trigger 的结构化参数，供非中文界面重新拼日志（a/d/s 为 fighter id） */
export interface SkillTextParams {
  a?: string // 攻方
  d?: string // 守方
  s?: string // 技能持有者
  n?: number // 数值（伤害 / 加成）
  w?: string // 武器名（data/weapons 的中文名）
  /** 同一技能的文案变体（缴械空手 / 震慑压制 / 脱手原因等）；缺省 = 主文案 */
  v?: string
}

export type BattleEvent =
  | {
      type: 'battle-begin'
      width: number
      height: number
      bluePositions: { id: string; pos: Pos }[]
      redPositions: { id: string; pos: Pos }[]
      /** 这一场的地形（老回放里没有 = 光秃秃的沙地） */
      terrain?: TerrainCell[]
      /** 战前军令（只记不是「照常」的人）；老回放里没有 */
      tactics?: Record<string, TacticId>
    }
  | { type: 'round-begin'; round: number }
  | { type: 'turn-begin'; turn: number; round: number; fighterId: string; side: Side }
  | { type: 'action-announce'; fighterId: string; action: GameAction; reasoning?: string }
  | {
      type: 'move'
      fighterId: string
      from: Pos
      to: Pos
      cost: number
      /** 实际走的路线（不含起点、含终点）；老回放里没有 */
      path?: Pos[]
    }
  | { type: 'attack-attempt'; attackerId: string; targetId: string; weapon: string }
  | {
      type: 'attack-out-of-range'
      attackerId: string
      targetId: string
      distance: number
      weaponRear: number
      weaponFar: number
    }
  | {
      type: 'attack-roll'
      attackerId: string
      targetId: string
      hitProb: number
      dodgeProb: number
      hit: boolean
    }
  | { type: 'attack-miss'; attackerId: string; targetId: string }
  | { type: 'attack-blocked-los'; attackerId: string; targetId: string }
  | { type: 'block'; attackerId: string; targetId: string; shieldHp: number; damage: number }
  /** 拿兵器架开（没盾的近战对近战）。weapon = 架的那件兵器的名字 */
  | { type: 'parry'; attackerId: string; targetId: string; weapon: string }
  | { type: 'dodge'; attackerId: string; targetId: string; dodgeChance: number; roll: number }
  | {
      type: 'damage-roll'
      attackerId: string
      targetId: string
      baseAttack: number
      randomPart: number
      weaponPart: number
      buffMult: number
      total: number
    }
  | { type: 'damage'; attackerId: string; targetId: string; amount: number; remainingHp: number }
  | {
      type: 'skill-trigger'
      fighterId: string
      skillName: string
      /** 中文日志文本（规范版本，也喂给 LLM） */
      text: string
      params?: SkillTextParams
      /**
       * 这次触发挂上去的属性增减（如果有）。
       * UI 靠它还原「他身上现在有什么」—— 事件流是回放的唯一真相来源，
       * 不带上的话界面永远算不出实时属性。
       */
      modifier?: {
        target: string
        source: string
        props?: number
        move?: number
        damageMult?: number
        roundsLeft?: number
      }
    }
  | {
      type: 'state-change'
      fighterId: string
      change: 'stun' | 'unstun' | 'skip' | 'unskip'
    }
  | { type: 'rest'; fighterId: string; gained: number }
  | { type: 'stamina-update'; fighterId: string; current: number; max: number }
  | {
      type: 'weapon-switch'
      fighterId: string
      toWeapon: string
      ammo?: number
      shieldHp?: number
      /** 不是主动换的，是被迫丢了手里的家伙（擒抱、缴械） */
      dropped?: boolean
    }
  | { type: 'weapon-state'; fighterId: string; ammo?: number; shieldHp?: number }
  | { type: 'death'; fighterId: string }
  | { type: 'surrender'; fighterId: string }
  | {
      type: 'battle-end'
      winner: Side | 'draw'
      mvpId?: string
      deaths: string[]
      injured: string[]
    }

export interface BattleResult {
  winner: Side | 'draw'
  deaths: string[]
  injured: string[]
  mvpId?: string
  totalTurns: number
}

/**
 * 一名阵亡斗士的完整档案 + 死因。战后从存档里移除之前先抄一份出来，
 * 讣告要靠它 —— 人已经不在 save.fighters 里了。详见 docs/06 §4.3。
 */
export interface FallenFighter {
  fighter: Fighter
  /** 死在第几日 */
  dayIndex: number
  killerName?: string
  weapon?: string
  skillName?: string
  /** 致命一击那一句战斗纪事 */
  fatalLine?: string
  /**
   * 同一句致命一击的其他语言版本（en / de）。讣告通常在主页弹出，那时已经没有事件流可重讲，
   * 所以结算时按各语言各叙述一遍存下。老存档没有这个字段，讣告退回通用句。
   */
  fatalLines?: Partial<Record<'en' | 'de', string>>
  /** 玩家是否已经为 ta 办过身后事 */
  buried?: boolean
}

export interface BattleReplay {
  id: string
  ownerId: string
  seed: number
  blueRoster: readonly Fighter[]
  redRoster: readonly Fighter[]
  events: readonly BattleEvent[]
  result: BattleResult
  createdAt: number
}

/**
 * 分享出去的一场战斗：别人不登录也能打开看 3D 回放和纪事。
 * 存的是**事件流本身**而不是种子 —— 引擎和 AI 会改，LLM 的决定也没法重算，
 * 只有事件流能保证多久以后打开都是同一场。见 docs/99 §7.28。
 * 不带经理名字、钱和存档里的别的东西：链接是公开的。
 */
export interface SharedBattle {
  /** 分享格式版本 */
  v: 1
  ownerId: string
  createdAt: number
  /** 赛事等级（tournaments.ts 的 tier），标题用；自办也照这个 */
  tier?: MatchTier
  hosted: boolean
  ticket: TicketPriceId
  attendance: number
  seed: number
  startMood: number
  blueRoster: readonly Fighter[]
  redRoster: readonly Fighter[]
  events: readonly BattleEvent[]
  result: BattleResult
}
