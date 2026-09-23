// 账本。它不改任何状态，只回答三个问题：钱往哪儿去、今天还能进多少、还能撑几天。
// 「还能撑几天」是玩家用来决定要不要扩建的那个数，所以它算错的代价最大。

import { describe, expect, it } from 'vitest'

import { LIFESTOCK_PRICE, LOAN } from '../src/data/debt'
import { TOURNAMENTS } from '../src/data/tournaments'
import { generateFighter } from '../src/domain/fighter/generate'
import { buildLedger, generateDaySchedule, type FacilityLevels } from '../src/domain/progression'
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

function roster(n: number): Fighter[] {
  const rng = new Rng(42)
  return Array.from({ length: n }, () => generateFighter(rng))
}

const NONE: FacilityLevels = {}

describe('每日固定收支', () => {
  it('设施逐条列出来 —— 「维护费 −60」不告诉玩家该拆哪一间', () => {
    const all: FacilityLevels = { arena: 1, smithy: 1, kitchen: 1 }
    const l = buildLedger({
      manager: manager(),
      fighters: roster(3),
      facilities: all,
      openMatches: [],
    })
    const keys = l.lines.filter((x) => x.key.startsWith('fac:')).map((x) => x.key)
    expect(keys).toContain('fac:arena')
    expect(keys).toContain('fac:smithy')
    expect(keys).toContain('fac:kitchen')
  })

  it('支出最大的排最前 —— 玩家一眼要看到出血口', () => {
    const all: FacilityLevels = { arena: 1, smithy: 1, kitchen: 1, training: 1 }
    const l = buildLedger({
      manager: manager(),
      fighters: roster(3),
      facilities: all,
      openMatches: [],
    })
    for (let i = 1; i < l.lines.length; i++) {
      expect(l.lines[i].gold).toBeGreaterThanOrEqual(l.lines[i - 1].gold)
    }
  })

  it('合计就是各条之和', () => {
    const all: FacilityLevels = { arena: 1, smithy: 1 }
    const l = buildLedger({
      manager: manager(),
      fighters: roster(4),
      facilities: all,
      openMatches: [],
    })
    expect(l.dailyNet).toBe(l.lines.reduce((s, x) => s + x.gold, 0))
  })
})

describe('口粮不能重复记账', () => {
  it('仓里还有货时，口粮**不计入**金币支出 —— 它花的是存货', () => {
    const l = buildLedger({
      manager: manager({ lifestock: 500 }),
      fighters: roster(5),
      facilities: NONE,
      openMatches: [],
    })
    const food = l.lines.find((x) => x.key === 'food')
    expect(food?.gold).toBe(0)
    expect(food?.note).toContain('仓里还够')
    expect(l.lifestockDaysLeft).toBeGreaterThan(0)
  })

  it('仓空了才变成金币支出，金额 = 每日消耗 × 单价', () => {
    const l = buildLedger({
      manager: manager({ lifestock: 0 }),
      fighters: roster(5),
      facilities: NONE,
      openMatches: [],
    })
    expect(l.lifestockDaysLeft).toBe(0)
    expect(l.foodGoldPerDay).toBe(l.lifestockPerDay * LIFESTOCK_PRICE)
    expect(l.lines.find((x) => x.key === 'food')?.gold).toBe(-l.foodGoldPerDay)
  })

  it('每日消耗 = 斗士吃的 + 设施吃的', () => {
    const bare = buildLedger({
      manager: manager(),
      fighters: roster(5),
      facilities: NONE,
      openMatches: [],
    })
    const withInfirmary = buildLedger({
      manager: manager(),
      fighters: roster(5),
      facilities: { infirmary: 1 },
      openMatches: [],
    })
    expect(withInfirmary.lifestockPerDay).toBeGreaterThan(bare.lifestockPerDay)
  })
})

describe('今日还能进账', () => {
  it('把剩下的场次按档次归并，给区间不给平均数', () => {
    const matches = generateDaySchedule('owner', 7)
    const l = buildLedger({
      manager: manager(),
      fighters: roster(3),
      facilities: NONE,
      openMatches: matches,
    })
    expect(l.matches.count).toBe(matches.length)
    const expectMin = matches.reduce((s, m) => s + TOURNAMENTS[m.tier].goldWinMin, 0)
    expect(l.matches.goldMin).toBe(expectMin)
    expect(l.matches.goldMax).toBeGreaterThan(l.matches.goldMin)
  })

  it('都打完了就是 0', () => {
    const l = buildLedger({
      manager: manager(),
      fighters: roster(3),
      facilities: NONE,
      openMatches: [],
    })
    expect(l.matches.count).toBe(0)
    expect(l.matches.goldMax).toBe(0)
  })
})

describe('还能撑几天', () => {
  it('不亏钱就没有这个数 —— 那时它不是一个有意义的问题', () => {
    const l = buildLedger({
      manager: manager({ gold: 5000, lifestock: 99999 }),
      fighters: [],
      facilities: NONE,
      openMatches: [],
    })
    expect(l.daysToBroke).toBeNull()
  })

  it('**必须把「仓空之后支出跳一档」算进去** —— 一次除法会给出乐观得离谱的数', () => {
    // 仓里还有货的日子几乎不花金币，见底之后每天要花 foodGoldPerDay。
    // 拿 gold / -dailyNet 直接除，会当成永远不花那笔钱。
    const input = {
      manager: manager({ gold: 1000, lifestock: 200 }),
      fighters: roster(6),
      facilities: NONE,
      openMatches: [],
    }
    const l = buildLedger(input)
    const naive = l.dailyNet < 0 ? Math.floor(1000 / -l.dailyNet) : Infinity
    expect(l.daysToBroke).not.toBeNull()
    expect(l.daysToBroke!).toBeLessThan(naive)
  })

  it('存货越多撑得越久', () => {
    const mk = (lifestock: number) =>
      buildLedger({
        manager: manager({ gold: 800, lifestock }),
        fighters: roster(6),
        facilities: { arena: 1 },
        openMatches: [],
      }).daysToBroke!
    expect(mk(400)).toBeGreaterThan(mk(40))
  })

  it('金币越多撑得越久', () => {
    const mk = (gold: number) =>
      buildLedger({
        manager: manager({ gold, lifestock: 0 }),
        fighters: roster(6),
        facilities: { arena: 1 },
        openMatches: [],
      }).daysToBroke!
    expect(mk(3000)).toBeGreaterThan(mk(300))
  })
})

describe('欠账那一块', () => {
  it('没借过就不显示', () => {
    const l = buildLedger({
      manager: manager(),
      fighters: roster(3),
      facilities: NONE,
      openMatches: [],
    })
    expect(l.debt).toBeUndefined()
  })

  it('利息进每日固定，且和债务模块用的是同一个利率', () => {
    const l = buildLedger({
      manager: manager({ dayIndex: 5 }),
      fighters: roster(3),
      facilities: NONE,
      debt: { amount: 1000, since: 2, dueDay: 17 },
      openMatches: [],
    })
    const interest = Math.round(1000 * LOAN.dailyRate)
    expect(l.debt!.dailyInterest).toBe(interest)
    expect(l.debt!.daysLeft).toBe(12)
    expect(l.lines.find((x) => x.key === 'interest')?.gold).toBe(-interest)
  })

  it('拖到期满要还的钱远高于本金 —— 借之前就该看见这个数', () => {
    const l = buildLedger({
      manager: manager({ dayIndex: 1 }),
      fighters: roster(3),
      facilities: NONE,
      debt: { amount: 1000, since: 1, dueDay: 1 + LOAN.graceDays },
      openMatches: [],
    })
    expect(l.debt!.dueTotal).toBeGreaterThan(2500)
  })
})
