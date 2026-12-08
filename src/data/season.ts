// 赛季循环的数字。docs/06 §6，偏离见 docs/99 §7.30。
//
// 一季 30 天（SEASON_DAYS 在 tournaments.ts）。第 30 天收工 = 这一季落幕：
//   1. 按「这一季挣到的声望」给评级（F..S）
//   2. 院里战绩最好的活人进传奇墙
//   3. 玩家从三份赛季奖赏里挑一份，份量看评级
//   4. 新一季开张：城里的场子更大 —— 对手更强、彩头更厚
//
// docs 原文是「赛季末强制结算 + 可以开新档继承」。这里不清档：同一个院子接着往下过，
// 评级看的是这一季的增量而不是累计声望（累计的话第二季起人人都是 S）。

export type SeasonRating = 'F' | 'D' | 'C' | 'B' | 'A' | 'S'

export const SEASON_RATINGS: readonly SeasonRating[] = ['F', 'D', 'C', 'B', 'A', 'S']

/**
 * 评级门槛：这一季净挣的声望 ≥ minPrestige 就到这一档。
 *
 * 对着 tests/economy-season.spec.ts 的照常玩定的：一个照常玩的经理第一季大约挣 600-1100，
 * 打进终局赛并赢下（+1000）能再跳一两档。称号沿用 docs/06 §6.2。
 */
export const RATING_TIERS: readonly { rating: SeasonRating; minPrestige: number; title: string }[] =
  [
    { rating: 'F', minPrestige: 0, title: '黯然离场' },
    { rating: 'D', minPrestige: 200, title: '小有名气' },
    { rating: 'C', minPrestige: 500, title: '业内人士' },
    { rating: 'B', minPrestige: 900, title: '城中名流' },
    { rating: 'A', minPrestige: 1600, title: '竞技场之王' },
    { rating: 'S', minPrestige: 2600, title: '永世留名' },
  ]

/**
 * 新一季城里的场子长多少：第 n 季（从 1 起）的倍率 = 1 + perSeason × (n − 1)，到 maxSeason 封顶。
 *
 * 只放大两样：对手的档次基准战力、城邦彩头。声望不放大 —— 社会地位的门槛是死的，
 * 声望一放大门槛就形同虚设；主办费也不放大，自办是「花钱买观众」，不跟着赛季涨价。
 */
export const SEASON_SCALING = {
  powerPerSeason: 0.08,
  goldPerSeason: 0.15,
  /** 第几季之后不再变大（免得第十季的小赛对手是天神） */
  maxSeason: 6,
} as const

export type SeasonBoonId = 'grant' | 'favor' | 'drill'

/**
 * 赛季奖赏：三选一，份量按评级（下标对 SEASON_RATINGS）。
 *   grant  城邦拨款 —— 金币
 *   favor  元老的人情 —— 影响力（唯一自己长得慢的资源，周赛门槛要它）
 *   drill  名师指点 —— 全院活人主武器熟练 +N（仍受训练上限）
 */
export const SEASON_BOONS: Record<SeasonBoonId, readonly number[]> = {
  grant: [600, 1200, 2000, 3200, 4500, 6500],
  favor: [5, 10, 15, 22, 30, 40],
  drill: [2, 2, 4, 4, 6, 8],
}

export const SEASON_BOON_ORDER: readonly SeasonBoonId[] = ['grant', 'favor', 'drill']

/** 传奇墙最多挂几个人（再多页面装不下，留最近的） */
export const LEGEND_WALL_MAX = 12
