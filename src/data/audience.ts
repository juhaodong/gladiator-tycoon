// 观众系统数值表：到场人数、票价、看台情绪、赛后结算。
// 详见 docs/05-arena-management.md §2.4 / docs/06-progression.md §2 / docs/07-data-tables.md §14。
// 全部为 [补全] —— 原型只有"观众群 1200"一个装饰数字，这里把它做成可运转的经济与演出系统。
//
// 与赛事表的分工：`tournaments.ts` 管"这场比赛值多少彩头、要什么门槛"，
// 这里管"这场比赛有多少人来看、他们看得爽不爽、你从看台上挣到多少"。

import type { RareType } from './rares'
import type { MatchTier } from './tournaments'

export type TicketPriceId = 'cheap' | 'standard' | 'premium'

export interface TicketPrice {
  id: TicketPriceId
  name: string
  desc: string
  /** 每位观众的票面价（毛票房） */
  price: number
  /** 对到场人数的影响 */
  attendanceMult: number
  /** 观众入场时的情绪偏置：便宜票人来疯，贵票客挑剔 */
  moodBias: number
  /** 经理实得分成 —— 场地租金 / 城邦抽成之后剩下的比例 */
  managerShare: number
}

export const TICKET_PRICES: readonly TicketPrice[] = [
  {
    id: 'cheap',
    name: '平民票',
    desc: '5 g · 人挤人，喊得最凶',
    price: 5,
    attendanceMult: 1.25,
    moodBias: 6,
    managerShare: 0.2,
  },
  {
    id: 'standard',
    name: '常规票',
    desc: '9 g · 城里的老规矩',
    price: 9,
    attendanceMult: 1,
    moodBias: 0,
    managerShare: 0.2,
  },
  {
    id: 'premium',
    name: '贵族票',
    desc: '16 g · 人少，但每个都掏得起',
    price: 16,
    attendanceMult: 0.68,
    moodBias: -6,
    managerShare: 0.22,
  },
]

export function getTicketPrice(id: TicketPriceId): TicketPrice {
  const t = TICKET_PRICES.find((x) => x.id === id)
  if (!t) throw new Error(`Unknown ticket price: ${id}`)
  return t
}

export const AUDIENCE = {
  /** 没有固定观众盘时也会有的路人看客 */
  WALK_IN_BASE: 25,
  /** 客场：观众是别人的，到场只按一半算，赛后涨粉也减半 */
  AWAY_ATTENDANCE_MULT: 0.55,
  AWAY_GROWTH_MULT: 0.5,
  /** 到场随机浮动区间 */
  NOISE: [0.9, 1.12] as const,
  /** 满意度对到场的影响：0 → ×0.7，100 → ×1.3 */
  SATISFACTION_MIN_MULT: 0.7,
  SATISFACTION_MAX_MULT: 1.3,
  DEFAULT_SATISFACTION: 50,
  /** 明星效应：双方全部出场斗士的星味求和 → 1 + Σ/100 */
  STAR_POWER: {
    普通: 2,
    优秀: 6,
    天才: 16,
    众神化身: 40,
  } as Record<RareType, number>,
  /** 魅力属性也算星味：CHA × 该系数 */
  STAR_PER_CHARISMA: 0.5,
  /**
   * 座位数 = 观众盘上限 × 该倍数。
   * 观众盘上限来自竞技场设施等级（`domain/progression/facilities.ts` 的 audienceCap，
   * L1 200 / L2 500 / L3 1000）—— 席位比"你的固定粉丝"多，因为还有路人和对手的人。
   */
  SEAT_MULTIPLIER: 3,
} as const

/**
 * 每个赛事档次的观众侧参数。
 *
 * - `hype` 乘进到场人数：小场子没人特地来，跨城邀请赛全城都想看。
 * - `level` 是赛后观众增减的缩放（docs/06 §2 的"战斗等级"）。
 * - `hostCost` 是**自办主场**的场地布置 + 宣传费；受邀客场不用掏。
 *
 * 12-08 经济理顺：主办费上调、分成 25% → 20%（docs/99 §7.26）。之前开局第一天自办就净赚
 * 两三百、观众盘一满每天六百多，零风险地压过受邀彩头。现在自办是**攒出观众盘之后**
 * 才划算的事：观众 100 人时只比小赛彩头略好，200 人坐满了才真正来钱 ——
 * 于是升竞技场（观众上限）和赢球（观众增长）都有了意义。
 */
export const TIER_AUDIENCE: Record<MatchTier, { hype: number; level: number; hostCost: number }> = {
  daily: { hype: 1, level: 1, hostCost: 120 },
  weekly: { hype: 1.6, level: 2, hostCost: 350 },
  monthly: { hype: 2.4, level: 3, hostCost: 1000 },
  invitational: { hype: 3.5, level: 5, hostCost: 3000 },
  finale: { hype: 4.5, level: 6, hostCost: 5000 },
}

// ============ 看台情绪 ============

/** 情绪 0-100。每条战斗事件按下表推动，回合推进时向基线回落。 */
export const CROWD_MOOD = {
  START: 45,
  MIN: 0,
  MAX: 100,
  /** 每个 turn-begin 的自然回落（观众会腻） */
  DRIFT_PER_TURN: -1.2,
  /** 连续移动而不接战，第 n 次开始被喝倒彩 */
  BORING_MOVE_STREAK: 3,
  /** 气氛档位阈值 */
  BANDS: [
    { min: 0, label: '死寂', cls: 'text-ink-300', bar: 'bg-ink-500' },
    { min: 25, label: '观望', cls: 'text-ink-300', bar: 'bg-ink-300' },
    { min: 45, label: '起哄', cls: 'text-bronze-400', bar: 'bg-bronze-600' },
    { min: 65, label: '热烈', cls: 'text-bronze-400', bar: 'bg-bronze-400' },
    { min: 85, label: '沸腾', cls: 'text-blood-400', bar: 'bg-blood-600' },
  ] as const,
} as const

export function moodBand(mood: number): (typeof CROWD_MOOD.BANDS)[number] {
  let band: (typeof CROWD_MOOD.BANDS)[number] = CROWD_MOOD.BANDS[0]
  for (const b of CROWD_MOOD.BANDS) if (mood >= b.min) band = b
  return band
}

/** 单条事件对情绪的推动值。伤害类另有按伤害量的附加，见 domain/audience/crowd.ts。 */
export const MOOD_DELTA = {
  DAMAGE_BASE: 1.5,
  /** 伤害占目标最大 HP 的比例 → ×该系数（0.25 的重击 ≈ +5） */
  DAMAGE_PER_HP_RATIO: 20,
  HEAVY_HIT_BONUS: 4, // 单次伤害 ≥ 目标 25% HP 的额外加成
  DEATH: 20,
  NEAR_DEATH: 8, // 目标被打到 10% 以下
  SKILL: 6,
  DODGE: 4,
  BLOCK: 2,
  PARRY: 3, // 架开：刃口相撞比盾挡好看
  MISS: -2,
  BLOCKED_LOS: -2,
  OUT_OF_RANGE: -3,
  REST: -4,
  BORING_MOVE: -2.5,
  SURRENDER: -14,
  STUN: 5,
  DRAW_END: -12,
  DECISIVE_END: 6,
} as const

// ============ 观众台词 ============

export type ReactionKind =
  | 'roar' // 沸腾欢呼
  | 'cheer' // 叫好
  | 'gasp' // 倒抽冷气
  | 'boo' // 嘘声
  | 'chant' // 齐声高喊
  | 'mercy' // 生死裁决："放了他"/"杀了他"
  | 'hush' // 冷场

export interface ReactionStyle {
  kind: ReactionKind
  cls: string
  icon: string
}

export const REACTION_STYLES: Record<ReactionKind, ReactionStyle> = {
  roar: { kind: 'roar', cls: 'text-blood-400', icon: '🔥' },
  cheer: { kind: 'cheer', cls: 'text-bronze-400', icon: '👏' },
  gasp: { kind: 'gasp', cls: 'text-parchment-200', icon: '😮' },
  boo: { kind: 'boo', cls: 'text-ink-300', icon: '👎' },
  chant: { kind: 'chant', cls: 'text-parchment-100', icon: '📣' },
  mercy: { kind: 'mercy', cls: 'text-bronze-400', icon: '👍' },
  hush: { kind: 'hush', cls: 'text-ink-500', icon: '…' },
}

/** 台词池。{name} 会被替换成触发事件的斗士名。 */
export const REACTION_LINES: Record<ReactionKind, readonly string[]> = {
  roar: [
    '看台炸了 —— "{name}！{name}！"',
    '整片沙地被吼声压住："再来一下！"',
    '前排的人站起来了，酒碗摔了一地。',
    '"血！血！血！" 声浪一波接一波。',
  ],
  cheer: [
    '看台一阵叫好。',
    '有人吹起了口哨："打得漂亮！"',
    '"这才值票钱！" 几个人朝沙地扔铜板。',
    '一排看客拍着栏杆笑。',
  ],
  gasp: [
    '全场倒抽一口冷气。',
    '有人捂住了眼睛，又从指缝里看。',
    '看台安静了半息 —— 然后爆开。',
    '"他还站得住吗？" 有人低声问。',
  ],
  boo: [
    '嘘声从西看台传开。',
    '"打呀！躲什么！" 有人骂了一句脏话。',
    '几块面包壳被扔进沙地。',
    '"退票！" 后排有人喊，被身边人按了下去。',
  ],
  chant: [
    '看台齐声喊起了 "{name}"。',
    '有节奏的跺脚声从看台传下来。',
    '"IUGULA！IUGULA！"（杀了他！）',
    '"HABET！"（他中招了！）全场跟着喊。',
  ],
  mercy: [
    '大拇指朝上的人不少 —— "MITTE！"（放了他！）',
    '看台分成两半，一半喊放，一半喊杀。',
    '有贵妇挥了挥手帕，示意留他一命。',
    '"IUGULA！"（杀了他！）声浪压过了求情的人。',
  ],
  hush: [
    '看台没什么动静，有人开始聊天。',
    '前排有人打了个哈欠。',
    '零星的掌声，很快没了。',
    '几个看客起身去买酒了。',
  ],
}

/** 赛后结算系数 */
export const SETTLEMENT = {
  /** 胜：audience += level × 该值 × (1 + 满意度/100) */
  GROWTH_PER_LEVEL_WIN: 5,
  /** 负：audience -= level × 该值 */
  LOSS_PER_LEVEL: 1,
  /** 每有一人死在沙地上：audience += level × 该值（罗马观众爱看血） */
  DEATH_PER_LEVEL: 10,
  /** 满意度 < 该值时倒扣观众 */
  BAD_SHOW_SATISFACTION: 30,
  BAD_SHOW_LOSS_MULT: 1.5,
  /** 高满意度增长加成阈值 */
  GREAT_SHOW_SATISFACTION: 80,
  GREAT_SHOW_GROWTH_MULT: 1.5,
  /** 满意度是"上一场满意度"与本场精彩度的滑动平均 */
  SATISFACTION_SMOOTHING: 0.5,
  /** 办一场满意度达标的主场，影响力奖励 */
  INFLUENCE_GOOD_SHOW: 2,
  GOOD_SHOW_SATISFACTION: 60,
  /** 声望罚则（docs/06 §1） */
  PRESTIGE_PER_SURRENDER: -10,
  PRESTIGE_PER_OWN_DEATH: -5,
} as const
