// 训练机构的数字。docs/05 §3.3「训练机构」。
//
// docs 写的是「50 gold + 1 日练某项属性 +1（每周 3 次）」。这里保留了它的骨架 ——
// **花钱、花一天、涨一点** —— 只把「每周 3 次」换成按等级给的每日名额，
// 把 L2 / L3 的「技能升级」换成更多名额（技能目前没有等级，见 docs/99 §7.26）。
//
// 为什么训练必须存在：在此之前金币唯一能「变成战力」的路是去市场买现成的人。
// 自己院里的老兵一辈子停在入行那天的样子 —— 故事派最在乎的那个人，永远打不过新买的。

import type { FacilityLevel } from './facilities'

export const TRAINING = {
  /** 每日训练名额，按训练机构等级（0 = 没建，练不了） */
  sessionsPerDay: [0, 1, 2, 3] as const,

  /** 属性训练：一次 +1 */
  attrGain: 1,
  /** 一次属性训练的价钱 = attrBaseCost + attrPerPoint × 当前值。越往上练越贵 */
  attrBaseCost: 30,
  attrPerPoint: 5,

  /** 主武器熟练：一次 +2 */
  profGain: 2,
  profBaseCost: 25,
  profPerPoint: 2,

  /**
   * 上限 = 稀有度基线 × capMult。
   *
   * 生成器给的属性落在 [0.5, 1.5] × 基线、再加一个突出项，所以 2× 基线就是
   * 「这个出身天生能到的顶」。普通斗士练满能摸到优秀的门槛 ——
   * docs/01 §1 那句「给玩家一个让普通斗士也能用的盼头」—— 但到不了天才。
   */
  capMult: 2,
} as const

export function sessionsFor(level: FacilityLevel): number {
  return TRAINING.sessionsPerDay[level]
}
