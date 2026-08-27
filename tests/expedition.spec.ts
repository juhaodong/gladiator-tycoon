// 远征。它是生活用品的第二个入口，也是唯一一件**跨天**的玩家承诺。
// 最要紧的一条：派出去的人不在院里 —— 不吃存货，也打不了赛程。

import { describe, expect, it } from 'vitest'

import { CAPTIVE_RARE_WEIGHTS, EXPEDITIONS } from '../src/data/expeditions'
import { MARKET } from '../src/data/market'
import type { RareType } from '../src/data/rares'
import { generateFighter } from '../src/domain/fighter/generate'
import {
  advanceDay,
  awayFighterIds,
  checkExpedition,
  deployable,
  projectExpedition,
  resolveExpeditions,
  squadQuality,
  startExpedition,
  type ActiveExpedition,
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
    influence: 200,
    audience: 100,
    socialStatus: 1,
    dayIndex: 1,
    ...patch,
  }
}

function roster(n: number): Fighter[] {
  const rng = new Rng(42)
  return Array.from({ length: n }, () => ({ ...generateFighter(rng), status: 'healthy' as const }))
}

function day(m: Manager, fs: readonly Fighter[], exps?: readonly ActiveExpedition[]) {
  return {
    manager: m,
    fighters: fs,
    expeditions: exps,
    rng: new Rng(1),
    spawnFighter: () => generateFighter(new Rng(2)),
  }
}

/** 必定出事 / 必定平安的 rng，用来把伤亡判定钉死。 */
function rigged(v: number): Rng {
  return { next: () => v } as unknown as Rng
}

describe('派出去', () => {
  it('人数不对就派不了 —— 凑不齐就是凑不齐', () => {
    const fs = roster(5)
    const r = checkExpedition({
      def: EXPEDITIONS.raid,
      squad: fs.slice(0, 2),
      influence: 999,
      away: new Set(),
    })
    expect(r.ok).toBe(false)
    expect(r.reasons.join()).toContain('4 人')
  })

  it('影响力不够接不到差事', () => {
    const fs = roster(4)
    const r = checkExpedition({
      def: EXPEDITIONS.raid,
      squad: fs,
      influence: 0,
      away: new Set(),
    })
    expect(r.ok).toBe(false)
    expect(r.reasons.join()).toContain('影响力')
  })

  it('已经在外面的人不能再派一次', () => {
    const fs = roster(2)
    const r = checkExpedition({
      def: EXPEDITIONS.escort,
      squad: fs,
      influence: 999,
      away: new Set([fs[0].id]),
    })
    expect(r.ok).toBe(false)
    expect(r.reasons.join()).toContain('已经在外面')
  })

  it('伤员不能派', () => {
    const fs = roster(2)
    fs[0] = { ...fs[0], status: 'injured', injuryDaysLeft: 2 }
    const r = checkExpedition({
      def: EXPEDITIONS.escort,
      squad: fs,
      influence: 999,
      away: new Set(),
    })
    expect(r.ok).toBe(false)
    expect(r.reasons.join()).toContain('养伤')
  })

  it('回来的日子 = 出发日 + 天数', () => {
    const e = startExpedition({ kind: 'garrison', fighterIds: ['a', 'b', 'c'], dayIndex: 10 })
    expect(e.returnsDay).toBe(10 + EXPEDITIONS.garrison.days)
  })
})

describe('在外面的人不占院里的资源', () => {
  it('打不了赛程 —— 这正是远征的代价', () => {
    const fs = roster(5)
    const away = new Set([fs[0].id, fs[1].id])
    expect(deployable(fs, undefined, away)).toHaveLength(3)
  })

  it('也不吃存货', () => {
    const fs = roster(6)
    const home = advanceDay(day(manager(), fs))
    const exp = startExpedition({
      kind: 'garrison',
      fighterIds: [fs[0].id, fs[1].id, fs[2].id],
      dayIndex: 1,
    })
    const sent = advanceDay(day(manager(), fs, [exp]))
    expect(sent.report.lifestockCost).toBeLessThan(home.report.lifestockCost)
    expect(sent.report.awayCount).toBe(3)
  })

  it('还没到期就原样留着，不结算', () => {
    const fs = roster(3)
    const exp = startExpedition({ kind: 'garrison', fighterIds: fs.map((f) => f.id), dayIndex: 1 })
    const out = advanceDay(day(manager(), fs, [exp]))
    expect(out.expeditions).toHaveLength(1)
    expect(out.report.expeditions).toHaveLength(0)
  })
})

describe('回来结算', () => {
  it('到期就带着收成回来，队伍从在外列表里消失', () => {
    const fs = roster(2)
    const exp: ActiveExpedition = {
      id: 'x',
      kind: 'escort',
      fighterIds: fs.map((f) => f.id),
      startedDay: 1,
      returnsDay: 2,
    }
    const out = advanceDay(day(manager({ dayIndex: 1 }), fs, [exp]))
    expect(out.expeditions).toHaveLength(0)
    expect(out.report.expeditions).toHaveLength(1)
    expect(out.report.expeditions[0].lifestock).toBeGreaterThan(0)
  })

  it('带回来的生活用品真的进了仓', () => {
    const fs = roster(2)
    const exp: ActiveExpedition = {
      id: 'x',
      kind: 'escort',
      fighterIds: fs.map((f) => f.id),
      startedDay: 1,
      returnsDay: 2,
    }
    const without = advanceDay(day(manager({ dayIndex: 1 }), fs))
    const with_ = advanceDay(day(manager({ dayIndex: 1 }), fs, [exp]))
    expect(with_.manager.lifestock).toBeGreaterThan(without.manager.lifestock)
  })

  it('死掉的人不带回收成 —— 他们那一份留在外面了', () => {
    const fs = roster(4)
    const exp: ActiveExpedition = {
      id: 'x',
      kind: 'raid',
      fighterIds: fs.map((f) => f.id),
      startedDay: 1,
      returnsDay: 2,
    }
    const allDie = resolveExpeditions({
      expeditions: [exp],
      fighters: fs,
      dayIndex: 2,
      rng: rigged(0), // 每次判定都低于 deathChance
    })
    expect(allDie.outcomes[0].died).toHaveLength(4)
    expect(allDie.outcomes[0].lifestock).toBe(0)
    expect(allDie.lifestock).toBe(0)
  })

  it('全员平安时没有伤亡', () => {
    const fs = roster(4)
    const exp: ActiveExpedition = {
      id: 'x',
      kind: 'raid',
      fighterIds: fs.map((f) => f.id),
      startedDay: 1,
      returnsDay: 2,
    }
    const safe = resolveExpeditions({
      expeditions: [exp],
      fighters: fs,
      dayIndex: 2,
      rng: rigged(0.999),
    })
    expect(safe.outcomes[0].died).toHaveLength(0)
    expect(safe.outcomes[0].injured).toHaveLength(0)
    expect(safe.outcomes[0].lifestock).toBeGreaterThan(0)
  })

  it('没回来的人会被移出名册，并在简报里点名', () => {
    const fs = roster(4)
    const exp: ActiveExpedition = {
      id: 'x',
      kind: 'raid',
      fighterIds: fs.map((f) => f.id),
      startedDay: 1,
      returnsDay: 2,
    }
    const out = advanceDay({ ...day(manager({ dayIndex: 1 }), fs, [exp]), rng: rigged(0) })
    expect(out.report.lostAbroad).toHaveLength(4)
    expect(out.fighters.filter((f) => f.status === 'dead')).toHaveLength(0)
  })
})

describe('队伍素质', () => {
  it('属性越高，带回来的越多', () => {
    const weak = roster(2).map((f) => ({ ...f, properties: [4, 4, 4, 4, 4, 4] }) as Fighter)
    const strong = roster(2).map((f) => ({ ...f, properties: [30, 30, 30, 30, 30, 30] }) as Fighter)
    expect(squadQuality(strong)).toBeGreaterThan(squadQuality(weak))
    expect(projectExpedition(EXPEDITIONS.escort, strong).lifestock).toBeGreaterThan(
      projectExpedition(EXPEDITIONS.escort, weak).lifestock,
    )
  })

  it('系数有上下限 —— 强队不能把这条线玩成印钞机', () => {
    const god = roster(3).map(
      (f) => ({ ...f, properties: [999, 999, 999, 999, 999, 999] }) as Fighter,
    )
    const nobody = roster(3).map((f) => ({ ...f, properties: [0, 0, 0, 0, 0, 0] }) as Fighter)
    expect(squadQuality(god)).toBeLessThanOrEqual(1.6)
    expect(squadQuality(nobody)).toBeGreaterThanOrEqual(0.6)
  })
})

describe('awayFighterIds 是唯一口径', () => {
  it('把所有队伍的人合起来', () => {
    const a = startExpedition({ kind: 'escort', fighterIds: ['1', '2'], dayIndex: 1 })
    const b = startExpedition({ kind: 'garrison', fighterIds: ['3', '4', '5'], dayIndex: 1 })
    expect(awayFighterIds([a, b]).size).toBe(5)
  })

  it('没派人时是空集', () => {
    expect(awayFighterIds(undefined).size).toBe(0)
  })
})

describe('素质系数要落在有意义的区间', () => {
  it('一队普通货色不该贴在地板上 —— 否则「挑谁去」就不是选择了', () => {
    // 普通斗士 baseProperty=5，六维大致 2~8，均值 7 上下
    const commons = roster(2).map((f) => ({ ...f, properties: [7, 6, 5, 8, 7, 6] }) as Fighter)
    const q = squadQuality(commons)
    expect(q).toBeGreaterThan(0.6)
    expect(q).toBeLessThan(1.0)
  })

  it('一队天才明显更值钱', () => {
    const genius = roster(2).map((f) => ({ ...f, properties: [20, 18, 16, 17, 19, 21] }) as Fighter)
    expect(squadQuality(genius)).toBeGreaterThan(1.3)
  })
})

describe('抓俘虏', () => {
  const captive = (rare: RareType) => generateFighter(new Rng(99), { rare })

  it('护商不抓人 —— 跟着商队走的人不干这个', () => {
    const fs = roster(2)
    const out = resolveExpeditions({
      expeditions: [
        { id: 'x', kind: 'escort', fighterIds: fs.map((f) => f.id), startedDay: 1, returnsDay: 2 },
      ],
      fighters: fs,
      dayIndex: 2,
      rng: rigged(0),
      freeBeds: 10,
      spawnCaptive: captive,
    })
    expect(out.outcomes[0].captives).toHaveLength(0)
  })

  it('劫掠必中时每个活人押回一个', () => {
    const fs = roster(4)
    const out = resolveExpeditions({
      expeditions: [
        { id: 'x', kind: 'raid', fighterIds: fs.map((f) => f.id), startedDay: 1, returnsDay: 2 },
      ],
      fighters: fs,
      dayIndex: 2,
      // next() 恒为 0：死亡判定也必中，所以先用一个「不死但抓得到」的序列
      rng: {
        next: seq(SAFE_THEN_CAPTURE),
        int: () => 1,
      } as unknown as Rng,
      freeBeds: 10,
      spawnCaptive: captive,
    })
    expect(out.outcomes[0].died).toHaveLength(0)
    expect(out.outcomes[0].captives.length).toBeGreaterThan(0)
    expect(out.fighters.length).toBeGreaterThan(fs.length)
  })

  it('**没床位就当场折成钱** —— 宿舍上限不能是摆设', () => {
    const fs = roster(4)
    const out = resolveExpeditions({
      expeditions: [
        { id: 'x', kind: 'raid', fighterIds: fs.map((f) => f.id), startedDay: 1, returnsDay: 2 },
      ],
      fighters: fs,
      dayIndex: 2,
      rng: {
        next: seq(SAFE_THEN_CAPTURE),
        int: () => 1,
      } as unknown as Rng,
      freeBeds: 0,
      spawnCaptive: captive,
    })
    expect(out.outcomes[0].captives).toHaveLength(0)
    expect(out.outcomes[0].sold.length).toBeGreaterThan(0)
    expect(out.gold).toBeGreaterThan(0)
    expect(out.fighters).toHaveLength(fs.length)
  })

  it('没给 spawnCaptive 就不抓 —— domain 不认识随机源', () => {
    const fs = roster(4)
    const out = resolveExpeditions({
      expeditions: [
        { id: 'x', kind: 'raid', fighterIds: fs.map((f) => f.id), startedDay: 1, returnsDay: 2 },
      ],
      fighters: fs,
      dayIndex: 2,
      rng: rigged(0.99),
      freeBeds: 10,
    })
    expect(out.outcomes[0].captives).toHaveLength(0)
  })

  it('俘虏里没有众神化身 —— 免费的路不该同时是最好的路', () => {
    expect(CAPTIVE_RARE_WEIGHTS.find((w) => w.type === '众神化身')).toBeUndefined()
  })

  it('俘虏的稀有度明显差于奴隶市场的存货', () => {
    const total = CAPTIVE_RARE_WEIGHTS.reduce((s, w) => s + w.weight, 0)
    const goodCaptive = (CAPTIVE_RARE_WEIGHTS.find((w) => w.type === '天才')?.weight ?? 0) / total
    const goodMarket =
      (MARKET.rareWeights.find((w) => w.type === '天才')?.weight ?? 0) /
      MARKET.rareWeights.reduce((s, w) => s + w.weight, 0)
    expect(goodCaptive).toBeLessThan(goodMarket)
  })
})

/** 4 人全员平安（8 次判定）之后，4 次必中的俘虏判定。 */
const SAFE_THEN_CAPTURE = [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0, 0, 0, 0]

/** 按顺序吐出一串 next() 值，用完了停在最后一个。 */
function seq(values: number[]): () => number {
  let i = 0
  return () => values[Math.min(i++, values.length - 1)]
}
