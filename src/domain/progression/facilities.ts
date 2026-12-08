// 设施的纯逻辑：读等级、算每日维护、升级。docs/05-arena-management.md §3。
//
// 这一层不碰存档，只做换算 —— 调用方拿结果自己去 apply，和 rewards.ts 一个路子。

import {
  ARENA_GRID_BY_LEVEL,
  AUDIENCE_CAP_BY_LEVEL,
  FACILITIES,
  FACILITY_ORDER,
  INFIRMARY_DAYS_SAVED,
  type FacilityDef,
  type FacilityKey,
  type FacilityLevel,
} from '../../data/facilities'

import type { LudusIssue } from './roster'

/** 存档里存的就是这个：一个 key → 等级的表。0 表示没建。 */
export type FacilityLevels = Partial<Record<FacilityKey, FacilityLevel>>

/** 新档的初始设施。妓院这类 optIn 的默认不给。 */
export function startingFacilities(): FacilityLevels {
  const out: FacilityLevels = {}
  for (const key of FACILITY_ORDER) {
    out[key] = FACILITIES[key].startingLevel
  }
  return out
}

/**
 * 读某个设施现在几级。
 *
 * 两种「没有」要分清楚：
 *   - 整个 `levels` 是 undefined → **老存档**，还没有设施字段，回落到初始配置
 *   - `levels` 存在但缺这个 key → **玩家没建**，就是 0
 *
 * 混为一谈的话，`{}` 会被当成「全套初始设施」，空表也照收竞技场的维护费。
 */
export function levelOf(levels: FacilityLevels | undefined, key: FacilityKey): FacilityLevel {
  if (!levels) return FACILITIES[key].startingLevel
  return levels[key] ?? 0
}

/** 当前这一级在做什么。未建返回 null。 */
export function tierOf(levels: FacilityLevels | undefined, key: FacilityKey) {
  const lv = levelOf(levels, key)
  return lv === 0 ? null : FACILITIES[key].tiers[lv - 1]
}

export interface UpkeepLine {
  key: FacilityKey
  name: string
  gold: number
  lifestock: number
  /** 这一处每日产出的影响力。目前只有妓院非零。 */
  influence: number
}

export interface Upkeep {
  /** 净额。支出为负，妓院那种能挣钱的为正。 */
  gold: number
  lifestock: number
  /** 设施每日产出的影响力合计。 */
  influence: number
  lines: readonly UpkeepLine[]
}

/**
 * 每日维护费合计。
 *
 * 注意这里**只算设施**，不含斗士吃喝 —— 那个按人头算，在 daily.ts 里。
 * 未建的设施不花钱，这是「空着也不是坏事」的机制基础。
 */
export function dailyUpkeep(levels: FacilityLevels | undefined): Upkeep {
  const lines: UpkeepLine[] = []
  let gold = 0
  let lifestock = 0
  let influence = 0

  for (const key of FACILITY_ORDER) {
    const tier = tierOf(levels, key)
    if (!tier) continue
    const inf = tier.influence ?? 0
    if (tier.gold === 0 && tier.lifestock === 0 && inf === 0) continue
    gold += tier.gold
    lifestock += tier.lifestock
    influence += inf
    lines.push({
      key,
      name: FACILITIES[key].name,
      gold: tier.gold,
      lifestock: tier.lifestock,
      influence: inf,
    })
  }

  return { gold, lifestock, influence, lines }
}

/**
 * 掷一次「贵客赞助」。只有妓院 L3 有，docs/05 §3.7。
 *
 * 为什么是随机而不是固定日收入：固定的话它就只是「+X 金币」，
 * 和别的设施没有区别。偶发的大额才有「今晚来了个大人物」的味道 ——
 * 而那正是这处设施该给的东西。
 */
export function rollPatron(
  levels: FacilityLevels | undefined,
  rng: { next(): number; int(min: number, max: number): number },
): number {
  for (const key of FACILITY_ORDER) {
    const tier = tierOf(levels, key)
    if (!tier?.patronChance) continue
    if (rng.next() >= tier.patronChance) continue
    return rng.int(tier.patronGoldMin ?? 0, tier.patronGoldMax ?? 0)
  }
  return 0
}

export interface UpgradeQuote {
  /** 能不能升 */
  ok: boolean
  /** 升到几级 */
  toLevel: FacilityLevel
  cost: number
  /** 不能升的原因，逐条给玩家看 */
  reasons: readonly string[]
  /** reasons 的结构化版本，一一对应 */
  issues: readonly LudusIssue[]
  /** 升上去之后的效果描述 */
  nextEffect?: string
}

/** 问一下升级要多少钱、能不能升。不改任何东西。 */
export function quoteUpgrade(
  levels: FacilityLevels | undefined,
  key: FacilityKey,
  gold: number,
): UpgradeQuote {
  const def = FACILITIES[key]
  const cur = levelOf(levels, key)
  const to = (cur + 1) as FacilityLevel
  const reasons: string[] = []
  const issues: LudusIssue[] = []

  if (cur >= 3) {
    return {
      ok: false,
      toLevel: 3,
      cost: 0,
      reasons: ['已经是顶级了'],
      issues: [{ code: 'facility.maxed' }],
    }
  }

  const tier = def.tiers[to - 1]
  if (gold < tier.cost) {
    reasons.push(`需要 ${tier.cost} 金币（现有 ${gold}）`)
    issues.push({ code: 'facility.gold', params: { cost: tier.cost, gold } })
  }

  return {
    ok: reasons.length === 0,
    toLevel: to,
    cost: tier.cost,
    reasons,
    issues,
    nextEffect: tier.effect,
  }
}

/** 升一级。调用方负责先 quoteUpgrade 判断，这里只做纯变换。 */
export function upgraded(levels: FacilityLevels | undefined, key: FacilityKey): FacilityLevels {
  const cur = levelOf(levels, key)
  const next = Math.min(3, cur + 1) as FacilityLevel
  return { ...(levels ?? startingFacilities()), [key]: next }
}

/** 玩家实际拥有的设施（含未建的空槽，UI 要画空地）。 */
export function facilityList(
  levels: FacilityLevels | undefined,
  includeOptIn = false,
): { def: FacilityDef; level: FacilityLevel }[] {
  return FACILITY_ORDER.filter(
    (k) => includeOptIn || !FACILITIES[k].optIn || levelOf(levels, k) > 0,
  ).map((k) => ({ def: FACILITIES[k], level: levelOf(levels, k) }))
}

/** 竞技场等级决定的战场尺寸。docs/05 §3.1。 */
export function arenaGrid(levels: FacilityLevels | undefined): readonly [number, number] {
  const lv = levelOf(levels, 'arena')
  return ARENA_GRID_BY_LEVEL[(lv === 0 ? 1 : lv) as 1 | 2 | 3]
}

/** 竞技场等级决定的观众上限。docs/06 §2。 */
export function audienceCap(levels: FacilityLevels | undefined): number {
  const lv = levelOf(levels, 'arena')
  return AUDIENCE_CAP_BY_LEVEL[(lv === 0 ? 1 : lv) as 1 | 2 | 3]
}

/** 厨房等级带来的食物折扣（0 = 无折扣，0.2 = 省两成）。docs/05 §3.6。 */
export function kitchenDiscount(levels: FacilityLevels | undefined): number {
  const lv = levelOf(levels, 'kitchen')
  return lv === 0 ? 0 : [0.2, 0.4, 0.6][lv - 1]
}

/** 新伤要躺几天：基础静养天数减去医疗房省下的。至少 1 天。 */
export function injuryDaysFor(levels: FacilityLevels | undefined, base: number): number {
  return Math.max(1, base - INFIRMARY_DAYS_SAVED[levelOf(levels, 'infirmary')])
}
