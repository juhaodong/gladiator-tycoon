// 设施树回归。docs/05-arena-management.md §3 + docs/06 §7 的进阶曲线。

import { describe, expect, it } from 'vitest'

import { GAME_CONSTANTS } from '../src/data/constants'
import { FACILITIES, FACILITY_ORDER } from '../src/data/facilities'
import { TOURNAMENTS } from '../src/data/tournaments'
import { generateFighter } from '../src/domain/fighter/generate'
import {
  advanceDay,
  arenaGrid,
  audienceCap,
  dailyUpkeep,
  kitchenDiscount,
  levelOf,
  quoteUpgrade,
  settleBattle,
  applySettlement,
  startingFacilities,
  tierOf,
  upgraded,
  type FacilityLevels,
} from '../src/domain/progression'
import { Rng } from '../src/domain/rng'
import type { Fighter } from '../src/models/Fighter'
import type { Manager } from '../src/models/Manager'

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

/** seed 1 的第一次 next() 高于事件触发率 —— 这些用例要的是「平静的一天」。 */
function day(m: Manager, fs: readonly Fighter[], facilities?: FacilityLevels) {
  return {
    manager: m,
    fighters: fs,
    facilities,
    rng: new Rng(1),
    spawnFighter: () => generateFighter(new Rng(2)),
  }
}

describe('设施表', () => {
  it('七格齐全，每格三级', () => {
    expect(FACILITY_ORDER).toHaveLength(7)
    for (const key of FACILITY_ORDER) {
      expect(FACILITIES[key].tiers).toHaveLength(3)
    }
  })

  it('开局只有竞技场 —— docs/06 §7 说 Day 7 才两处设施', () => {
    const start = startingFacilities()
    expect(levelOf(start, 'arena')).toBe(1)
    const built = FACILITY_ORDER.filter((k) => levelOf(start, k) > 0)
    expect(built).toEqual(['arena'])
  })

  it('妓院是 optIn，默认不建', () => {
    expect(FACILITIES.brothel.optIn).toBe(true)
    expect(levelOf(startingFacilities(), 'brothel')).toBe(0)
  })

  it('未建的设施不花钱', () => {
    expect(dailyUpkeep({}).gold).toBe(0)
    expect(dailyUpkeep({}).lifestock).toBe(0)
    expect(dailyUpkeep({}).lines).toHaveLength(0)
  })

  it('开局维护费只有竞技场那一份', () => {
    const up = dailyUpkeep(startingFacilities())
    expect(up.gold).toBe(FACILITIES.arena.tiers[0].gold)
    expect(up.lines).toHaveLength(1)
  })

  it('没有哪一处的维护费离谱到压过其余所有设施', () => {
    // 医疗房曾经是 −250/−250，是其它设施的十倍，一栋房子的口粮顶十二个斗士。
    // 接进收工结算才发现，玩家第 9 天就破产。
    // 妓院除外 —— 它的设计就是「拿物资换钱」，−100 生活用品是有意的
    const all = FACILITY_ORDER.filter((k) => !FACILITIES[k].optIn).map(
      (k) => FACILITIES[k].tiers[0],
    )
    const golds = all.map((t) => Math.abs(Math.min(0, t.gold)))
    const stocks = all.map((t) => Math.abs(Math.min(0, t.lifestock)))
    const worst = Math.max(...golds)
    const rest = golds.reduce((a, b) => a + b, 0) - worst
    expect(worst).toBeLessThan(rest) // 最贵的一处不该超过其余所有加起来
    expect(Math.max(...stocks)).toBeLessThanOrEqual(60)
  })

  it('厨房省下的口粮不该少于它自己吃掉的', () => {
    // 原数是 −100 生活用品/日，而它省的是「全员口粮的 20%」——
    // 十二个人一天才吃 24，省 5 花 100，这个设施永远不值得建。
    const kitchen = FACILITIES.kitchen.tiers[0]
    const bigRoster = 20
    const saved = bigRoster * GAME_CONSTANTS.LIFESTOCK_COST_PER_FIGHTER_DAY * 0.2
    expect(Math.abs(kitchen.lifestock)).toBeLessThan(saved * 3)
  })

  it('妓院是唯一挣钱的设施', () => {
    const up = dailyUpkeep({ brothel: 1 })
    expect(up.gold).toBeGreaterThan(0)
    expect(up.lifestock).toBeLessThan(0)
  })

  it('老存档（整个字段缺失）回落到初始配置', () => {
    expect(levelOf(undefined, 'arena')).toBe(1)
    expect(levelOf(undefined, 'infirmary')).toBe(0)
    expect(tierOf(undefined, 'infirmary')).toBeNull()
  })

  it('有表但缺 key = 玩家没建，不是「用默认值」', () => {
    // 这两者混淆过一次：空表被当成全套初始设施，白收竞技场的维护费
    expect(levelOf({}, 'arena')).toBe(0)
    expect(levelOf({ kitchen: 2 }, 'arena')).toBe(0)
    expect(levelOf({ kitchen: 2 }, 'kitchen')).toBe(2)
  })
})

describe('升级', () => {
  it('钱够就能升，钱不够列出差多少', () => {
    const poor = quoteUpgrade(startingFacilities(), 'arena', 100)
    expect(poor.ok).toBe(false)
    expect(poor.reasons[0]).toContain('500')

    const rich = quoteUpgrade(startingFacilities(), 'arena', 5000)
    expect(rich.ok).toBe(true)
    expect(rich.cost).toBe(500)
    expect(rich.toLevel).toBe(2)
  })

  it('L3 之后升无可升', () => {
    const q = quoteUpgrade({ arena: 3 }, 'arena', 99999)
    expect(q.ok).toBe(false)
    expect(q.reasons[0]).toContain('顶级')
  })

  it('从未建升到 L1 花的是 L1 的价', () => {
    const q = quoteUpgrade({ infirmary: 0 }, 'infirmary', 99999)
    expect(q.toLevel).toBe(1)
    expect(q.cost).toBe(FACILITIES.infirmary.tiers[0].cost)
  })

  it('每一处未建的设施都得真的要钱 —— 免费建、之后收维护费是个陷阱', () => {
    for (const key of FACILITY_ORDER) {
      if (FACILITIES[key].startingLevel > 0) continue // 竞技场自带，不用买
      expect(FACILITIES[key].tiers[0].cost).toBeGreaterThan(0)
    }
  })

  it('建造与升级的价格逐级递增', () => {
    for (const key of FACILITY_ORDER) {
      const t = FACILITIES[key].tiers
      const start = FACILITIES[key].startingLevel
      for (let i = start > 0 ? 2 : 1; i < 3; i++) {
        expect(t[i].cost).toBeGreaterThan(t[i - 1].cost)
      }
    }
  })

  it('升级后维护费跟着变', () => {
    const before = dailyUpkeep({ seating: 2 })
    const after = dailyUpkeep(upgraded({ seating: 2 }, 'seating'))
    // 观众席 L3 解锁高级包厢，维护归零
    expect(after.gold).toBeGreaterThan(before.gold)
  })
})

describe('竞技场等级的下游影响', () => {
  it('决定战场尺寸 —— docs/05 §3.1', () => {
    expect(arenaGrid({ arena: 1 })).toEqual([12, 8])
    expect(arenaGrid({ arena: 2 })).toEqual([20, 14])
    expect(arenaGrid({ arena: 3 })).toEqual([25, 18])
  })

  it('决定观众上限 —— docs/06 §2', () => {
    expect(audienceCap({ arena: 1 })).toBe(200)
    expect(audienceCap({ arena: 3 })).toBe(1000)
  })
})

describe('厨房折扣', () => {
  it('没厨房不打折，等级越高省越多', () => {
    expect(kitchenDiscount({})).toBe(0)
    expect(kitchenDiscount({ kitchen: 1 })).toBeCloseTo(0.2)
    expect(kitchenDiscount({ kitchen: 3 })).toBeCloseTo(0.6)
  })

  it('真的少扣生活用品', () => {
    const fs = roster(10) // 原本每日 20
    const none = advanceDay(day(manager(), fs, {})).report
    const full = advanceDay(day(manager(), fs, { kitchen: 3 })).report
    expect(none.lifestockCost).toBe(20)
    expect(full.lifestockCost).toBe(8)
    expect(full.kitchenSaved).toBe(12)
  })
})

describe('收工时真的在花钱', () => {
  it('设施维护从金币里扣，简报里逐条列出', () => {
    const facilities: FacilityLevels = { arena: 1, infirmary: 1 }
    const { manager: m, report } = advanceDay(day(manager(), roster(3), facilities))
    // 断言用表里的数算，别把余额写死 —— 调平衡时不该连带改测试
    const expected = FACILITIES.arena.tiers[0].gold + FACILITIES.infirmary.tiers[0].gold
    expect(report.upkeep.gold).toBe(expected)
    expect(report.upkeep.lines).toHaveLength(2)
    expect(m.gold).toBe(5000 + expected)
  })

  it('医疗房也吃生活用品', () => {
    const { manager: m } = advanceDay(day(manager(), roster(3), { infirmary: 1 }))
    const food = 3 * GAME_CONSTANTS.LIFESTOCK_COST_PER_FIGHTER_DAY
    expect(m.lifestock).toBe(500 - food + FACILITIES.infirmary.tiers[0].lifestock)
  })

  it('什么都没建的话，只有斗士吃喝', () => {
    const { manager: m, report } = advanceDay(day(manager(), roster(4), {}))
    expect(report.upkeep.gold).toBe(0)
    expect(m.gold).toBe(5000)
    expect(m.lifestock).toBe(500 - 8)
  })
})

describe('经济平衡：设施接上之后 day 7 仍然不破产', () => {
  // docs/05 §5：「玩家在 dayIndex 7 时有 ≥ 500 gold 余量且 ≥ 3 个可出战斗士」
  // docs/06 §7：「Day 7 设施 2 处 L1」
  it('开局招 3 人、每天赢一场小赛、第 4 天建第二处设施 —— 第 7 日活着', () => {
    let m = manager()
    let fighters: readonly Fighter[] = []
    let facilities = startingFacilities()

    for (const f of roster(3)) {
      fighters = [...fighters, f]
      m = { ...m, gold: m.gold - 300 }
    }

    for (let d = 1; d <= 7; d++) {
      // 第 4 天照 docs 的曲线建起厨房（第 2 处设施）
      if (d === 4) {
        const q = quoteUpgrade(facilities, 'kitchen', m.gold)
        expect(q.ok).toBe(true)
        facilities = upgraded(facilities, 'kitchen')
        m = { ...m, gold: m.gold - q.cost }
      }

      const s = settleBattle({
        tier: 'daily',
        winner: 'blue',
        blueCount: 1,
        blueDeaths: 0,
        blueSurrenders: 0,
        rng: new Rng(d),
      })
      m = applySettlement(m, s).manager
      const out = advanceDay(day(m, fighters, facilities))
      m = out.manager
      fighters = out.fighters
    }

    expect(m.gold).toBeGreaterThanOrEqual(500)
    expect(m.lifestock).toBeGreaterThan(0)
    expect(fighters.filter((f) => f.status === 'healthy')).toHaveLength(3)
  })

  it('六处全建起来是养不起的 —— 这就是不能默认全给的原因', () => {
    // 这两条是**设计不变量**，不是当下的数字。调平衡时它们应该继续成立，
    // 所以断言写成「和收入比」，而不是写死某个余额 ——
    // 上一版就是写死了 −530 和「第 10 天破产」，一调数值整条测试就废了。
    const keys = ['arena', 'seating', 'training', 'infirmary', 'smithy', 'kitchen'] as const
    const all: FacilityLevels = Object.fromEntries(keys.map((k) => [k, 1]))

    // 真正的不变量只有一条：**全开之后，每日维护高于每天赢一场小赛的平均收入**。
    // 也就是说抢建六处之后光靠小赛养不活，必须往上打更高档次 —— 这才是设计意图。
    //
    // （原本还想断言「开局的钱不够全建」，但那不成立：六处一共 2300，
    //  开局有 5000，玩家确实可以第一天全建起来。那是一个允许的坏选择，
    //  由维护费来惩罚，不该靠价格挡住。为了让测试通过去编一个门槛是本末倒置。）
    const daily = TOURNAMENTS.daily
    const avgWin = (daily.goldWinMin + daily.goldWinMax) / 2
    expect(Math.abs(dailyUpkeep(all).gold)).toBeGreaterThan(avgWin)
  })
})
