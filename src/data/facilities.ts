// 设施树。docs/05-arena-management.md §3「设施树 (Facilities)」。
//
// 七个槽位，每个 1-3 级。等级决定效果，也决定每日维护费 ——
// 维护费是这个游戏目前唯一持续增长的支出，设施越多越好，也越养不起。
//
// 数值全部照 docs/05 §3 的「设施总览」与「设施详细设计」，没有自创。
// 一个例外记在 docs/99 §7.11：妓院默认不建。

export type FacilityKey =
  | 'arena' // 优秀竞技场
  | 'seating' // 石质观众席
  | 'training' // 训练机构
  | 'infirmary' // 医疗房
  | 'smithy' // 铁匠铺
  | 'kitchen' // 厨房
  | 'brothel' // 妓院

/** 等级 0 = 未建。1-3 = docs 里的 L1/L2/L3。 */
export type FacilityLevel = 0 | 1 | 2 | 3

export interface FacilityTier {
  /** 这一级在做什么，直接显示给玩家 */
  effect: string
  /** 每日维护：正数是收入，负数是支出 */
  gold: number
  lifestock: number
  /**
   * 每日产出的影响力。目前只有妓院有 —— 见 docs/99 §7.21。
   * 不填就是 0。
   */
  influence?: number
  /**
   * 每日触发一次「贵客赞助」的概率与额度。只有妓院 L3 有。
   * docs/05 §3.7 的 L3 写着「偶尔触发大额捐赠」。
   */
  patronChance?: number
  patronGoldMin?: number
  patronGoldMax?: number
  /** 升到这一级要花多少（L1 是初建成本） */
  cost: number
}

export interface FacilityDef {
  key: FacilityKey
  name: string
  en: string
  /** 一句话说明，设施对话框顶上用 */
  blurb: string
  /**
   * 新档自带的等级。
   *
   * **只有竞技场自带** —— docs/06 §7 的进阶曲线写着「Day 7 设施 2 处、Day 14 四处、
   * Day 21 六处」，倒推回去第 1 天基本是白地。六格全给 L1 的话，
   * 开局每天就要 −530 金币 / −400 生活用品，第 9 天必破产。
   * 场子是例外：没有场子就没法打，那是这个游戏的前提。
   */
  startingLevel: FacilityLevel
  /**
   * 需要玩家在新档设置里主动勾选才会出现。
   * 目前只有妓院 —— docs/05 §3.7 的 [推断] 注记明确要求默认不勾选。
   */
  optIn?: boolean
  tiers: readonly [FacilityTier, FacilityTier, FacilityTier]
}

export const FACILITIES: Record<FacilityKey, FacilityDef> = {
  arena: {
    key: 'arena',
    name: '优秀竞技场',
    en: 'Arena',
    blurb: '你的场子。它的大小就是战斗网格的大小。',
    startingLevel: 1,
    tiers: [
      { effect: '每观众 +3 门票；战场 12×8', gold: -30, lifestock: 0, cost: 0 },
      {
        effect: '每观众 +5；观众上限 500；战场 20×14；解锁 2 个地形槽',
        gold: -30,
        lifestock: 0,
        cost: 500,
      },
      {
        effect: '每观众 +8；上限 1000；战场 25×18；解锁 4 个地形槽',
        gold: -30,
        lifestock: 0,
        cost: 1500,
      },
    ],
  },
  seating: {
    key: 'seating',
    name: '石质观众席',
    en: 'Stone Seating',
    blurb: '看客坐得舒服，才愿意再来。',
    startingLevel: 0,
    tiers: [
      { effect: '观众基础满意度 +2', gold: -20, lifestock: 0, cost: 200 },
      { effect: '满意度 +5；赛后观众增长 ×1.5', gold: -20, lifestock: 0, cost: 300 },
      { effect: '满意度 +10；解锁高级包厢，每日 +20 金币', gold: 0, lifestock: 0, cost: 1000 },
    ],
  },
  training: {
    key: 'training',
    name: '训练机构',
    en: 'Training Hall',
    blurb: '把人练出来，比买现成的便宜。',
    startingLevel: 0,
    tiers: [
      {
        effect: '每日 1 个训练名额：属性 +1 或主武器熟练 +2',
        gold: -30,
        lifestock: -30,
        cost: 600,
      },
      { effect: '每日 2 个训练名额', gold: -30, lifestock: -30, cost: 800 },
      { effect: '每日 3 个训练名额', gold: -30, lifestock: -30, cost: 2500 },
    ],
  },
  infirmary: {
    key: 'infirmary',
    name: '医疗房',
    en: 'Infirmary',
    blurb: '七张床，五级医师。伤员在这里躺着等好。',
    // 维护费不是 docs 的原数。docs/05 §3 写的是 −250/−250，接进来之后
    // 明显不在一个量级 —— 一栋房子的口粮是全体十二个斗士的十倍。
    // 当笔误处理，见 docs/99 §7.15。
    startingLevel: 0,
    tiers: [
      { effect: '伤员少躺 1 天（3 → 2）', gold: -40, lifestock: -30, cost: 800 },
      { effect: '伤员只躺 1 天', gold: -70, lifestock: -50, cost: 1000 },
      {
        effect: '伤员只躺 1 天；更好的医师（不死疗法筹备中）',
        gold: -110,
        lifestock: -80,
        cost: 3000,
      },
    ],
  },
  smithy: {
    key: 'smithy',
    name: '铁匠铺',
    en: 'Smithy',
    blurb: '修盾、打铁、每天上几件新货。',
    startingLevel: 0,
    tiers: [
      { effect: '每日刷新 2 件低品武器；可修复盾牌', gold: -100, lifestock: -20, cost: 400 },
      { effect: '每日 4 件含高品；可升级武器 L1→L2', gold: -100, lifestock: -20, cost: 600 },
      { effect: '每日 6 件；可升级至 L3；解锁定制武器', gold: -100, lifestock: -20, cost: 2000 },
    ],
  },
  kitchen: {
    key: 'kitchen',
    name: '厨房',
    en: 'Kitchen',
    blurb: '喂饱一屋子人。吃得好，伤也好得快。',
    // docs 原数 −100 生活用品/日，但它省下的是「口粮的 20%」——
    // 十二个斗士一天才吃 24，省 5 却要花 100，自相矛盾。见 docs/99 §7.15。
    startingLevel: 0,
    tiers: [
      { effect: '斗士食物消耗 −20%', gold: -40, lifestock: -10, cost: 300 },
      { effect: '消耗 −40%；战后回 +5 hp', gold: -70, lifestock: -15, cost: 400 },
      { effect: '消耗 −60%；战前自动 +10 hp', gold: -110, lifestock: -20, cost: 1200 },
    ],
  },
  brothel: {
    key: 'brothel',
    name: '妓院',
    en: 'Brothel',
    // 它不再是「来钱最快的一处」—— 那句话本身就是那个陷阱的一部分。
    // 现在它卖的是人脉：城里说得上话的人晚上都在这儿。
    blurb: '城里说得上话的人，晚上都在这儿。钱是顺带的。',
    startingLevel: 0,
    optIn: true,
    tiers: [
      {
        effect: '每日 +40 金币、+3 影响力',
        gold: 40,
        lifestock: -12,
        influence: 3,
        cost: 500,
      },
      {
        effect: '每日 +90 金币、+7 影响力；开始有「特殊客人」上门',
        gold: 90,
        lifestock: -20,
        influence: 7,
        cost: 1500,
      },
      {
        effect: '每日 +180 金币、+14 影响力；贵客偶尔会留下一笔赞助',
        gold: 180,
        lifestock: -30,
        influence: 14,
        patronChance: 0.12,
        patronGoldMin: 400,
        patronGoldMax: 1200,
        cost: 3000,
      },
    ],
  },
}

/** 槽位在院子里的摆放顺序，也是 UI 的默认排序。 */
export const FACILITY_ORDER: readonly FacilityKey[] = [
  'arena',
  'seating',
  'training',
  'infirmary',
  'smithy',
  'kitchen',
  'brothel',
]

/**
 * 竞技场等级 → 战斗网格尺寸。docs/05 §3.1。
 * engine 目前固定用 GRID_SIZE_DEFAULT；接上这张表之后场地才会随等级变大。
 */
export const ARENA_GRID_BY_LEVEL: Record<1 | 2 | 3, readonly [number, number]> = {
  1: [12, 8],
  2: [20, 14],
  3: [25, 18],
}

/** 竞技场等级 → 观众上限。docs/06 §2。 */
export const AUDIENCE_CAP_BY_LEVEL: Record<1 | 2 | 3, number> = {
  1: 200,
  2: 500,
  3: 1000,
}

/**
 * 医疗房等级 → 伤员少躺几天。docs/05 §3.4 写的是按 hp 回血（+10/+20/+30 每日），
 * 但伤病目前按「静养天数」算（docs/99 §7.2），所以折成天数：
 * 不建 3 天、L1 2 天、L2/L3 1 天。L3 的「hp≤0 时 10% 不死」还没做，见 docs/99 §7.26。
 *
 * 在此之前医疗房只收维护费、不起作用 —— 「理顺经济」那一轮补上的。
 */
export const INFIRMARY_DAYS_SAVED: Record<FacilityLevel, number> = { 0: 0, 1: 1, 2: 2, 3: 2 }
