// 采购 → 借贷 → 复利 → 破产。这是这个游戏唯一的**输法**，
// 所以它的每一环都得钉住 —— 一处失效整条线就变成「钱可以是负数」。

import { describe, expect, it } from 'vitest'

import { LIFESTOCK_PRICE, LOAN } from '../src/data/debt'
import { generateFighter } from '../src/domain/fighter/generate'
import {
  advanceDay,
  projectedDebt,
  repay,
  settleFinances,
  type Debt,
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

function roster(n: number): Fighter[] {
  const rng = new Rng(42)
  return Array.from({ length: n }, () => generateFighter(rng))
}

/** seed 1 的第一次 next() 高于事件触发率 —— 这些用例要的是「平静的一天」。 */
function day(m: Manager, fs: readonly Fighter[], debt?: Debt, facilities?: FacilityLevels) {
  return {
    manager: m,
    fighters: fs,
    facilities,
    debt,
    rng: new Rng(1),
    spawnFighter: () => generateFighter(new Rng(2)),
  }
}

describe('自动采购', () => {
  it('生活用品欠多少就买多少，按 docs/05 §2.2 的单价付钱', () => {
    const r = settleFinances({ gold: 1000, lifestock: -30, dayIndex: 5 })
    expect(r.lifestock).toBe(0)
    expect(r.report.bought).toBe(30)
    expect(r.report.boughtCost).toBe(30 * LIFESTOCK_PRICE)
    expect(r.gold).toBe(1000 - 30 * LIFESTOCK_PRICE)
    expect(r.debt).toBeUndefined()
  })

  it('仓里还有货就不动 —— 不会提前囤', () => {
    const r = settleFinances({ gold: 1000, lifestock: 40, dayIndex: 5 })
    expect(r.lifestock).toBe(40)
    expect(r.report.bought).toBe(0)
    expect(r.gold).toBe(1000)
  })
})

describe('借贷', () => {
  it('买粮把金币买穿了就借，缺多少借多少 —— 金币不会是负数', () => {
    const r = settleFinances({ gold: 50, lifestock: -100, dayIndex: 5 })
    // 要 500 金币，只有 50
    expect(r.gold).toBe(0)
    expect(r.report.borrowed).toBe(450)
    expect(r.debt?.amount).toBe(450)
    expect(r.debt?.since).toBe(5)
    expect(r.debt?.dueDay).toBe(5 + LOAN.graceDays)
  })

  it('钱够就不借', () => {
    const r = settleFinances({ gold: 5000, lifestock: -100, dayIndex: 5 })
    expect(r.report.borrowed).toBe(0)
    expect(r.debt).toBeUndefined()
  })

  it('当天借的钱当天不计息 —— 否则等于凭空多收一天', () => {
    const r = settleFinances({ gold: 0, lifestock: -100, dayIndex: 5 })
    expect(r.report.borrowed).toBe(500)
    expect(r.report.interest).toBe(0)
    expect(r.report.owed).toBe(500)
  })
})

describe('复利', () => {
  it('每天按日息滚，滚进本金', () => {
    const debt: Debt = { amount: 1000, since: 1, dueDay: 16 }
    const r = settleFinances({ gold: 1000, lifestock: 100, debt, dayIndex: 2 })
    expect(r.report.interest).toBe(Math.round(1000 * LOAN.dailyRate))
    expect(r.debt?.amount).toBe(1000 + Math.round(1000 * LOAN.dailyRate))
  })

  it('拖满宽限期真的会翻三倍 —— 这个数字必须吓人，否则借钱就没代价', () => {
    let debt: Debt | undefined = { amount: 1000, since: 1, dueDay: 1 + LOAN.graceDays }
    for (let d = 2; d <= 1 + LOAN.graceDays; d++) {
      // gold 必须是 0：到期那天手头有钱会被强制划走还债，债就清了，滚不到头
      const r = settleFinances({ gold: 0, lifestock: 100, debt, dayIndex: d })
      debt = r.debt
    }
    expect(debt!.amount).toBeGreaterThan(3000)
    // projectedDebt 是给界面看的预告，得和实际滚出来的数对得上（允许取整误差）
    expect(projectedDebt(1000, LOAN.graceDays)).toBeCloseTo(debt!.amount, -2)
  })

  it('续借不会把期限往后推 —— 否则可以靠不停借新债赖账', () => {
    const first = settleFinances({ gold: 0, lifestock: -100, dayIndex: 3 })
    const due = first.debt!.dueDay
    const second = settleFinances({
      gold: 0,
      lifestock: -100,
      debt: first.debt,
      dayIndex: 9,
    })
    expect(second.debt!.dueDay).toBe(due)
    expect(second.debt!.since).toBe(3)
  })
})

describe('破产', () => {
  it('到期还欠着就是终局', () => {
    const debt: Debt = { amount: 800, since: 1, dueDay: 10 }
    const r = settleFinances({ gold: 0, lifestock: 100, debt, dayIndex: 10 })
    expect(r.report.bankrupt).toBe(true)
  })

  // 到期日**也照样计息**，所以 800 的债当天要还的是 800 + 8%。
  const dueWithInterest = 800 + Math.round(800 * LOAN.dailyRate)

  it('到期日手头够就自动还清 —— 忘了点「还债」不该等于输', () => {
    const debt: Debt = { amount: 800, since: 1, dueDay: 10 }
    const r = settleFinances({ gold: 2000, lifestock: 100, debt, dayIndex: 10 })
    expect(r.report.forcedRepay).toBe(dueWithInterest)
    expect(r.report.bankrupt).toBe(false)
    expect(r.gold).toBe(2000 - dueWithInterest)
    expect(r.debt).toBeUndefined()
  })

  it('到期日只够还一部分 —— 划走，然后还是破产', () => {
    const debt: Debt = { amount: 800, since: 1, dueDay: 10 }
    const r = settleFinances({ gold: 300, lifestock: 100, debt, dayIndex: 10 })
    expect(r.report.forcedRepay).toBe(300)
    expect(r.gold).toBe(0)
    expect(r.report.bankrupt).toBe(true)
    expect(r.report.owed).toBe(dueWithInterest - 300)
  })

  it('没到期就不强制划钱 —— 拿钱去买人、赌下一场赢回来是玩家的选择', () => {
    const debt: Debt = { amount: 800, since: 1, dueDay: 10 }
    const r = settleFinances({ gold: 5000, lifestock: 100, debt, dayIndex: 6 })
    expect(r.report.forcedRepay).toBe(0)
    expect(r.gold).toBe(5000)
  })

  it('到期前一天还不算 —— 最后一天玩家还有机会翻盘', () => {
    const debt: Debt = { amount: 800, since: 1, dueDay: 10 }
    const r = settleFinances({ gold: 0, lifestock: 100, debt, dayIndex: 9 })
    expect(r.report.bankrupt).toBe(false)
    expect(r.report.daysLeft).toBe(1)
  })

  it('还清了就算过了期限也不破产 —— 销账要连期限一起销', () => {
    const debt: Debt = { amount: 0, since: 1, dueDay: 10 }
    const r = settleFinances({ gold: 500, lifestock: 100, debt, dayIndex: 20 })
    expect(r.report.bankrupt).toBe(false)
    expect(r.debt).toBeUndefined()
  })
})

describe('还债', () => {
  it('还清就销账', () => {
    const r = repay(1000, { amount: 600, since: 1, dueDay: 16 }, 600)
    expect(r.paid).toBe(600)
    expect(r.gold).toBe(400)
    expect(r.debt).toBeUndefined()
  })

  it('只还一部分，期限不变', () => {
    const r = repay(1000, { amount: 600, since: 1, dueDay: 16 }, 200)
    expect(r.debt).toEqual({ amount: 400, since: 1, dueDay: 16 })
  })

  it('给多了只扣该扣的，不会倒找钱', () => {
    const r = repay(1000, { amount: 600, since: 1, dueDay: 16 }, 9999)
    expect(r.paid).toBe(600)
    expect(r.gold).toBe(400)
  })

  it('钱不够就只还手头有的', () => {
    const r = repay(100, { amount: 600, since: 1, dueDay: 16 }, 600)
    expect(r.paid).toBe(100)
    expect(r.gold).toBe(0)
    expect(r.debt?.amount).toBe(500)
  })

  it('没欠债时还债是空操作', () => {
    const r = repay(1000, undefined, 500)
    expect(r).toEqual({ gold: 1000, debt: undefined, paid: 0 })
  })
})

describe('接进日推进', () => {
  it('平时不欠债 —— 开局的钱粮撑得住一天', () => {
    const out = advanceDay(day(manager(), roster(3)))
    expect(out.debt).toBeUndefined()
    expect(out.report.finance.borrowed).toBe(0)
  })

  it('仓空了自动补货，简报里看得见「空仓」', () => {
    const out = advanceDay(day(manager({ lifestock: 2 }), roster(3)))
    expect(out.manager.lifestock).toBe(0)
    expect(out.report.lifestockEmpty).toBe(true)
    expect(out.report.finance.bought).toBeGreaterThan(0)
    expect(out.manager.gold).toBeLessThan(5000)
  })

  it('钱粮都见底就借债，金币停在 0 而不是负数', () => {
    const out = advanceDay(day(manager({ gold: 10, lifestock: 0 }), roster(5)))
    expect(out.manager.gold).toBe(0)
    expect(out.manager.lifestock).toBe(0)
    expect(out.debt!.amount).toBeGreaterThan(0)
    expect(out.report.finance.borrowed).toBeGreaterThan(0)
  })

  it('债一天天滚，滚到期就 bankrupt', () => {
    let m = manager({ gold: 0, lifestock: 0 })
    const fs = roster(5)
    let debt: Debt | undefined
    let bankruptOn = 0
    for (let d = 1; d <= LOAN.graceDays + 3 && !bankruptOn; d++) {
      const out = advanceDay(day(m, fs, debt))
      m = out.manager
      debt = out.debt
      if (out.report.finance.bankrupt) bankruptOn = out.report.dayIndex
    }
    expect(bankruptOn).toBeGreaterThan(0)
    // 第一次借款在第 2 日（第一次收工），所以到期日是 2 + graceDays
    expect(bankruptOn).toBe(2 + LOAN.graceDays)
  })

  it('中途把债还清，就不会再走到破产', () => {
    let m = manager({ gold: 0, lifestock: 0 })
    const fs = roster(5)
    let debt: Debt | undefined
    for (let d = 1; d <= LOAN.graceDays + 3; d++) {
      const out = advanceDay(day(m, fs, debt))
      m = out.manager
      debt = out.debt
      expect(out.report.finance.bankrupt).toBe(false)
      // 假装每天赢一场，把债和口粮都补上
      if (debt) {
        const r = repay(m.gold + 5000, debt, debt.amount)
        m = { ...m, gold: r.gold, lifestock: 200 }
        debt = r.debt
      }
    }
    expect(debt).toBeUndefined()
  })
})
