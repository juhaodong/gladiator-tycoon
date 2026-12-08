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
   * 对手强度里「跟着你走」的那一半：玩家出战阵容人均战力 × 该系数。
   * 小赛略弱于你，高档次明显强于你 —— 门槛之外的第二道难度阀。
   */
  opponentPower: number
  /**
   * 对手强度里「这一档本来就这么强」的那一半：人均战力基准（fighterPower 的刻度）。
   *
   * 只跟着你走的话，买天才、练属性都不提高胜率 —— 对面永远和你一样强，
   * 金币花在人身上等于白花。混进一个固定基准之后，变强才真的能多赢。
   * 混合比例见 OPPONENT_SQUAD_WEIGHT。参考：普通约 69、优秀约 118、天才约 171。
   */
  basePower: number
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
    prestigeWin: 8,
    prestigeLose: 0,
    prestigeDraw: 0,
    roundLimit: 60,
    basePower: 75,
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
    prestigeWin: 30,
    prestigeLose: 0,
    prestigeDraw: 0,
    roundLimit: 80,
    basePower: 100,
    opponentPower: 1.05,
  },
  monthly: {
    tier: 'monthly',
    label: '月度锦标',
    blurb: '三人队的团体淘汰。赢一次，这座城就知道你的名字。',
    squadSize: 3,
    requires: { socialStatus: 3 },
    goldWinMin: 2000,
    goldWinMax: 5000,
    prestigeWin: 100,
    prestigeLose: 0,
    prestigeDraw: 0,
    roundLimit: 120,
    basePower: 130,
    opponentPower: 1.15,
  },
  invitational: {
    tier: 'invitational',
    label: '跨城邀请赛',
    blurb: '五人团体战，对手来自别的城邦。受邀本身就是身份。',
    squadSize: 5,
    requires: { socialStatus: 4 },
    goldWinMin: 6000,
    goldWinMax: 10000,
    prestigeWin: 300,
    prestigeLose: 0,
    prestigeDraw: 0,
    roundLimit: 120,
    basePower: 165,
    opponentPower: 1.25,
  },
  finale: {
    tier: 'finale',
    label: '终局赛',
    blurb: '赛季最后一场。全城都在看 —— 无论你准备好没有。',
    squadSize: 3,
    requires: {},
    goldWinMin: 15000,
    goldWinMax: 15000,
    prestigeWin: 1000,
    prestigeLose: 0,
    prestigeDraw: 0,
    roundLimit: 120,
    basePower: 180,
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

/**
 * 对手目标战力里「跟着你走」那一半的权重；剩下的 1 − w 是档次基准 basePower。
 *
 *   target = basePower × (1 − w) + 你的人均战力 × opponentPower × w
 *
 * 0.4：普通斗士打小赛约五五开，优秀的能赢三分之二，天才去打周赛也不会一边倒。
 * 调大 → 更像以前的「永远势均力敌」；调到 0 → 纯按档次，强队碾压低档。
 */
export const OPPONENT_SQUAD_WEIGHT = 0.4

/** 每天能自办几场。场子只有一个，看台一天也只坐得满一回。 */
export const HOSTED_PER_DAY = 1
