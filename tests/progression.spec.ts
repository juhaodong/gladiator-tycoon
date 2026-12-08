// 进阶系统回归：赛事结算、声望→社会地位、日推进。
// 平衡基线见 docs/06-progression.md §7「进阶曲线总览」与 docs/05 §5「经济闭环」。

import { describe, expect, it } from 'vitest'

import { GAME_CONSTANTS } from '../src/data/constants'
import { PRESTIGE_PENALTY } from '../src/data/progression'
import { TOURNAMENTS } from '../src/data/tournaments'
import {
  advanceDay,
  applySettlement,
  prestigeToNextStatus,
  settleBattle,
  socialStatusFor,
} from '../src/domain/progression'
import { generateFighter } from '../src/domain/fighter/generate'
import { Rng } from '../src/domain/rng'
import type { Fighter } from '../src/models/Fighter'
import type { Manager } from '../src/models/Manager'

function manager(patch: Partial<Manager> = {}): Manager {
  return {
    name: '测试经理',
    age: 28,
    gold: GAME_CONSTANTS.STARTING_GOLD,
    lifestock: GAME_CONSTANTS.STARTING_LIFESTOCK,
    prestige: 0,
    influence: GAME_CONSTANTS.STARTING_INFLUENCE,
    audience: GAME_CONSTANTS.STARTING_AUDIENCE,
    socialStatus: 1,
    dayIndex: 1,
    ...patch,
  }
}

/**
 * advanceDay 现在收一个对象；测试里统一走这个小工具。
 * seed 1 的第一次 next() 高于 DAILY_EVENT_CHANCE —— 这些用例要的是「平静的一天」，
 * 随机事件本身在 events.spec.ts 里单独测。
 */
function day(m: Manager, fs: readonly Fighter[]) {
  const rng = new Rng(1)
  return { manager: m, fighters: fs, rng, spawnFighter: () => generateFighter(new Rng(2)) }
}

function roster(n: number, patch: Partial<Fighter> = {}): Fighter[] {
  const rng = new Rng(42)
  return Array.from({ length: n }, () => ({ ...generateFighter(rng), ...patch }))
}

describe('赛事结算', () => {
  it('1v1 胜出的奖金落在 docs/06 §3.1 的小赛区间内', () => {
    const daily = TOURNAMENTS.daily
    for (let seed = 1; seed <= 200; seed++) {
      const s = settleBattle({
        tier: 'daily',
        winner: 'blue',
        blueCount: 1,
        blueDeaths: 0,
        blueSurrenders: 0,
        rng: new Rng(seed),
      })
      expect(s.gold).toBeGreaterThanOrEqual(daily.goldWinMin)
      expect(s.gold).toBeLessThanOrEqual(daily.goldWinMax)
      expect(s.prestige).toBe(daily.prestigeWin)
    }
  })

  it('档次越高奖金越高 —— 人数不影响奖金，档次才影响', () => {
    const args = { winner: 'blue' as const, blueDeaths: 0, blueSurrenders: 0 }
    const small = settleBattle({ ...args, tier: 'daily', blueCount: 1, rng: new Rng(7) })
    const big = settleBattle({ ...args, tier: 'monthly', blueCount: 3, rng: new Rng(7) })
    expect(big.gold).toBeGreaterThan(small.gold)
    expect(big.prestige).toBeGreaterThan(small.prestige)

    // 同一档次，派几个人奖金区间不变
    const solo = settleBattle({ ...args, tier: 'daily', blueCount: 1, rng: new Rng(7) })
    const squad = settleBattle({ ...args, tier: 'daily', blueCount: 5, rng: new Rng(7) })
    expect(squad.gold).toBe(solo.gold)
  })

  it('败北不给钱也不掉声望 —— docs/06 §1「任何赛事失败 0（不掉）」', () => {
    const s = settleBattle({
      tier: 'daily',
      winner: 'red',
      blueCount: 1,
      blueDeaths: 0,
      blueSurrenders: 0,
      rng: new Rng(3),
    })
    expect(s.gold).toBe(0)
    expect(s.prestige).toBe(0)
  })

  it('投降与阵亡各自扣声望', () => {
    const s = settleBattle({
      tier: 'daily',
      winner: 'red',
      blueCount: 3,
      blueDeaths: 1,
      blueSurrenders: 2,
      rng: new Rng(3),
    })
    expect(s.prestige).toBe(PRESTIGE_PENALTY.surrender * 2 + PRESTIGE_PENALTY.death)
  })

  it('声望不会被扣成负数', () => {
    const s = settleBattle({
      tier: 'daily',
      winner: 'red',
      blueCount: 1,
      blueDeaths: 1,
      blueSurrenders: 1,
      rng: new Rng(3),
    })
    const { manager: after } = applySettlement(manager({ prestige: 2 }), s)
    expect(after.prestige).toBe(0)
  })

  it('结算会把社会地位一起顶上去', () => {
    const s = settleBattle({
      tier: 'daily',
      winner: 'blue',
      blueCount: 1,
      blueDeaths: 0,
      blueSurrenders: 0,
      rng: new Rng(11),
    })
    const { manager: after, statusUp } = applySettlement(manager({ prestige: 98 }), s)
    expect(after.prestige).toBe(98 + TOURNAMENTS.daily.prestigeWin)
    expect(after.socialStatus).toBe(2)
    expect(statusUp).toBe(2)
  })

  it('同一场战斗的奖金可复现', () => {
    const args = {
      tier: 'daily' as const,
      winner: 'blue' as const,
      blueCount: 3,
      blueDeaths: 0,
      blueSurrenders: 0,
    }
    const a = settleBattle({ ...args, rng: new Rng(9001) })
    const b = settleBattle({ ...args, rng: new Rng(9001) })
    expect(a.gold).toBe(b.gold)
  })
})

describe('声望 → 社会地位', () => {
  it('照 docs/05 §1 的门槛表分级', () => {
    expect(socialStatusFor(0)).toBe(1)
    expect(socialStatusFor(99)).toBe(1)
    expect(socialStatusFor(100)).toBe(2)
    expect(socialStatusFor(799)).toBe(3)
    expect(socialStatusFor(800)).toBe(4)
    expect(socialStatusFor(100000)).toBe(10)
    expect(socialStatusFor(999999)).toBe(10)
  })

  it('顶格后没有"下一级"', () => {
    expect(prestigeToNextStatus(0)).toBe(100)
    expect(prestigeToNextStatus(100000)).toBeNull()
  })
})

describe('日推进', () => {
  it('推进日序号、涨影响力、按人头扣生活用品', () => {
    const fighters = roster(4)
    const { manager: m, report } = advanceDay(day(manager(), fighters))
    expect(m.dayIndex).toBe(2)
    expect(m.influence).toBe(
      GAME_CONSTANTS.STARTING_INFLUENCE + GAME_CONSTANTS.INFLUENCE_DAILY_GAIN,
    )
    expect(report.lifestockCost).toBe(4 * GAME_CONSTANTS.LIFESTOCK_COST_PER_FIGHTER_DAY)
    expect(m.lifestock).toBe(
      GAME_CONSTANTS.STARTING_LIFESTOCK - 4 * GAME_CONSTANTS.LIFESTOCK_COST_PER_FIGHTER_DAY,
    )
  })

  it('伤员静养 3 天后归队', () => {
    let fighters: readonly Fighter[] = roster(1, { status: 'injured', injuryDaysLeft: 3 })
    let m = manager()

    for (let i = 0; i < 2; i++) {
      const out = advanceDay(day(m, fighters))
      m = out.manager
      fighters = out.fighters
      expect(fighters[0].status).toBe('injured')
      expect(out.report.stillInjured).toBe(1)
    }

    const out = advanceDay(day(m, fighters))
    expect(out.fighters[0].status).toBe('healthy')
    expect(out.fighters[0].injuryDaysLeft).toBeUndefined()
    expect(out.report.recovered).toHaveLength(1)
    expect(out.report.stillInjured).toBe(0)
  })

  it('退役斗士不吃喝', () => {
    const fighters = [...roster(2), ...roster(3, { status: 'retired' })]
    const { report } = advanceDay(day(manager(), fighters))
    expect(report.lifestockCost).toBe(2 * GAME_CONSTANTS.LIFESTOCK_COST_PER_FIGHTER_DAY)
  })

  it('生活用品见底会在简报里报警', () => {
    const { report } = advanceDay(day(manager({ lifestock: 1 }), roster(3)))
    expect(report.lifestockEmpty).toBe(true)
  })

  it('日推进不改声望，但会重算社会地位', () => {
    const { manager: m } = advanceDay(day(manager({ prestige: 400, socialStatus: 1 }), []))
    expect(m.prestige).toBe(400)
    expect(m.socialStatus).toBe(3)
  })
})

describe('经济平衡：默认打法 day 7 不破产', () => {
  // docs/05 §5：「玩家在 dayIndex 7 时有 ≥ 500 gold 余量且 ≥ 3 个可出战斗士」
  it('开局 5000 g、招 3 人、每天赢一场小赛 —— 第 7 日现金流为正', () => {
    let m = manager()
    let fighters: readonly Fighter[] = []

    // Day 1：招 3 只
    for (const f of roster(3)) {
      fighters = [...fighters, f]
      m = { ...m, gold: m.gold - GAME_CONSTANTS.RECRUIT_COST }
    }

    // Day 1-7：每天赢一场 1v1 小赛，然后收工
    for (let d = 1; d <= 7; d++) {
      const s = settleBattle({
        tier: 'daily',
        winner: 'blue',
        blueCount: 1,
        blueDeaths: 0,
        blueSurrenders: 0,
        rng: new Rng(d),
      })
      m = applySettlement(m, s).manager
      const out = advanceDay(day(m, fighters))
      m = out.manager
      fighters = out.fighters
    }

    expect(m.gold).toBeGreaterThanOrEqual(500)
    expect(m.lifestock).toBeGreaterThan(0)
    expect(fighters.filter((f) => f.status === 'healthy')).toHaveLength(3)
    expect(m.dayIndex).toBe(8)
  })
})
