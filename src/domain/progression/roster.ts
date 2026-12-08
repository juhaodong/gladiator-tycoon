// 名册容量与斗士出手的纯逻辑。数值在 data/roster.ts。
//
// 三条出路，各占一个角：
//   中介   —— 当日、必成、行情价的六成
//   挂市场 —— 要等、可能卖不掉、行情价的 85%~130%（自己定）
//   退役   —— 一分钱不给，但立刻腾床，也不用背卖人的心理负担
//
// 挂着的斗士**仍然占床、仍然吃饭、但不能出战** —— 那正是挂高价的代价。

import {
  ASK_TIERS,
  BARRACKS_TIERS,
  BROKER_RATE,
  LISTING_DAYS,
  RESALE,
  type AskKey,
} from '../../data/roster'
import { MARKET_PRICE } from '../../data/market'
import { fighterRecord, type Fighter } from '../../models/Fighter'
import type { Rng } from '../rng'

/**
 * 一条给玩家看的原因（为什么不能招 / 买 / 派 / 升）。
 *
 * domain 照旧产出中文的 `reasons` 字符串；`issues` 是同一批原因的结构化版本
 * （稳定 code + 参数），界面按当前语言重新渲染 —— 见 i18n/glossary/ludus.ts 的 ludusIssue()。
 * 参数里名为 `name` 的是斗士名，渲染时会经过名字转写。
 */
export type LudusIssueCode =
  | 'facility.maxed'
  | 'facility.gold'
  | 'estate.maxed'
  | 'estate.short'
  | 'expedition.squadSize'
  | 'expedition.influence'
  | 'expedition.away'
  | 'expedition.injured'
  | 'expedition.gone'
  | 'market.bought'
  | 'market.short'
  | 'market.noBed'
  | 'roster.over'
  | 'roster.full'
  | 'roster.gold'
  // 以下只出现在 services/ 抛出的 LudusError 里
  | 'facility.blocked'
  | 'barracks.maxed'
  | 'barracks.gold'
  | 'save.funeral'
  | 'fighter.notFound'
  | 'fighter.listedSell'
  | 'fighter.alreadyListed'
  | 'training.noHall'
  | 'training.noSlots'
  | 'training.trainedToday'
  | 'training.notHealthy'
  | 'training.capped'
  | 'training.gold'

export interface LudusIssue {
  code: LudusIssueCode
  params?: Record<string, string | number>
}

/** 挂在市场上的一条牌。存在 Save 里。 */
export interface FighterListing {
  fighterId: string
  askKey: AskKey
  askPrice: number
  /** 还能挂几天，归零撤牌 */
  daysLeft: number
}

// ── 床位 ──────────────────────────────────────────────────────

/** 第 n 档宿舍有多少床。越界回落到最高档。 */
export function bedsAt(tier: number): number {
  const t = BARRACKS_TIERS[Math.max(0, Math.min(tier, BARRACKS_TIERS.length - 1))]
  return t.beds
}

/** 占床的人：在册的都算，挂在市场上的也算 —— 人还没走。 */
export function occupiedBeds(fighters: readonly Fighter[]): number {
  return fighters.filter((f) => f.status !== 'dead' && f.status !== 'retired').length
}

export interface BarracksState {
  beds: number
  used: number
  free: number
  full: boolean
  /** 超编 —— 老存档人比床多时会出现。不强制赶人，只是招不了新的。 */
  over: boolean
  nextTier?: { tier: number; beds: number; cost: number; label: string }
}

export function barracksState(tier: number, fighters: readonly Fighter[]): BarracksState {
  const beds = bedsAt(tier)
  const used = occupiedBeds(fighters)
  const next = BARRACKS_TIERS[tier + 1]
  return {
    beds,
    used,
    free: Math.max(0, beds - used),
    full: used >= beds,
    over: used > beds,
    nextTier: next
      ? { tier: tier + 1, beds: next.beds, cost: next.cost, label: next.label }
      : undefined,
  }
}

export interface RecruitCheck {
  ok: boolean
  reasons: readonly string[]
  /** reasons 的结构化版本，一一对应 */
  issues: readonly LudusIssue[]
}

/** 能不能再招一个。床位与钱一起看。 */
export function canTakeAnother(
  tier: number,
  fighters: readonly Fighter[],
  gold: number,
  cost: number,
): RecruitCheck {
  const st = barracksState(tier, fighters)
  const reasons: string[] = []
  const issues: LudusIssue[] = []
  if (st.full) {
    reasons.push(
      st.over
        ? `宿舍超编（${st.used} 人挤 ${st.beds} 张床）—— 先卖掉或退役几个`
        : `宿舍住满了（${st.used} / ${st.beds}）—— 先腾一张床`,
    )
    issues.push({
      code: st.over ? 'roster.over' : 'roster.full',
      params: { used: st.used, beds: st.beds },
    })
  }
  if (gold < cost) {
    reasons.push(`需要 ${cost} 金币（现有 ${gold}）`)
    issues.push({ code: 'roster.gold', params: { cost, gold } })
  }
  return { ok: reasons.length === 0, reasons, issues }
}

// ── 出手 ──────────────────────────────────────────────────────

/** 行情价：这个人现在在市面上值多少。见 data/roster.ts RESALE。 */
export function resaleValue(f: Fighter): number {
  const wins = Math.min(fighterRecord(f).wins, RESALE.maxWins)
  const base =
    MARKET_PRICE[f.rare] * RESALE.baseShare * (1 + RESALE.perWin * wins) +
    RESALE.perSession * (f.trainedCount ?? 0)
  const hurt = f.status === 'injured' ? RESALE.injuredRate : 1
  return Math.max(1, Math.round(base * hurt))
}

/** 中介出的价。当日成交，不用等。 */
export function brokerPrice(f: Fighter): number {
  return Math.max(1, Math.round(resaleValue(f) * BROKER_RATE))
}

export interface AskOption {
  key: AskKey
  label: string
  price: number
  dailyChance: number
  hint: string
  /** 挂满 LISTING_DAYS 天能卖掉的总概率，给玩家一个直观预期 */
  chanceWithin: number
}

/** 三档要价各是多少钱、多大把握。 */
export function askOptions(f: Fighter): AskOption[] {
  return ASK_TIERS.map((t) => ({
    key: t.key,
    label: t.label,
    price: Math.max(1, Math.round(resaleValue(f) * t.rate)),
    dailyChance: t.dailyChance,
    hint: t.hint,
    chanceWithin: 1 - Math.pow(1 - t.dailyChance, LISTING_DAYS),
  }))
}

/** 挂牌。调用方负责把它塞进 Save.listings。 */
export function makeListing(f: Fighter, askKey: AskKey): FighterListing {
  const opt = askOptions(f).find((o) => o.key === askKey)
  if (!opt) throw new Error(`不认识的要价档位 ${askKey}`)
  return { fighterId: f.id, askKey, askPrice: opt.price, daysLeft: LISTING_DAYS }
}

export interface ListingOutcome {
  /** 卖掉了的，连人带钱 */
  sold: readonly { fighterId: string; name: string; price: number }[]
  /** 挂满没人要、撤牌回来的 */
  expired: readonly { fighterId: string; name: string }[]
  /** 还挂着的 */
  remaining: readonly FighterListing[]
  /** 卖出所得合计 */
  gold: number
}

/**
 * 每日结算挂牌。
 *
 * 顺序是先掷成交、没成交才扣天数 —— 否则最后一天会既掷不中又立刻过期，
 * 相当于白白少一次机会。
 */
export function resolveListings(
  listings: readonly FighterListing[],
  fighters: readonly Fighter[],
  rng: Rng,
): ListingOutcome {
  const sold: { fighterId: string; name: string; price: number }[] = []
  const expired: { fighterId: string; name: string }[] = []
  const remaining: FighterListing[] = []
  let gold = 0

  const nameOf = (id: string) => fighters.find((f) => f.id === id)?.name ?? '某人'

  for (const l of listings) {
    // 人已经不在了（战死之类）—— 牌子跟着作废
    if (!fighters.some((f) => f.id === l.fighterId)) continue

    const tier = ASK_TIERS.find((t) => t.key === l.askKey)
    const chance = tier?.dailyChance ?? 0.3

    if (rng.next() < chance) {
      sold.push({ fighterId: l.fighterId, name: nameOf(l.fighterId), price: l.askPrice })
      gold += l.askPrice
      continue
    }

    const left = l.daysLeft - 1
    if (left <= 0) {
      expired.push({ fighterId: l.fighterId, name: nameOf(l.fighterId) })
    } else {
      remaining.push({ ...l, daysLeft: left })
    }
  }

  return { sold, expired, remaining, gold }
}

/** 挂着的人不能出战。BattleSetup 与报名门槛都要问这个。 */
export function isListed(listings: readonly FighterListing[] | undefined, id: string): boolean {
  return !!listings?.some((l) => l.fighterId === id)
}

/** 可出战的斗士：健康或残疾、且没挂在市场上。 */
export function deployable(
  fighters: readonly Fighter[],
  listings: readonly FighterListing[] | undefined,
  /** 正在远征、人不在院里的。派出去就打不了赛程 —— 那正是远征的代价。 */
  away?: ReadonlySet<string>,
): Fighter[] {
  return fighters.filter(
    (f) =>
      (f.status === 'healthy' || f.status === 'crippled') &&
      !isListed(listings, f.id) &&
      !away?.has(f.id),
  )
}
