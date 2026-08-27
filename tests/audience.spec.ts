// 观众系统回归：到场估算 + 看台情绪。
// 数值基线见 docs/05-arena-management.md §2.4 与 docs/07-data-tables.md §14。

import { describe, expect, it } from 'vitest'

import { AUDIENCE, TIER_AUDIENCE, getTicketPrice } from '../src/data/audience'
import { estimateAttendance, seatsFor } from '../src/domain/audience/attendance'
import { runCrowd } from '../src/domain/audience/crowd'
import { generateFighter } from '../src/domain/fighter/generate'
import { Rng } from '../src/domain/rng'
import type { BattleEvent } from '../src/models/Battle'

const standard = getTicketPrice('standard')

function roster(n: number, seed = 7) {
  const rng = new Rng(seed)
  return Array.from({ length: n }, () => generateFighter(rng))
}

const baseInput = {
  fanbase: 100,
  satisfaction: AUDIENCE.DEFAULT_SATISFACTION,
  seats: seatsFor(200), // 竞技场 L1 的观众上限
  hype: TIER_AUDIENCE.daily.hype,
  ticket: standard,
  hosted: true,
  roster: roster(2),
  seed: 4242,
}

describe('到场观众估算', () => {
  it('同一场比赛（同 seed / 同阵容）永远得到同一个人数', () => {
    expect(estimateAttendance(baseInput).attendance).toBe(estimateAttendance(baseInput).attendance)
  })

  it('观众盘越大、档次越高，来的人越多', () => {
    const small = estimateAttendance(baseInput)
    expect(estimateAttendance({ ...baseInput, fanbase: 400 }).attendance).toBeGreaterThan(
      small.attendance,
    )
    expect(
      estimateAttendance({ ...baseInput, hype: TIER_AUDIENCE.monthly.hype }).attendance,
    ).toBeGreaterThan(small.attendance)
  })

  it('便宜票来的人比贵族票多', () => {
    const cheap = estimateAttendance({ ...baseInput, ticket: getTicketPrice('cheap') })
    const premium = estimateAttendance({ ...baseInput, ticket: getTicketPrice('premium') })
    expect(cheap.attendance).toBeGreaterThan(premium.attendance)
  })

  it('客场到场打折 —— 看台不是你的', () => {
    expect(estimateAttendance({ ...baseInput, hosted: false }).attendance).toBeLessThan(
      estimateAttendance(baseInput).attendance,
    )
  })

  it('永远不会超过座位数（座位由竞技场等级决定）', () => {
    const packed = estimateAttendance({
      ...baseInput,
      fanbase: 100000,
      hype: TIER_AUDIENCE.invitational.hype,
      satisfaction: 100,
    })
    expect(packed.attendance).toBeLessThanOrEqual(packed.seats)
    expect(packed.soldOut).toBe(true)
  })

  it('竞技场升级 → 席位变多', () => {
    expect(seatsFor(1000)).toBeGreaterThan(seatsFor(200))
  })
})

// ---- 看台情绪 ----

const twoFighters = roster(2, 99)
const [alice, bob] = twoFighters

function ev(e: BattleEvent): BattleEvent {
  return e
}

function crowdOf(events: readonly BattleEvent[], startMood = 45) {
  return runCrowd({ events, roster: twoFighters, seed: 1234, startMood })
}

describe('看台情绪', () => {
  it('见血 = 气氛上涨，死人涨得最凶', () => {
    const quiet = crowdOf([
      ev({ type: 'turn-begin', turn: 1, round: 1, fighterId: alice.id, side: 'blue' }),
      ev({ type: 'attack-miss', attackerId: alice.id, targetId: bob.id }),
    ])
    const bloody = crowdOf([
      ev({ type: 'turn-begin', turn: 1, round: 1, fighterId: alice.id, side: 'blue' }),
      ev({ type: 'damage', attackerId: alice.id, targetId: bob.id, amount: 80, remainingHp: 40 }),
      ev({ type: 'death', fighterId: bob.id }),
    ])
    expect(bloody.mood).toBeGreaterThan(quiet.mood)
    expect(bloody.reactions.length).toBeGreaterThan(0)
  })

  it('只挪步不接战会被喝倒彩，气氛掉下去', () => {
    const events: BattleEvent[] = []
    for (let i = 0; i < 12; i++) {
      events.push(ev({ type: 'turn-begin', turn: i, round: 1, fighterId: alice.id, side: 'blue' }))
      events.push(ev({ type: 'move', fighterId: alice.id, from: [0, 0], to: [1, 0], cost: 2 }))
    }
    expect(crowdOf(events).mood).toBeLessThan(20)
  })

  it('前缀稳定：直播中算到一半的结果 = 整场算完后的前半段', () => {
    const events: BattleEvent[] = [
      ev({ type: 'turn-begin', turn: 1, round: 1, fighterId: alice.id, side: 'blue' }),
      ev({ type: 'damage', attackerId: alice.id, targetId: bob.id, amount: 60, remainingHp: 100 }),
      ev({ type: 'skill-trigger', fighterId: alice.id, skillName: '连击', text: '连击！' }),
      ev({ type: 'dodge', attackerId: bob.id, targetId: alice.id, dodgeChance: 0.3, roll: 0.1 }),
      ev({ type: 'death', fighterId: bob.id }),
    ]
    const full = crowdOf(events)
    const prefix = crowdOf(events.slice(0, 3))
    expect(prefix.moodAt).toEqual(full.moodAt.slice(0, 3))
    expect(prefix.reactions).toEqual(full.reactions.filter((r) => r.index < 3))
  })

  it('精彩度落在 0-100，且血战高于枯燥战', () => {
    const boring = crowdOf(
      Array.from({ length: 10 }, () => ev({ type: 'rest', fighterId: alice.id, gained: 5 })),
    )
    const bloody = crowdOf(
      Array.from({ length: 10 }, () =>
        ev({
          type: 'damage',
          attackerId: alice.id,
          targetId: bob.id,
          amount: 50,
          remainingHp: 100,
        }),
      ),
    )
    for (const c of [boring, bloody]) {
      expect(c.excitement).toBeGreaterThanOrEqual(0)
      expect(c.excitement).toBeLessThanOrEqual(100)
    }
    expect(bloody.excitement).toBeGreaterThan(boring.excitement)
  })
})
