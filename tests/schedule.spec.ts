// 赛程日历与随机事件回归。docs/06-progression.md §3 / §5。

import { describe, expect, it } from 'vitest'

import { DAILY_EVENTS, EVENT_EFFECTS } from '../src/data/events'
import { DAILY_MATCH_COUNT, SEASON_DAYS, TOURNAMENTS } from '../src/data/tournaments'
import { generateFighter } from '../src/domain/fighter/generate'
import {
  advanceDay,
  checkEligibility,
  generateDaySchedule,
  rollDailyEvent,
  seasonDay,
  seasonOf,
  upcomingCalendar,
} from '../src/domain/progression'
import { Rng } from '../src/domain/rng'
import type { Fighter } from '../src/models/Fighter'
import type { Manager } from '../src/models/Manager'

const OWNER = 'owner-abc'

function manager(patch: Partial<Manager> = {}): Manager {
  return {
    name: '测试经理',
    age: 28,
    gold: 5000,
    lifestock: 500,
    prestige: 0,
    influence: 50,
    audience: 100,
    socialStatus: 1,
    dayIndex: 1,
    ...patch,
  }
}

function roster(n: number, patch: Partial<Fighter> = {}): Fighter[] {
  const rng = new Rng(42)
  return Array.from({ length: n }, () => ({ ...generateFighter(rng), ...patch }))
}

describe('赛程生成', () => {
  it('同一天生成的赛程完全一致 —— 刷新页面不会换一批', () => {
    for (const d of [1, 7, 15, 25, 30, 47]) {
      expect(generateDaySchedule(OWNER, d)).toEqual(generateDaySchedule(OWNER, d))
    }
  })

  it('不同存档看到不同的小赛安排', () => {
    const a = generateDaySchedule('owner-a', 3).filter((m) => m.tier === 'daily').length
    const b = generateDaySchedule('owner-b', 3).filter((m) => m.tier === 'daily').length
    // 不保证每天都不同，但整段范围内一定出现过差异
    const diffs = Array.from({ length: 30 }, (_, i) => i + 1).filter(
      (d) => generateDaySchedule('owner-a', d).length !== generateDaySchedule('owner-b', d).length,
    )
    expect(diffs.length + Math.abs(a - b)).toBeGreaterThan(0)
  })

  it('每天都有 1-3 场无门槛小赛 —— 玩家永远有仗可打', () => {
    for (let d = 1; d <= SEASON_DAYS * 2; d++) {
      const dailies = generateDaySchedule(OWNER, d).filter((m) => m.tier === 'daily')
      expect(dailies.length).toBeGreaterThanOrEqual(DAILY_MATCH_COUNT.min)
      expect(dailies.length).toBeLessThanOrEqual(DAILY_MATCH_COUNT.max)
    }
  })

  it('周赛落在每 7 天，锦标在第 15 天，终局在赛季末', () => {
    const tiersOn = (d: number) => generateDaySchedule(OWNER, d).map((m) => m.tier)
    expect(tiersOn(7)).toContain('weekly')
    expect(tiersOn(14)).toContain('weekly')
    expect(tiersOn(15)).toContain('monthly')
    expect(tiersOn(25)).toContain('invitational')
    expect(tiersOn(SEASON_DAYS)).toContain('finale')
    expect(tiersOn(3)).not.toContain('weekly')
  })

  it('赛程按赛季循环 —— 第二赛季同样有终局赛', () => {
    expect(seasonDay(1)).toBe(1)
    expect(seasonDay(SEASON_DAYS)).toBe(SEASON_DAYS)
    expect(seasonDay(SEASON_DAYS + 1)).toBe(1)
    expect(seasonOf(1)).toBe(1)
    expect(seasonOf(SEASON_DAYS + 1)).toBe(2)
    expect(generateDaySchedule(OWNER, SEASON_DAYS * 2).map((m) => m.tier)).toContain('finale')
  })

  it('日历能往后看，且和逐日生成的结果一致', () => {
    const cal = upcomingCalendar(OWNER, 5, 10)
    expect(cal).toHaveLength(10)
    expect(cal[0].dayIndex).toBe(5)
    expect(cal[3].matches).toEqual(generateDaySchedule(OWNER, 8))
  })
})

describe('报名门槛', () => {
  const monthly = { id: 'x', tier: 'monthly' as const, def: TOURNAMENTS.monthly, dayIndex: 15 }

  it('小赛谁都能报，只要有一个能打的人', () => {
    const daily = { id: 'y', tier: 'daily' as const, def: TOURNAMENTS.daily, dayIndex: 1 }
    expect(checkEligibility(daily, manager(), roster(1), []).ok).toBe(true)
  })

  it('声望/地位不够会逐条说明原因', () => {
    const el = checkEligibility(monthly, manager(), roster(3), [])
    expect(el.ok).toBe(false)
    expect(el.reasons.some((r) => r.includes('声望'))).toBe(true)
    expect(el.reasons.some((r) => r.includes('社会地位'))).toBe(true)
  })

  it('门槛达标但人不够，仍然不能报', () => {
    const el = checkEligibility(monthly, manager({ prestige: 900, socialStatus: 4 }), roster(2), [])
    expect(el.ok).toBe(false)
    expect(el.reasons.some((r) => r.includes('需派 3 人'))).toBe(true)
  })

  it('伤员不算可用兵力', () => {
    const el = checkEligibility(
      monthly,
      manager({ prestige: 900, socialStatus: 4 }),
      [...roster(2), ...roster(3, { status: 'injured', injuryDaysLeft: 2 })],
      [],
    )
    expect(el.ok).toBe(false)
  })

  it('全部达标就能报', () => {
    const el = checkEligibility(monthly, manager({ prestige: 900, socialStatus: 4 }), roster(3), [])
    expect(el.ok).toBe(true)
    expect(el.reasons).toHaveLength(0)
  })

  it('同一场当天不能打第二遍', () => {
    const el = checkEligibility(monthly, manager({ prestige: 900, socialStatus: 4 }), roster(3), [
      'x',
    ])
    expect(el.ok).toBe(false)
    expect(el.reasons.some((r) => r.includes('已经打过'))).toBe(true)
  })
})

describe('随机事件', () => {
  const spawn = () => generateFighter(new Rng(7))

  /** 找一个能触发指定事件的 seed —— 概率低的事件靠碰。 */
  function findEvent(kind: string, fighters: readonly Fighter[], m = manager()) {
    for (let seed = 1; seed < 20000; seed++) {
      const out = rollDailyEvent({
        manager: m,
        fighters,
        rng: new Rng(seed),
        spawnFighter: spawn,
      })
      if (out.event?.kind === kind) return out
    }
    throw new Error(`没找到能触发 ${kind} 的 seed`)
  }

  it('大多数日子什么也不发生', () => {
    let fired = 0
    const fs = roster(4)
    for (let seed = 1; seed <= 1000; seed++) {
      const out = rollDailyEvent({
        manager: manager(),
        fighters: fs,
        rng: new Rng(seed),
        spawnFighter: spawn,
      })
      if (out.event) fired++
    }
    // docs §5：每天 10-20% 触发。给 ±5pp 容差。
    expect(fired / 1000).toBeGreaterThan(0.1)
    expect(fired / 1000).toBeLessThan(0.2)
  })

  it('贵族赞助真的给钱', () => {
    const out = findEvent('patron', roster(3))
    expect(out.manager.gold).toBe(manager().gold + EVENT_EFFECTS.patronGold)
    expect(out.event!.text).toContain(String(EVENT_EFFECTS.patronGold))
  })

  it('火灾真的烧掉生活用品', () => {
    const out = findEvent('fire', roster(3))
    expect(out.manager.lifestock).toBe(manager().lifestock - EVENT_EFFECTS.fireLifestock)
  })

  it('神秘陌生人真的多一个人', () => {
    const fs = roster(3)
    const out = findEvent('stranger', fs)
    expect(out.fighters).toHaveLength(4)
    expect(out.event!.text).toContain(out.fighters[3].name)
  })

  it('酒后斗殴打伤两个人', () => {
    const out = findEvent('brawl', roster(5))
    expect(out.fighters.filter((f) => f.status === 'injured')).toHaveLength(2)
  })

  it('神奇医师治好一个伤员', () => {
    const fs = [...roster(2), ...roster(1, { status: 'injured', injuryDaysLeft: 3 })]
    const out = findEvent('physician', fs)
    expect(out.fighters.every((f) => f.status !== 'injured')).toBe(true)
    expect(out.fighters.every((f) => f.injuryDaysLeft === undefined)).toBe(true)
  })

  it('没有伤员时医师事件不会空转 —— 当天无事发生', () => {
    // 全员健康：任何 seed 都不该产出 physician
    const fs = roster(3)
    for (let seed = 1; seed < 3000; seed++) {
      const out = rollDailyEvent({
        manager: manager(),
        fighters: fs,
        rng: new Rng(seed),
        spawnFighter: spawn,
      })
      expect(out.event?.kind).not.toBe('physician')
    }
  })

  it('每个事件的文案都不留占位符', () => {
    const fs = [...roster(4), ...roster(1, { status: 'injured', injuryDaysLeft: 2 })]
    for (const def of DAILY_EVENTS) {
      const out = findEvent(def.kind, fs)
      expect(out.event!.text).not.toMatch(/[{}]/)
    }
  })

  it('事件挂在收工上，简报里能读到', () => {
    // 扫种子直到某天真的发生了事
    for (let seed = 1; seed < 500; seed++) {
      const out = advanceDay({
        manager: manager(),
        fighters: roster(4),
        rng: new Rng(seed),
        spawnFighter: spawn,
      })
      if (out.report.event) {
        expect(out.report.event.text.length).toBeGreaterThan(5)
        expect(out.manager.dayIndex).toBe(2)
        return
      }
    }
    throw new Error('500 天都没发生任何事，概率不对')
  })
})
