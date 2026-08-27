// 奴隶市场。和赛程一样，存货**不落库**，由 (ownerId, dayIndex) 推导 ——
// 所以「同一天永远是同一批人」是这里最要紧的一条不变量。

import { describe, expect, it } from 'vitest'

import { GAME_CONSTANTS } from '../src/data/constants'
import { MARKET, MARKET_PRICE } from '../src/data/market'
import { RARES, type RareType } from '../src/data/rares'
import { checkBuy, marketPrice, marketStock } from '../src/domain/progression'

const OWNER = 'owner-abc'

describe('存货是推导出来的', () => {
  it('同一天刷一百次都是同一批人', () => {
    const a = marketStock(OWNER, 12)
    const b = marketStock(OWNER, 12)
    expect(b.map((s) => s.id)).toEqual(a.map((s) => s.id))
    expect(b.map((s) => s.fighter.name)).toEqual(a.map((s) => s.fighter.name))
    expect(b.map((s) => s.fighter.properties)).toEqual(a.map((s) => s.fighter.properties))
    expect(b.map((s) => s.price)).toEqual(a.map((s) => s.price))
  })

  it('斗士 id 也得钉死 —— 默认的 randomUUID 会让「已买」永远对不上号', () => {
    const a = marketStock(OWNER, 12)
    const b = marketStock(OWNER, 12)
    expect(b.map((s) => s.fighter.id)).toEqual(a.map((s) => s.fighter.id))
    expect(a[0].fighter.id).toBe(a[0].id)
  })

  it('换一天就换一批', () => {
    const a = marketStock(OWNER, 12)
    const b = marketStock(OWNER, 13)
    expect(b.map((s) => s.id)).not.toEqual(a.map((s) => s.id))
  })

  it('换个玩家也换一批 —— 两个人的摊子不该长一样', () => {
    const a = marketStock('owner-a', 12)
    const b = marketStock('owner-b', 12)
    expect(b.map((s) => s.fighter.name)).not.toEqual(a.map((s) => s.fighter.name))
  })

  it('摊位 id 跨天不重复 —— 买过的人会带着这个 id 进名册', () => {
    const ids = new Set<string>()
    for (let d = 1; d <= 60; d++) {
      for (const s of marketStock(OWNER, d)) {
        expect(ids.has(s.id)).toBe(false)
        ids.add(s.id)
      }
    }
    expect(ids.size).toBe(60 * MARKET.stockSize)
  })

  it('每天摆满 stockSize 个', () => {
    expect(marketStock(OWNER, 5)).toHaveLength(MARKET.stockSize)
  })
})

describe('标价', () => {
  it('每个稀有度都有价，价随稀有度递增', () => {
    const prices = RARES.map((r) => MARKET_PRICE[r.type])
    expect(prices.every((p) => p > 0)).toBe(true)
    for (let i = 1; i < prices.length; i++) expect(prices[i]).toBeGreaterThan(prices[i - 1])
  })

  it('摊位的价钱就是查表价', () => {
    for (const s of marketStock(OWNER, 7)) {
      expect(s.price).toBe(marketPrice(s.fighter.rare))
    }
  })

  it('盲抽的期望值高于摊位均价 —— 市场卖的是确定性，不是战力', () => {
    // 盲抽实际分布 ≈ 50.8 / 32.8 / 11.5 / 4.9（docs/07 §2）
    const blindOdds: Record<RareType, number> = {
      普通: 0.508,
      优秀: 0.328,
      天才: 0.115,
      众神化身: 0.049,
    }
    const ev = RARES.reduce((s, r) => s + blindOdds[r.type] * MARKET_PRICE[r.type], 0)
    // 花 300 抽到的东西，按摊位行情值这么多 —— 平均而言盲抽是划算的那一边。
    // 如果哪天这条不成立了，盲抽就变成纯粹的劣势选项，那 300 金币的按钮该删掉。
    expect(ev).toBeGreaterThan(GAME_CONSTANTS.RECRUIT_COST)
  })

  it('最差的货比盲抽还便宜 —— 你已经知道他是个废物了', () => {
    expect(MARKET_PRICE['普通']).toBeLessThan(GAME_CONSTANTS.RECRUIT_COST)
  })
})

describe('稀有度分布', () => {
  it('权重表覆盖全部四档', () => {
    expect(MARKET.rareWeights.map((w) => w.type).sort()).toEqual(RARES.map((r) => r.type).sort())
  })

  it('摊上确实比盲抽更容易见到天才，但众神化身仍是稀客', () => {
    const seen: Record<string, number> = {}
    for (let d = 1; d <= 500; d++) {
      for (const s of marketStock(OWNER, d)) {
        seen[s.fighter.rare] = (seen[s.fighter.rare] ?? 0) + 1
      }
    }
    const n = 500 * MARKET.stockSize
    expect(seen['天才'] / n).toBeGreaterThan(0.115) // 高于盲抽
    expect(seen['众神化身'] / n).toBeLessThan(0.09) // 但没有泛滥
  })
})

describe('买之前的闸', () => {
  const slot = marketStock(OWNER, 3)[0]

  it('钱够、有床、没买过 —— 放行', () => {
    const r = checkBuy({ slot, gold: 99999, freeBeds: 2, boughtIds: [] })
    expect(r.ok).toBe(true)
  })

  it('钱不够要说差多少，不能只说「不行」', () => {
    const r = checkBuy({ slot, gold: 0, freeBeds: 2, boughtIds: [] })
    expect(r.ok).toBe(false)
    expect(r.reasons.join()).toContain(String(slot.price))
  })

  it('没床就买不了', () => {
    const r = checkBuy({ slot, gold: 99999, freeBeds: 0, boughtIds: [] })
    expect(r.ok).toBe(false)
    expect(r.reasons.join()).toContain('床')
  })

  it('同一天同一个人不能买两遍', () => {
    const r = checkBuy({ slot, gold: 99999, freeBeds: 2, boughtIds: [slot.id] })
    expect(r.ok).toBe(false)
  })

  it('几条都不满足就几条都列出来', () => {
    const r = checkBuy({ slot, gold: 0, freeBeds: 0, boughtIds: [slot.id] })
    expect(r.reasons).toHaveLength(3)
  })
})
