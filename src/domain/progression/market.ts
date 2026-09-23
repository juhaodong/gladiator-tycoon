// 奴隶市场的存货。
//
// 和赛程（schedule.ts）一样：**不落库，由 (ownerId, dayIndex) 推导。**
// 同一天刷新一百次得是同一批人，看两周之后的摊子也不用花任何存储。
// 存档里只记「今天买走了哪几个」，收工时清空。
//
// 这就是为什么 generateFighter 要能指定 id —— 默认的 randomUUID 不确定，
// 同一批人每次渲染都换一套 id，「已买」就永远对不上号。

import { MARKET, MARKET_PRICE } from '../../data/market'
import type { RareType } from '../../data/rares'
import { generateFighter } from '../fighter/generate'
import type { Fighter } from '../../models/Fighter'
import { Rng, hashSeed } from '../rng'
import type { LudusIssue } from './roster'

export interface MarketSlot {
  /** 稳定 id。买下之后这也是这名斗士在名册里的 id —— dayIndex 单调递增，不会撞。 */
  id: string
  fighter: Fighter
  price: number
}

/** 明码标价。按稀有度查表，与 fighter.value（卖出去能拿回多少）不是同一个刻度。 */
export function marketPrice(rare: RareType): number {
  return MARKET_PRICE[rare]
}

/** 今日摊上有谁。纯函数 —— 同样的 (ownerId, dayIndex) 永远得到同一批人。 */
export function marketStock(ownerId: string, dayIndex: number): MarketSlot[] {
  const total = MARKET.rareWeights.reduce((s, w) => s + w.weight, 0)
  return Array.from({ length: MARKET.stockSize }, (_, i) => {
    // 每个摊位一个独立种子。共用一个 rng 的话，插一个摊位就会把后面全打乱。
    const rng = new Rng(hashSeed(`market:${ownerId}:${dayIndex}:${i}`))
    let roll = rng.int(1, total)
    let rare: RareType = MARKET.rareWeights[0].type
    for (const w of MARKET.rareWeights) {
      if (roll <= w.weight) {
        rare = w.type
        break
      }
      roll -= w.weight
    }
    const id = `mkt:${ownerId}:${dayIndex}:${i}`
    return {
      id,
      fighter: generateFighter(rng, { rare, id, recruitedAt: dayIndex }),
      price: marketPrice(rare),
    }
  })
}

export interface BuyCheck {
  ok: boolean
  /** 买不了的原因，逐条列给玩家看 —— 只说「不能买」等于什么也没说 */
  reasons: readonly string[]
  /** reasons 的结构化版本，一一对应 */
  issues: readonly LudusIssue[]
}

/** 买得起吗、有床吗、是不是已经被自己买走了。 */
export function checkBuy(input: {
  slot: MarketSlot
  gold: number
  freeBeds: number
  boughtIds: readonly string[]
}): BuyCheck {
  const reasons: string[] = []
  const issues: LudusIssue[] = []
  if (input.boughtIds.includes(input.slot.id)) {
    reasons.push('这个人今天已经被你买走了')
    issues.push({ code: 'market.bought' })
  }
  if (input.gold < input.slot.price) {
    const short = input.slot.price - input.gold
    reasons.push(`还差 ${short} 金币`)
    issues.push({ code: 'market.short', params: { short } })
  }
  if (input.freeBeds <= 0) {
    reasons.push('宿舍没有空床了')
    issues.push({ code: 'market.noBed' })
  }
  return { ok: reasons.length === 0, reasons, issues }
}
