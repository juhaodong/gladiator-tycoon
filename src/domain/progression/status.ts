// 声望 → 社会地位的映射。docs/05-arena-management.md §1。

import { SOCIAL_STATUS_TIERS } from '../../data/progression'

/** 给定声望，返回对应的社会地位等级（1-10）。 */
export function socialStatusFor(prestige: number): number {
  let level: number = SOCIAL_STATUS_TIERS[0].level
  for (const tier of SOCIAL_STATUS_TIERS) {
    if (prestige >= tier.prestige) level = tier.level
    else break
  }
  return level
}

/** 给定社会地位等级，返回称号。越界时回落到最近的一档。 */
export function socialStatusTitle(level: number): string {
  const tier =
    SOCIAL_STATUS_TIERS.find((t) => t.level === level) ??
    SOCIAL_STATUS_TIERS[SOCIAL_STATUS_TIERS.length - 1]
  return tier.title
}

/** 距离下一级还差多少声望；已满级返回 null。 */
export function prestigeToNextStatus(prestige: number): number | null {
  const next = SOCIAL_STATUS_TIERS.find((t) => t.prestige > prestige)
  return next ? next.prestige - prestige : null
}
