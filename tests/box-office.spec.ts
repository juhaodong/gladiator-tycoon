// 看台那一半账：门票、观众增减、口碑，以及"自办 vs 受邀"两条收入路线。
// 数值基线见 docs/05-arena-management.md §2.4.4 与 docs/06-progression.md §3.2.1。

import { describe, expect, it } from 'vitest'

import { TIER_AUDIENCE, getTicketPrice } from '../src/data/audience'
import { TOURNAMENTS } from '../src/data/tournaments'
import { applySettlement, settleBattle, type ShowInput } from '../src/domain/progression'
import { generateFighter } from '../src/domain/fighter/generate'
import { fighterPower, generateOpponents } from '../src/domain/progression'
import { Rng } from '../src/domain/rng'
import type { Manager } from '../src/models/Manager'

const standard = getTicketPrice('standard')

function show(over: Partial<ShowInput> = {}): ShowInput {
  return {
    hosted: true,
    attendance: 120,
    ticket: 'standard',
    excitement: 50,
    audience: 100,
    satisfaction: 50,
    audienceCap: 200,
    level: TIER_AUDIENCE.daily.level,
    hostCost: TIER_AUDIENCE.daily.hostCost,
    ...over,
  }
}

function settle(over: Partial<Parameters<typeof settleBattle>[0]> = {}) {
  return settleBattle({
    tier: 'daily',
    winner: 'blue',
    blueCount: 1,
    blueDeaths: 0,
    blueSurrenders: 0,
    rng: new Rng(999),
    show: show(),
    ...over,
  })
}

describe('两条收入路线', () => {
  it('自办主场：没有城邦彩头，靠门票减主办费', () => {
    const s = settle()
    expect(s.show).toBeDefined()
    expect(s.show!.ticketNet).toBeGreaterThan(0)
    expect(s.show!.grossBox).toBe(120 * standard.price)
    expect(s.show!.hostCost).toBe(TIER_AUDIENCE.daily.hostCost)
    // 彩头那一行是 0 金 —— 赏金本来就是你自己出的
    expect(s.lines[0].gold).toBe(0)
    expect(s.gold).toBe(s.show!.ticketNet - s.show!.hostCost)
    expect(s.gold).toBeGreaterThan(0)
  })

  it('受邀客场：拿档次彩头，没有门票也不付主办费', () => {
    const s = settle({ show: show({ hosted: false }) })
    expect(s.show!.ticketNet).toBe(0)
    expect(s.show!.grossBox).toBe(0)
    expect(s.show!.hostCost).toBe(0)
    expect(s.gold).toBeGreaterThanOrEqual(TOURNAMENTS.daily.goldWinMin)
  })

  it('自办输了照样付主办费 —— 办砸了是要亏钱的', () => {
    const s = settle({ winner: 'red', show: show({ attendance: 5, excitement: 5 }) })
    expect(s.show!.hostCost).toBe(TIER_AUDIENCE.daily.hostCost)
    expect(s.gold).toBeLessThan(0)
  })

  it('不传 show 就只结算彩头与声望（老调用方不受影响）', () => {
    const s = settle({ show: undefined })
    expect(s.show).toBeUndefined()
    expect(s.gold).toBeGreaterThanOrEqual(TOURNAMENTS.daily.goldWinMin)
  })
})

describe('观众与口碑', () => {
  it('打得好看涨口碑，打得难看掉口碑', () => {
    expect(settle({ show: show({ excitement: 90 }) }).show!.satisfaction).toBeGreaterThan(50)
    expect(settle({ show: show({ excitement: 10 }) }).show!.satisfaction).toBeLessThan(50)
  })

  it('赢了涨观众，输了掉观众', () => {
    expect(settle().show!.audienceDelta).toBeGreaterThan(0)
    expect(settle({ winner: 'red' }).show!.audienceDelta).toBeLessThan(0)
  })

  it('沙地上死人反而带来观众（罗马观众爱看血）', () => {
    const clean = settle().show!.audienceDelta
    const bloody = settle({ blueDeaths: 1 }).show!.audienceDelta
    expect(bloody).toBeGreaterThan(clean)
  })

  it('客场涨粉打折', () => {
    const home = settle().show!.audienceDelta
    const away = settle({ show: show({ hosted: false }) }).show!.audienceDelta
    expect(away).toBeLessThan(home)
  })

  it('观众盘不会超过竞技场等级给的上限', () => {
    const s = settle({ show: show({ audience: 200, audienceCap: 200, excitement: 95 }) })
    expect(s.show!.audienceAfter).toBeLessThanOrEqual(200)
  })

  it('结算落到经理面板：金币 / 观众 / 口碑一起更新', () => {
    const s = settle()
    const m: Manager = {
      name: '测试经理',
      age: 28,
      gold: 1000,
      lifestock: 500,
      prestige: 0,
      influence: 50,
      audience: 100,
      satisfaction: 50,
      socialStatus: 1,
      dayIndex: 1,
    }
    const applied = applySettlement(m, s)
    expect(applied.manager.gold).toBe(1000 + s.gold)
    expect(applied.manager.audience).toBe(s.show!.audienceAfter)
    expect(applied.manager.satisfaction).toBe(s.show!.satisfaction)
  })
})

describe('对手匹配', () => {
  it('人数正确，人均战力贴着目标（填上 tournaments.ts 留的坑）', () => {
    const rng = new Rng(5)
    const mine = [generateFighter(rng), generateFighter(rng), generateFighter(rng)]
    const target = mine.reduce((a, f) => a + fighterPower(f), 0) / mine.length
    const mult = TOURNAMENTS.monthly.opponentPower

    const foes = generateOpponents({ seed: 777, count: 3, targetPower: target, powerMult: mult })
    expect(foes).toHaveLength(3)
    const avgFoe = foes.reduce((a, f) => a + fighterPower(f), 0) / foes.length
    expect(avgFoe).toBeGreaterThan(target * mult * 0.7)
    expect(avgFoe).toBeLessThan(target * mult * 1.3)
  })

  it('高档次的对手比小赛的更强', () => {
    expect(TOURNAMENTS.invitational.opponentPower).toBeGreaterThan(TOURNAMENTS.daily.opponentPower)
  })
})
