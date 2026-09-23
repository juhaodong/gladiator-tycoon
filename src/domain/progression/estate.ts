// 庄园的读法与扩建。结构照抄 roster.ts 的宿舍档位 —— 同样是「独立于七格的扩建」。

import { ESTATE_TIERS, type EstateTier } from '../../data/estate'
import { LIFESTOCK_PRICE } from '../../data/debt'

import type { LudusIssue } from './roster'

/** 当前档位的定义。越界一律夹回合法范围（老存档 / 脏数据都走这条）。 */
export function estateAt(tier: number | undefined): EstateTier {
  const i = Math.max(0, Math.min(tier ?? 0, ESTATE_TIERS.length - 1))
  return ESTATE_TIERS[i]
}

export interface EstateState {
  tier: number
  def: EstateTier
  /** 下一档；已到顶则 undefined */
  next?: EstateTier
  /** 每日净产出生活用品 */
  lifestock: number
  /** 每日金币开销（负数） */
  gold: number
  /**
   * 产出的每一份折合多少金币。拿来和应急采购的 LIFESTOCK_PRICE 比 ——
   * 界面上要让玩家看见「自己种比临时买便宜多少」，否则他不知道为什么该建。
   */
  goldPerUnit: number
}

export function estateState(tier: number | undefined): EstateState {
  const i = Math.max(0, Math.min(tier ?? 0, ESTATE_TIERS.length - 1))
  const def = ESTATE_TIERS[i]
  return {
    tier: i,
    def,
    next: ESTATE_TIERS[i + 1],
    lifestock: def.lifestock,
    gold: def.gold,
    goldPerUnit: def.lifestock > 0 ? -def.gold / def.lifestock : 0,
  }
}

export interface EstateQuote {
  ok: boolean
  /** 下一档；已到顶则 undefined */
  next?: EstateTier
  cost: number
  /** 差多少钱；够则 0 */
  short: number
  reason?: string
  /** reason 的结构化版本 */
  issue?: LudusIssue
  /**
   * 建成之后每天能省下多少金币 —— 按「否则要按应急价买这么多」算。
   * 这是玩家决定要不要投的那个数。
   */
  savesPerDay: number
  /** 几天回本；省不下钱则 undefined */
  paybackDays?: number
}

export function quoteEstate(tier: number | undefined, gold: number): EstateQuote {
  const st = estateState(tier)
  if (!st.next) {
    return {
      ok: false,
      cost: 0,
      short: 0,
      reason: '田产已经到顶了。',
      issue: { code: 'estate.maxed' },
      savesPerDay: 0,
    }
  }
  const gained = st.next.lifestock - st.def.lifestock
  const extraGold = st.next.gold - st.def.gold
  const savesPerDay = gained * LIFESTOCK_PRICE + extraGold
  const short = Math.max(0, st.next.cost - gold)
  return {
    ok: short === 0,
    next: st.next,
    cost: st.next.cost,
    short,
    reason: short > 0 ? `还差 ${short} 金币` : undefined,
    issue: short > 0 ? { code: 'estate.short', params: { short } } : undefined,
    savesPerDay,
    paybackDays: savesPerDay > 0 ? Math.ceil(st.next.cost / savesPerDay) : undefined,
  }
}

/** 升一档。调用方先用 quoteEstate 判断；这里不做校验，只算结果。 */
export function upgradedEstate(tier: number | undefined): number {
  const st = estateState(tier)
  return st.next ? st.tier + 1 : st.tier
}
