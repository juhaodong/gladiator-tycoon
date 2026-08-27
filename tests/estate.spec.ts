// 庄园。它存在的唯一理由：在此之前生活用品**只有出口没有入口**，
// 一个只有下水口没有龙头的资源不是经济系统，是倒计时。

import { describe, expect, it } from 'vitest'

import { LIFESTOCK_PRICE } from '../src/data/debt'
import { ESTATE_TIERS } from '../src/data/estate'
import { generateFighter } from '../src/domain/fighter/generate'
import {
  advanceDay,
  buildLedger,
  estateState,
  quoteEstate,
  upgradedEstate,
} from '../src/domain/progression'
import { Rng } from '../src/domain/rng'
import type { Fighter } from '../src/models/Fighter'
import type { Manager } from '../src/models/Manager'

function manager(patch: Partial<Manager> = {}): Manager {
  return {
    name: '测试经理',
    age: 28,
    gold: 20000,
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

function day(m: Manager, fs: readonly Fighter[]) {
  return {
    manager: m,
    fighters: fs,
    rng: new Rng(1),
    spawnFighter: () => generateFighter(new Rng(2)),
  }
}

describe('档位表', () => {
  it('第 0 档是「还没有」，不要钱也不产出', () => {
    expect(ESTATE_TIERS[0].cost).toBe(0)
    expect(ESTATE_TIERS[0].lifestock).toBe(0)
  })

  it('越往上产得越多、也越贵', () => {
    for (let i = 1; i < ESTATE_TIERS.length; i++) {
      expect(ESTATE_TIERS[i].lifestock).toBeGreaterThan(ESTATE_TIERS[i - 1].lifestock)
      expect(ESTATE_TIERS[i].cost).toBeGreaterThan(ESTATE_TIERS[i - 1].cost)
      expect(ESTATE_TIERS[i].gold).toBeLessThan(ESTATE_TIERS[i - 1].gold)
    }
  })

  it('**自己种永远比应急采购便宜** —— 否则没有任何理由建它', () => {
    for (const t of ESTATE_TIERS.slice(1)) {
      expect(-t.gold / t.lifestock).toBeLessThan(LIFESTOCK_PRICE)
    }
  })

  it('规模效应：档次越高每份越便宜，这才是往上投的理由', () => {
    const perUnit = ESTATE_TIERS.slice(1).map((t) => -t.gold / t.lifestock)
    for (let i = 1; i < perUnit.length; i++) {
      expect(perUnit[i]).toBeLessThan(perUnit[i - 1])
    }
  })
})

describe('报价', () => {
  it('钱不够就说差多少', () => {
    const q = quoteEstate(0, 0)
    expect(q.ok).toBe(false)
    expect(q.reason).toContain('还差')
  })

  it('给出「每天省多少、几天回本」—— 那才是玩家要的数', () => {
    const q = quoteEstate(0, 99999)
    expect(q.ok).toBe(true)
    expect(q.savesPerDay).toBeGreaterThan(0)
    expect(q.paybackDays).toBeGreaterThan(0)
  })

  it('到顶了就没有下一档', () => {
    const q = quoteEstate(ESTATE_TIERS.length - 1, 99999)
    expect(q.ok).toBe(false)
    expect(q.next).toBeUndefined()
  })

  it('越界的档位夹回合法范围 —— 老存档和脏数据都走这条', () => {
    expect(estateState(-5).tier).toBe(0)
    expect(estateState(999).tier).toBe(ESTATE_TIERS.length - 1)
    expect(estateState(undefined).tier).toBe(0)
  })

  it('到顶之后升级是空操作', () => {
    const top = ESTATE_TIERS.length - 1
    expect(upgradedEstate(top)).toBe(top)
  })
})

describe('接进日推进', () => {
  it('有庄园的那天，仓里少掉的比没庄园少', () => {
    const fs = roster(8)
    const without = advanceDay(day(manager(), fs))
    const with_ = advanceDay(day(manager({ estateTier: 2 }), fs))
    expect(with_.manager.lifestock).toBeGreaterThan(without.manager.lifestock)
    expect(with_.report.estate.lifestock).toBe(ESTATE_TIERS[2].lifestock)
  })

  it('雇工的开销从金币里扣', () => {
    const fs = roster(8)
    const without = advanceDay(day(manager(), fs))
    const with_ = advanceDay(day(manager({ estateTier: 2 }), fs))
    expect(with_.manager.gold).toBeLessThan(without.manager.gold)
  })

  it('田产足够大时生活用品能转为净盈余 —— 这才算真的堵上了缺口', () => {
    const fs = roster(8)
    const out = advanceDay(day(manager({ estateTier: 4, lifestock: 100 }), fs))
    expect(out.manager.lifestock).toBeGreaterThan(100)
  })
})

describe('账本里看得见', () => {
  it('庄园单独列一条，并写明折合单价', () => {
    const l = buildLedger({
      manager: manager({ estateTier: 2 }),
      fighters: roster(5),
      facilities: {},
      openMatches: [],
    })
    const line = l.lines.find((x) => x.key === 'estate')
    expect(line).toBeDefined()
    expect(line!.note).toContain('金币/份')
  })

  it('没有田产就不列这一条', () => {
    const l = buildLedger({
      manager: manager(),
      fighters: roster(5),
      facilities: {},
      openMatches: [],
    })
    expect(l.lines.find((x) => x.key === 'estate')).toBeUndefined()
  })

  it('田产够大时「每日消耗」会变成负数 —— 那是净盈余', () => {
    const l = buildLedger({
      manager: manager({ estateTier: 4 }),
      fighters: roster(5),
      facilities: {},
      openMatches: [],
    })
    expect(l.lifestockPerDay).toBeLessThan(0)
  })
})
