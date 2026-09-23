// 赛事档次与赛程。docs/06-progression.md §3「赛事系统」+ §6「赛季」。
//
// 这张表是「赛程日历」的全部依据：什么档次、多久一次、什么门槛、派几个人、赢了给多少。
// 高档次赛事的巨额奖金**靠门槛平衡** —— 改奖金必须同时看门槛，否则开局就能刷穿经济。

export type MatchTier = 'daily' | 'weekly' | 'monthly' | 'invitational' | 'finale'

export interface TournamentDef {
  tier: MatchTier
  label: string
  /** 一句话介绍，赛程卡上显示 */
  blurb: string
  /** 需要派出的斗士数 —— docs/06 §3.2 */
  squadSize: number
  /** 报名门槛。全部满足才能报名。 */
  requires: {
    influence?: number
    prestige?: number
    socialStatus?: number
  }
  /** 胜出奖金区间 */
  goldWinMin: number
  goldWinMax: number
  prestigeWin: number
  prestigeLose: number
  prestigeDraw: number
  /** 战斗回合上限 —— 大场子给更长时间展开 */
  roundLimit: number
  /**
   * 对手强度 = 玩家出战阵容人均战力 × 该系数。
   * 小赛略弱于你，高档次明显强于你 —— 门槛之外的第二道难度阀。
   */
  opponentPower: number
}

export const TOURNAMENTS: Record<MatchTier, TournamentDef> = {
  daily: {
    tier: 'daily',
    label: '小赛',
    blurb: '街坊级别的对阵。没人拦着你报名，赢了也就够买顿饭。',
    squadSize: 1,
    requires: {},
    goldWinMin: 50,
    goldWinMax: 150,
    prestigeWin: 5,
    prestigeLose: 0,
    prestigeDraw: 0,
    roundLimit: 60,
    opponentPower: 0.95,
  },
  weekly: {
    tier: 'weekly',
    label: '周赛',
    blurb: '周末的大场子，看台坐得满。要有点门路才递得上名帖。',
    squadSize: 2,
    requires: { influence: 30 },
    goldWinMin: 300,
    goldWinMax: 800,
    prestigeWin: 20,
    prestigeLose: 0,
    prestigeDraw: 0,
    roundLimit: 80,
    opponentPower: 1.05,
  },
  monthly: {
    tier: 'monthly',
    label: '月度锦标',
    blurb: '三人队的团体淘汰。赢一次，这座城就知道你的名字。',
    squadSize: 3,
    requires: { prestige: 500, socialStatus: 3 },
    goldWinMin: 2000,
    goldWinMax: 5000,
    prestigeWin: 100,
    prestigeLose: 0,
    prestigeDraw: 0,
    roundLimit: 120,
    opponentPower: 1.15,
  },
  invitational: {
    tier: 'invitational',
    label: '跨城邀请赛',
    blurb: '五人团体战，对手来自别的城邦。受邀本身就是身份。',
    squadSize: 5,
    requires: { prestige: 5000, socialStatus: 7 },
    goldWinMin: 10000,
    goldWinMax: 18000,
    prestigeWin: 500,
    prestigeLose: 0,
    prestigeDraw: 0,
    roundLimit: 120,
    opponentPower: 1.25,
  },
  finale: {
    tier: 'finale',
    label: '终局赛',
    blurb: '赛季最后一场。全城都在看 —— 无论你准备好没有。',
    squadSize: 3,
    requires: {},
    goldWinMin: 50000,
    goldWinMax: 50000,
    prestigeWin: 5000,
    prestigeLose: 0,
    prestigeDraw: 0,
    roundLimit: 120,
    opponentPower: 1.35,
  },
}

/**
 * 赛季长度。docs/06 §6.1：MVP 30 日。
 *
 * docs §3.1 的「每月 1 场」「每 3 个月 1 场」是按更长的日历写的，
 * 30 日赛季里塞不下 —— 这里把它们压进一个赛季：见下面的 SCHEDULE_RULES。
 */
export const SEASON_DAYS = 30

/**
 * 固定赛程：哪一天有哪一档比赛。
 *
 * `everyNDays` 为空表示只在 `onDays` 列出的日子开。日序号按赛季内的天数算
 * （dayIndex 从 1 起，赛季第 n 天 = ((dayIndex - 1) % SEASON_DAYS) + 1）。
 */
export const SCHEDULE_RULES: readonly {
  tier: MatchTier
  everyNDays?: number
  onDays?: readonly number[]
}[] = [
  { tier: 'weekly', everyNDays: 7 },
  { tier: 'monthly', onDays: [15] },
  { tier: 'invitational', onDays: [25] },
  { tier: 'finale', onDays: [SEASON_DAYS] },
]

/** 每日小赛的场次数区间。docs/06 §3.3「每日 1-3 场」 */
export const DAILY_MATCH_COUNT = { min: 1, max: 3 } as const

/**
 * NPC 对手强度的容差带：候选里挑最接近目标战力的那个，允许偏差 ±20%。
 * 目标战力本身按档次的 opponentPower 算 —— 见 domain/progression/opponents.ts。
 */
export const OPPONENT_STRENGTH_BAND = 0.2
