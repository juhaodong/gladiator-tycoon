// 战后结算：把一场战斗的胜负 / 阵亡 / 投降换算成 gold 与 prestige 的增减。
// 纯函数，不碰存档也不碰 Firestore —— 调用方拿 delta 自己去 apply。
//
// 奖金按**赛事档次**给（data/tournaments.ts），不按出战人数给：
// 五人团体战值钱是因为它是跨城邀请赛，不是因为派了五个人。

import { PRESTIGE_PENALTY } from '../../data/progression'
import { TOURNAMENTS, type MatchTier } from '../../data/tournaments'
import type { Rng } from '../rng'
import type { Manager } from '../../models/Manager'
import type { Side } from '../../models/Battle'

import { socialStatusFor } from './status'

export interface SettleBattleInput {
  tier: MatchTier
  winner: Side | 'draw'
  /** 玩家本场派出的斗士数。奖金由档次决定，这里只用来核对。 */
  blueCount: number
  /** 己方阵亡人数 */
  blueDeaths: number
  /** 己方投降人数 */
  blueSurrenders: number
  /** 用战斗 seed 派生，保证同一场战斗奖金可复现 */
  rng: Rng
}

export interface BattleSettlement {
  gold: number
  prestige: number
  /** 逐条明细，UI 直接渲染成一张战利品清单 */
  lines: readonly { label: string; gold?: number; prestige?: number }[]
}

/** 算一场战斗的奖励 delta。不做 clamp —— clamp 在 applySettlement 里连同存档一起做。 */
export function settleBattle(input: SettleBattleInput): BattleSettlement {
  const table = TOURNAMENTS[input.tier]
  const lines: { label: string; gold?: number; prestige?: number }[] = []

  let gold: number
  let prestige: number

  if (input.winner === 'blue') {
    gold = input.rng.int(table.goldWinMin, table.goldWinMax)
    prestige = table.prestigeWin
    lines.push({ label: `${table.label}胜出`, gold, prestige })
  } else if (input.winner === 'red') {
    gold = 0
    prestige = table.prestigeLose
    lines.push({ label: `${table.label}落败`, gold, prestige })
  } else {
    gold = 0
    prestige = table.prestigeDraw
    lines.push({ label: `${table.label}和局`, gold, prestige })
  }

  if (input.blueSurrenders > 0) {
    const p = PRESTIGE_PENALTY.surrender * input.blueSurrenders
    prestige += p
    lines.push({ label: `己方投降 ×${input.blueSurrenders}`, prestige: p })
  }

  if (input.blueDeaths > 0) {
    const p = PRESTIGE_PENALTY.death * input.blueDeaths
    prestige += p
    lines.push({ label: `己方阵亡 ×${input.blueDeaths}`, prestige: p })
  }

  return { gold, prestige, lines }
}

export interface AppliedSettlement {
  manager: Manager
  /** 本次结算是否让社会地位升级；升了带上新等级 */
  statusUp?: number
}

/** 把结算 delta 落到经理面板上：加钱、加声望（不为负）、重算社会地位。 */
export function applySettlement(manager: Manager, s: BattleSettlement): AppliedSettlement {
  const prestige = Math.max(0, manager.prestige + s.prestige)
  const socialStatus = socialStatusFor(prestige)
  return {
    manager: {
      ...manager,
      gold: manager.gold + s.gold,
      prestige,
      socialStatus,
    },
    statusUp: socialStatus > manager.socialStatus ? socialStatus : undefined,
  }
}
