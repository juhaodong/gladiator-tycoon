// 战斗运行时与回放的持久化结构。详见 docs/02-combat-system.md / docs/08-llm-agent-system.md §7-8。

import type { Fighter } from './Fighter'

export type Side = 'blue' | 'red'
export type Pos = readonly [number, number]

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
}

export type BattleEvent =
  | {
      type: 'battle-begin'
      width: number
      height: number
      bluePositions: { id: string; pos: Pos }[]
      redPositions: { id: string; pos: Pos }[]
    }
  | { type: 'round-begin'; round: number }
  | { type: 'turn-begin'; turn: number; round: number; fighterId: string; side: Side }
  | { type: 'action-announce'; fighterId: string; action: GameAction; reasoning?: string }
  | { type: 'move'; fighterId: string; from: Pos; to: Pos; cost: number }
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
