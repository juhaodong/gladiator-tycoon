// 进阶与日常结算的平衡数字。
// 详见 docs/05-arena-management.md §1「社会地位等级表」/ §2「资源系统」、
// docs/06-progression.md §1「声望来源」/ §4「死亡与伤残」。
//
// 赛事档次的奖金与门槛在 data/tournaments.ts —— 那张表和赛程日历绑在一起。

/** 社会地位 1-10 级门槛。prestige 到达 `prestige` 即升到该级。docs/05 §1 [补全] */
export const SOCIAL_STATUS_TIERS = [
  { level: 1, title: '无名经纪人', prestige: 0 },
  { level: 2, title: '二流经纪人', prestige: 100 },
  { level: 3, title: '小有名气', prestige: 300 },
  { level: 4, title: '业内人士', prestige: 800 },
  { level: 5, title: '知名经理', prestige: 2000 },
  { level: 6, title: '行业明星', prestige: 5000 },
  { level: 7, title: '大都市豪门', prestige: 12000 },
  { level: 8, title: '元老级', prestige: 25000 },
  { level: 9, title: '一代宗师', prestige: 50000 },
  { level: 10, title: '传奇（永世留名）', prestige: 100000 },
] as const

/** 负面声望事件。docs/06 §1「来源与速率」 */
export const PRESTIGE_PENALTY = {
  /** 己方斗士投降 */
  surrender: -10,
  /** 己方斗士战死 —— "经纪人没把人照顾好" */
  death: -5,
} as const

/** 日常结算。docs/05 §2.2、docs/06 §4.2 */
export const DAILY_SETTLEMENT = {
  /** injured 斗士的静养天数。到 0 转回 healthy。 */
  INJURY_RECOVER_DAYS: 3,
} as const

/** 身后事。docs/06 §4.3「死亡的仪式感」 */
export const FUNERAL = {
  /** 办一场葬礼的开销 */
  goldCost: 50,
  lifestockCost: 5,
  /** 体面送走换来的观众好感 */
  audienceGain: 20,
} as const
