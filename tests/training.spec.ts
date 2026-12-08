// 训练机构：花钱、花一天、涨一点。守的是三件事：
//   1. 练过的人当天不能上场（busyFighterIds）
//   2. 名额、上限、钱 —— 每一道闸都拦得住
//   3. 越往上练越贵

import { describe, expect, it } from 'vitest'

import { getRare } from '../src/data/rares'
import { TRAINING } from '../src/data/training'
import { generateFighter } from '../src/domain/fighter/generate'
import {
  applyTraining,
  busyFighterIds,
  checkEligibility,
  generateDaySchedule,
  quoteTraining,
  trainingCap,
  trainingSlotsLeft,
} from '../src/domain/progression'
import { Rng } from '../src/domain/rng'
import type { Save } from '../src/models/Save'
import type { SaveRepository } from '../src/repositories/SaveRepository'
import { SaveService, emptySave } from '../src/services/SaveService'

class Mem implements SaveRepository {
  db = new Map<string, Save>()
  async load(id: string) {
    return this.db.get(id) ?? null
  }
  async upsert(s: Save) {
    this.db.set(s.ownerId, s)
  }
  async delete(id: string) {
    this.db.delete(id)
  }
}

function withHall(level: 0 | 1 | 2 | 3 = 1, n = 2): Save {
  const s = emptySave('owner', '测试')
  const rng = new Rng(5)
  s.fighters = Array.from({ length: n }, () => generateFighter(rng, { rare: '普通' }))
  s.facilities = { ...s.facilities, training: level }
  return s
}

describe('训练报价', () => {
  it('没建训练机构就练不了', () => {
    const s = withHall(0)
    expect(quoteTraining(s, s.fighters[0], 0).blocks).toContain('noHall')
  })

  it('属性 +1，主武器 +2，越往上越贵', () => {
    const s = withHall(1)
    const f = s.fighters[0]
    // 挑最低的一项练，保证没到顶
    const low = f.properties.indexOf(Math.min(...f.properties))
    const q = quoteTraining(s, f, low)
    expect(q.ok).toBe(true)
    expect(q.after - q.before).toBe(TRAINING.attrGain)
    const up = applyTraining(f, low, s.manager.dayIndex)
    const q2 = quoteTraining({ ...s, manager: { ...s.manager, dayIndex: 2 } }, up, low)
    expect(q2.cost).toBeGreaterThan(q.cost)
    const w = applyTraining(f, 'weapon', 1)
    expect(w.proficiencies[f.preferredWeapon]).toBe(
      Math.min(trainingCap(f, 'weapon'), f.proficiencies[f.preferredWeapon] + TRAINING.profGain),
    )
  })

  it('上限 = 稀有度基线 × capMult，到顶就拦', () => {
    const s = withHall(1)
    const f = s.fighters[0]
    const cap = getRare(f.rare).baseProperty * TRAINING.capMult
    expect(trainingCap(f, 0)).toBe(cap)
    const maxed = { ...f, properties: [cap, cap, cap, cap, cap, cap] as const }
    expect(quoteTraining(s, maxed, 0).blocks).toContain('capped')
  })

  it('L1 一天一个名额；同一个人一天只能练一次', () => {
    const s = withHall(1)
    const a = applyTraining(s.fighters[0], 1, s.manager.dayIndex)
    const after = { ...s, fighters: [a, s.fighters[1]] }
    expect(trainingSlotsLeft(after)).toBe(0)
    expect(quoteTraining(after, a, 0).blocks).toContain('trainedToday')
    expect(quoteTraining(after, s.fighters[1], 0).blocks).toContain('noSlots')
    // 第二天名额回来
    const tomorrow = { ...after, manager: { ...after.manager, dayIndex: 2 } }
    expect(trainingSlotsLeft(tomorrow)).toBe(1)
  })

  it('钱不够就拦', () => {
    const s = withHall(1)
    s.manager.gold = 0
    expect(quoteTraining(s, s.fighters[0], 0).blocks).toContain('gold')
  })
})

describe('练过的人当天不能上场', () => {
  it('busyFighterIds 包含今天练过的人，点将时扣掉', () => {
    const s = withHall(1, 1)
    const daily = generateDaySchedule(s.ownerId, 1).find((m) => m.tier === 'daily')!
    expect(
      checkEligibility(daily, s.manager, s.fighters, [], s.listings, busyFighterIds(s)).ok,
    ).toBe(true)
    const t = { ...s, fighters: [applyTraining(s.fighters[0], 0, 1)] }
    expect(busyFighterIds(t).has(s.fighters[0].id)).toBe(true)
    expect(
      checkEligibility(daily, t.manager, t.fighters, [], t.listings, busyFighterIds(t)).ok,
    ).toBe(false)
  })
})

describe('SaveService.trainFighter', () => {
  it('扣钱、涨属性、记下引导标记', async () => {
    const svc = new SaveService(new Mem())
    const s = withHall(1)
    const f = s.fighters[0]
    const q = quoteTraining(s, f, 'weapon')
    const out = await svc.trainFighter(s, f.id, 'weapon')
    expect(out.manager.gold).toBe(s.manager.gold - q.cost)
    expect(out.fighters[0].proficiencies[f.preferredWeapon]).toBe(q.after)
    expect(out.fighters[0].trainedDay).toBe(s.manager.dayIndex)
    expect(out.guide?.trained).toBe(true)
    await expect(svc.trainFighter(out, f.id, 0)).rejects.toThrow()
  })
})
