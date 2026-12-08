// 战前军令的结算侧：电脑对手抽哪道令、军令怎么改看台情绪和胜利声望。
// 战斗里的效果在 domain/combat（resolver / ai / engine）。docs/02 §9.1。

import {
  OPPONENT_TACTIC_WEIGHTS,
  TACTIC_ORDER,
  getTactic,
  type TacticId,
} from '../../data/tactics'
import { Rng, hashSeed } from '../rng'

/**
 * 电脑对手的军令。按比赛 seed + 第几个人派生 —— 同一张名帖怎么重画都是同一道令，
 * 换一批对手（换 seed）就重抽。
 */
export function opponentTactics(
  seed: number,
  ids: readonly string[],
): Record<string, TacticId> {
  const out: Record<string, TacticId> = {}
  const weights = TACTIC_ORDER.map((t) => OPPONENT_TACTIC_WEIGHTS[t])
  const total = weights.reduce((a, b) => a + b, 0)
  ids.forEach((id, i) => {
    const rng = new Rng(hashSeed(`tactic:${seed}:${i}`))
    let roll = rng.next() * total
    let pick: TacticId = 'standard'
    for (let k = 0; k < TACTIC_ORDER.length; k++) {
      roll -= weights[k]
      if (roll < 0) {
        pick = TACTIC_ORDER[k]
        break
      }
    }
    out[id] = pick
  })
  return out
}

/** 一群人的平均值（缺令的人按「照常」算） */
function average(
  tactics: Readonly<Record<string, TacticId>> | undefined,
  ids: readonly string[],
  of: (t: TacticId) => number,
  none: number,
): number {
  if (ids.length === 0) return none
  let sum = 0
  for (const id of ids) sum += of(tactics?.[id] ?? 'standard')
  return sum / ids.length
}

/** 己方胜利声望倍率 = 出战者军令倍率的平均 */
export function tacticPrestigeMult(
  tactics: Readonly<Record<string, TacticId>> | undefined,
  blueIds: readonly string[],
): number {
  return average(tactics, blueIds, (t) => getTactic(t).prestigeMult, 1)
}

/** 看台入场情绪加减 = 场上所有人军令的平均（双方都算 —— 观众看的是整场） */
export function tacticCrowdMood(
  tactics: Readonly<Record<string, TacticId>> | undefined,
  ids: readonly string[],
): number {
  return average(tactics, ids, (t) => getTactic(t).crowdMood, 0)
}
