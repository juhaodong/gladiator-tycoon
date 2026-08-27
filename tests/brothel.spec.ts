// 妓院重做。原本它被写成「唯一挣钱的设施」（+70 金币），
// 实际是 +70 金币 / −100 生活用品 = 真实 −430/日，全场最贵 ——
// 一个标着「收入」的按钮其实是全场最大的出血口，那不是难度，是骗人。
//
// 现在它卖的是**人脉**：影响力在这之前也只有一个固定水龙头（每天 +3），
// 而周赛（需 30）和劫掠（需 90）都卡着它。

import { describe, expect, it } from 'vitest'

import { GAME_CONSTANTS } from '../src/data/constants'
import { LIFESTOCK_PRICE } from '../src/data/debt'
import { FACILITIES } from '../src/data/facilities'
import { generateFighter } from '../src/domain/fighter/generate'
import { advanceDay, dailyUpkeep, rollPatron } from '../src/domain/progression'
import { Rng } from '../src/domain/rng'
import type { Fighter } from '../src/models/Fighter'
import type { Manager } from '../src/models/Manager'

function manager(patch: Partial<Manager> = {}): Manager {
  return {
    name: '测试经理',
    age: 28,
    gold: 5000,
    lifestock: 5000,
    prestige: 0,
    influence: 50,
    audience: 100,
    socialStatus: 1,
    dayIndex: 1,
    ...patch,
  }
}

function roster(n: number): Fighter[] {
  const rng = new Rng(42)
  return Array.from({ length: n }, () => generateFighter(rng))
}

function day(m: Manager, fs: readonly Fighter[], facilities?: Record<string, number>) {
  return {
    manager: m,
    fighters: fs,
    facilities: facilities as never,
    rng: new Rng(1),
    spawnFighter: () => generateFighter(new Rng(2)),
  }
}

const brothel = FACILITIES.brothel

describe('不再是陷阱', () => {
  it('**每一档的真实日成本都不该比它的金币收入更糟一个量级**', () => {
    // 真实成本 = 金币 + 生活用品 × 应急采购价。
    // 旧版 L1 是 70 + (−100 × 5) = −430，标着「+70 收入」——
    // 这条测试就是为了不让那种数字再出现。
    for (const t of brothel.tiers) {
      const real = t.gold + t.lifestock * LIFESTOCK_PRICE
      expect(real).toBeGreaterThan(-100)
    }
  })

  it('档次越高越划算 —— 顶级该是净赚的', () => {
    const real = brothel.tiers.map((t) => t.gold + t.lifestock * LIFESTOCK_PRICE)
    for (let i = 1; i < real.length; i++) expect(real[i]).toBeGreaterThan(real[i - 1])
    expect(real[2]).toBeGreaterThan(0)
  })

  it('它吃的生活用品不该比整个名册还多', () => {
    // 旧版 L1 吃 100，等于 50 个斗士的口粮 —— 一栋房子吃过全院
    const twentyFighters = 20 * GAME_CONSTANTS.LIFESTOCK_COST_PER_FIGHTER_DAY
    expect(-brothel.tiers[0].lifestock).toBeLessThan(twentyFighters)
  })
})

describe('它卖的是人脉', () => {
  it('每一档都产影响力，且逐级递增', () => {
    const inf = brothel.tiers.map((t) => t.influence ?? 0)
    expect(inf[0]).toBeGreaterThan(0)
    for (let i = 1; i < inf.length; i++) expect(inf[i]).toBeGreaterThan(inf[i - 1])
  })

  it('**只有它产影响力** —— 这是它区别于其余六处的身份', () => {
    for (const [key, def] of Object.entries(FACILITIES)) {
      if (key === 'brothel') continue
      for (const t of def.tiers) expect(t.influence ?? 0).toBe(0)
    }
  })

  it('L1 就能让影响力增速翻倍 —— 否则不值得为它挪一个槽位', () => {
    expect(brothel.tiers[0].influence).toBeGreaterThanOrEqual(GAME_CONSTANTS.INFLUENCE_DAILY_GAIN)
  })

  it('维护表把影响力一起算出来', () => {
    expect(dailyUpkeep({ brothel: 2 }).influence).toBe(brothel.tiers[1].influence)
    expect(dailyUpkeep({ arena: 1 }).influence).toBe(0)
  })

  it('接进日推进：有妓院的那天影响力涨得更快', () => {
    const fs = roster(4)
    const without = advanceDay(day(manager(), fs, { arena: 1 }))
    const with_ = advanceDay(day(manager(), fs, { arena: 1, brothel: 3 }))
    expect(with_.manager.influence).toBeGreaterThan(without.manager.influence)
    expect(with_.manager.influence - without.manager.influence).toBe(brothel.tiers[2].influence)
  })
})

describe('贵客赞助', () => {
  it('只有 L3 有 —— docs/05 §3.7 的 L3 才写着「偶尔触发大额捐赠」', () => {
    expect(brothel.tiers[0].patronChance).toBeUndefined()
    expect(brothel.tiers[1].patronChance).toBeUndefined()
    expect(brothel.tiers[2].patronChance).toBeGreaterThan(0)
  })

  it('掷中就给一笔，落在设定的区间里', () => {
    const hit = rollPatron({ brothel: 3 }, { next: () => 0, int: (min) => min })
    expect(hit).toBe(brothel.tiers[2].patronGoldMin)
  })

  it('没掷中就是 0', () => {
    expect(rollPatron({ brothel: 3 }, { next: () => 0.99, int: (min) => min })).toBe(0)
  })

  it('没建 L3 永远是 0', () => {
    expect(rollPatron({ brothel: 2 }, { next: () => 0, int: (min) => min })).toBe(0)
    expect(rollPatron(undefined, { next: () => 0, int: (min) => min })).toBe(0)
  })

  it('是偶发而不是固定日收入 —— 固定的话它就只是另一个「+X 金币」', () => {
    expect(brothel.tiers[2].patronChance!).toBeLessThan(0.25)
    expect(brothel.tiers[2].patronGoldMax!).toBeGreaterThan(brothel.tiers[2].gold * 3)
  })
})
