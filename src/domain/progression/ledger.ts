// 账本：这笔钱往哪儿去、还能撑几天。
//
// 为什么要有它：顶栏只报一个「金币 4,581」，那是**当下**的数，不是**趋势**。
// 玩家真正要回答的问题是「我还能不能扩建」「我要不要现在去打小赛」——
// 那些问题问的都是流速，不是余额。
//
// 全是纯函数：进当前状态，出一张可读的收支表。没有 React，没有存档写入。

import { GAME_CONSTANTS } from '../../data/constants'
import { LIFESTOCK_PRICE, LOAN } from '../../data/debt'
import { TOURNAMENTS, type MatchTier } from '../../data/tournaments'
import type { Fighter } from '../../models/Fighter'
import type { Manager } from '../../models/Manager'

import type { Debt } from './debt'
import { estateState } from './estate'
import { dailyUpkeep, kitchenDiscount, type FacilityLevels } from './facilities'
import type { ScheduledMatch } from './schedule'

/** 账本注释的种类 —— UI 按它换语言；note 是对应的中文句子 */
export type LedgerNoteKey =
  | 'estateYield'
  | 'facLifestock'
  | 'facInfluence'
  | 'foodStocked'
  | 'foodBuying'
  | 'interest'

export interface LedgerNote {
  key: LedgerNoteKey
  /** 已按中文版的写法格式化好的数字 */
  params: Readonly<Record<string, string | number>>
}

export interface LedgerLine {
  /** 'estate' | 'fac:<FacilityKey>' | 'food' | 'interest' */
  key: string
  label: string
  /** 正数是进账，负数是支出 */
  gold: number
  /** 这一条是怎么算出来的 —— 账本不解释就只是另一堆数字 */
  note?: string
  /** note 的结构化版本（多语言显示用），多段之间用「 · 」连接 */
  notes?: readonly LedgerNote[]
}

export interface LedgerMatchOutlook {
  count: number
  goldMin: number
  goldMax: number
  /** 按档次分组，例如「周赛 ×1 · 小赛 ×3」 */
  breakdown: readonly { tier: MatchTier; label: string; count: number }[]
}

export interface Ledger {
  gold: number
  /** 每日固定收支，已按金额排序（出得最多的排最前） */
  lines: readonly LedgerLine[]
  /** 每日净额。负数是每天在失血。 */
  dailyNet: number

  /** 生活用品每天净消耗（正数 = 每天少这么多） */
  lifestockPerDay: number
  /** 按当前存量还能撑几天；已经见底则为 0 */
  lifestockDaysLeft: number
  /** 仓空之后，口粮改成每天花金币买，要花这么多 */
  foodGoldPerDay: number

  /** 今日赛程还没打的场次能带来多少 */
  matches: LedgerMatchOutlook

  /**
   * 照当前净流，金库还能撑几天。
   * 净流为正（不亏钱）则是 null —— 那时候「还能撑几天」不是一个有意义的问题。
   */
  daysToBroke: number | null

  debt?: {
    amount: number
    dailyInterest: number
    daysLeft: number
    /** 拖到期满一共要还多少 */
    dueTotal: number
  }
}

export interface LedgerInput {
  manager: Manager
  fighters: readonly Fighter[]
  facilities?: FacilityLevels
  debt?: Debt
  /** 今日赛程里还没打的那些 */
  openMatches: readonly ScheduledMatch[]
}

/** 在册斗士 = 会吃喝的斗士。与 daily.ts 的口径必须一致。 */
function isOnRoster(f: Fighter): boolean {
  return f.status !== 'dead' && f.status !== 'retired'
}

export function buildLedger(input: LedgerInput): Ledger {
  const { manager, fighters, facilities, debt } = input
  const roster = fighters.filter(isOnRoster)

  const upkeep = dailyUpkeep(facilities)
  const estate = estateState(manager.estateTier)

  // 口粮。和 daily.ts 一样算：人头 × 单价，再按厨房等级打折。
  const rawFood = roster.length * GAME_CONSTANTS.LIFESTOCK_COST_PER_FIGHTER_DAY
  const foodLifestock = Math.round(rawFood * (1 - kitchenDiscount(facilities)))

  // 生活用品的净变化：斗士吃掉的 + 设施吃掉的 − 庄园产的。
  // 正数 = 每天在减少。庄园够大的话它会变成负数，那就是净盈余。
  const lifestockPerDay = foodLifestock - upkeep.lifestock - estate.lifestock
  const lifestockDaysLeft =
    lifestockPerDay <= 0
      ? Infinity
      : Math.max(0, Math.floor(Math.max(0, manager.lifestock) / lifestockPerDay))
  const foodGoldPerDay = Math.max(0, lifestockPerDay) * LIFESTOCK_PRICE

  const lines: LedgerLine[] = []

  if (estate.def.lifestock > 0) {
    const per = estate.goldPerUnit.toFixed(1)
    lines.push({
      key: 'estate',
      label: estate.def.name,
      gold: estate.gold,
      note: `每日出产 ${estate.lifestock} 生活用品（合 ${per} 金币/份，应急采购要 ${LIFESTOCK_PRICE}）`,
      notes: [{ key: 'estateYield', params: { n: estate.lifestock, per, price: LIFESTOCK_PRICE } }],
    })
  }

  // 设施逐条列出来 —— 「维护费 −60」不告诉玩家该拆哪一间
  for (const l of upkeep.lines) {
    if (l.gold === 0) continue
    const notes: string[] = []
    const parts: LedgerNote[] = []
    if (l.lifestock !== 0) {
      notes.push(`另耗 ${-l.lifestock} 生活用品`)
      parts.push({ key: 'facLifestock', params: { n: -l.lifestock } })
    }
    if (l.influence !== 0) {
      notes.push(`另产 ${l.influence} 影响力`)
      parts.push({ key: 'facInfluence', params: { n: l.influence } })
    }
    lines.push({
      key: `fac:${l.key}`,
      label: l.name,
      gold: l.gold,
      note: notes.length > 0 ? notes.join(' · ') : undefined,
      notes: parts.length > 0 ? parts : undefined,
    })
  }

  // 口粮只在仓已经空了的时候才是一笔**金币**支出。
  // 仓里还有货的时候它花的是存货，列成金币支出会重复记账。
  if (foodGoldPerDay > 0) {
    lines.push({
      key: 'food',
      label: '口粮采购',
      gold: lifestockDaysLeft > 0 ? 0 : -foodGoldPerDay,
      note:
        lifestockDaysLeft > 0
          ? `仓里还够 ${lifestockDaysLeft} 天，之后每日 −${foodGoldPerDay}`
          : `每日 ${lifestockPerDay} 份 × ${LIFESTOCK_PRICE} 金币`,
      notes: [
        lifestockDaysLeft > 0
          ? { key: 'foodStocked', params: { days: lifestockDaysLeft, n: foodGoldPerDay } }
          : { key: 'foodBuying', params: { n: lifestockPerDay, price: LIFESTOCK_PRICE } },
      ],
    })
  }

  if (debt && debt.amount > 0) {
    const interest = Math.round(debt.amount * LOAN.dailyRate)
    const amount = debt.amount.toLocaleString()
    const rate = Math.round(LOAN.dailyRate * 100)
    lines.push({
      key: 'interest',
      label: '高利贷利息',
      gold: -interest,
      note: `欠 ${amount} × 日息 ${rate}%`,
      notes: [{ key: 'interest', params: { amount, rate } }],
    })
  }

  lines.sort((a, b) => a.gold - b.gold)

  const dailyNet = lines.reduce((s, l) => s + l.gold, 0)

  // 今日赛程还没打的那些能带来多少。给区间不给单一数字 ——
  // 赛事奖金本来就是区间，报一个平均数会让玩家以为那是保证。
  let goldMin = 0
  let goldMax = 0
  const byTier = new Map<MatchTier, number>()
  for (const m of input.openMatches) {
    const def = TOURNAMENTS[m.tier]
    goldMin += def.goldWinMin
    goldMax += def.goldWinMax
    byTier.set(m.tier, (byTier.get(m.tier) ?? 0) + 1)
  }

  return {
    gold: manager.gold,
    lines,
    dailyNet,
    lifestockPerDay,
    lifestockDaysLeft: Number.isFinite(lifestockDaysLeft) ? lifestockDaysLeft : Infinity,
    foodGoldPerDay,
    matches: {
      count: input.openMatches.length,
      goldMin,
      goldMax,
      breakdown: [...byTier].map(([tier, count]) => ({
        tier,
        label: TOURNAMENTS[tier].label,
        count,
      })),
    },
    daysToBroke: daysToBroke(
      manager.gold,
      manager.lifestock,
      lifestockPerDay,
      dailyNet,
      foodGoldPerDay,
    ),
    debt:
      debt && debt.amount > 0
        ? {
            amount: debt.amount,
            dailyInterest: Math.round(debt.amount * LOAN.dailyRate),
            daysLeft: Math.max(0, debt.dueDay - manager.dayIndex),
            dueTotal: Math.round(
              debt.amount *
                Math.pow(1 + LOAN.dailyRate, Math.max(0, debt.dueDay - manager.dayIndex)),
            ),
          }
        : undefined,
  }
}

/**
 * 金库还能撑几天。
 *
 * 不能只用 `gold / -dailyNet` —— 因为仓里的存货一旦见底，**支出会跳一档**
 * （口粮从吃存货变成花金币）。所以是逐日推演，不是一次除法。
 * 一次除法会给出一个乐观得离谱的数字，而这个数字正是玩家用来决定要不要扩建的。
 */
function daysToBroke(
  gold: number,
  lifestock: number,
  lifestockPerDay: number,
  dailyNet: number,
  foodGoldPerDay: number,
): number | null {
  // 存货见底之后的每日净额才是长期速度
  const eventualNet = dailyNet - (lifestock > 0 && lifestockPerDay > 0 ? foodGoldPerDay : 0)
  if (eventualNet >= 0) return null

  let g = gold
  let ls = lifestock
  for (let d = 1; d <= 365; d++) {
    ls -= lifestockPerDay
    g += dailyNet
    if (ls < 0) {
      g -= -ls * LIFESTOCK_PRICE
      ls = 0
    }
    if (g < 0) return d
  }
  return null
}
