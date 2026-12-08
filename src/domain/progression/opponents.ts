// 对手池生成 —— 玩家在报名/自办对话框里就能看见对面是谁、什么水平。
// docs/06-progression.md §3.3：对手按玩家出战阵容的强度匹配，既不能一边倒也不能秒杀。
//
// 这一处填的正是 data/tournaments.ts 里 OPPONENT_STRENGTH_BAND 留下的坑：
// generateFighter 不吃"目标强度"参数，所以改成抽若干候选、取最接近目标的那个。

import { getRare } from '../../data/rares'
import { OPPONENT_SQUAD_WEIGHT } from '../../data/tournaments'
import type { Fighter } from '../../models/Fighter'
import { generateFighter } from '../fighter/generate'
import { Rng } from '../rng'

/** 粗略战力值 —— 只用于配对与 UI 上的"战力对比"，不参与战斗计算。 */
export function fighterPower(f: Fighter): number {
  const props = f.properties.reduce((a, b) => a + b, 0)
  const prof = f.proficiencies[f.preferredWeapon]
  const rare = getRare(f.rare)
  return Math.round(props + prof * 0.8 + f.skills.length * 6 + rare.talent * 4)
}

export function teamPower(fs: readonly Fighter[]): number {
  return fs.reduce((acc, f) => acc + fighterPower(f), 0)
}

/**
 * 对手的目标人均战力。一半看档次（这档比赛本来就这么强），一半看你（不至于一边倒）。
 * 没有参照（targetPower = 0）时返回 0，由调用方随便生成。
 */
export function opponentTarget(input: {
  targetPower: number
  powerMult: number
  basePower?: number
}): number {
  if (input.targetPower <= 0) return 0
  const follow = input.targetPower * input.powerMult
  if (input.basePower === undefined) return follow
  const w = OPPONENT_SQUAD_WEIGHT
  return input.basePower * (1 - w) + follow * w
}

export interface GenerateOpponentsInput {
  seed: number
  count: number
  /** 玩家阵容的人均战力；0 = 没有参照，随便生成 */
  targetPower: number
  /** 档次难度系数，见 TournamentDef.opponentPower */
  powerMult: number
  /**
   * 档次基准战力（TournamentDef.basePower）。不传 = 纯按你的阵容配对（老行为）。
   * 传了就按 OPPONENT_SQUAD_WEIGHT 把两半混起来 —— 见 opponentTarget。
   */
  basePower?: number
  /** 每个位置试抽几个候选，取最接近目标战力的那个 */
  candidates?: number
}

export function generateOpponents(input: GenerateOpponentsInput): Fighter[] {
  const rng = new Rng((input.seed ^ 0x1b873593) >>> 0)
  const target = opponentTarget(input)
  const tries = input.candidates ?? 6
  const out: Fighter[] = []

  for (let i = 0; i < input.count; i++) {
    let best: Fighter | null = null
    let bestGap = Infinity
    for (let k = 0; k < tries; k++) {
      const cand = generateFighter(rng)
      if (target <= 0) {
        best = cand
        break
      }
      const gap = Math.abs(fighterPower(cand) - target)
      if (gap < bestGap) {
        bestGap = gap
        best = cand
      }
    }
    if (best) out.push(best)
  }
  return out
}
