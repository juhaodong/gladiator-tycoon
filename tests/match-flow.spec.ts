// 办赛全流程：报名/自办 → 看得见对手 → 开赛 → 看台 → 结算落存档。
// 这条链路是 docs/06 §3.2.2 的"筹办流程"，UI 只是把它显示出来。

import { describe, expect, it } from 'vitest'

import { TIER_AUDIENCE } from '../src/data/audience'
import { generateFighter } from '../src/domain/fighter/generate'
import { hostedMatch, generateDaySchedule } from '../src/domain/progression'
import { Rng } from '../src/domain/rng'
import type { Save } from '../src/models/Save'
import type { SaveRepository } from '../src/repositories/SaveRepository'
import { BattleService } from '../src/services/BattleService'
import { MatchService } from '../src/services/MatchService'
import { SaveService, emptySave } from '../src/services/SaveService'

class MemorySaveRepository implements SaveRepository {
  private db = new Map<string, Save>()
  async load(ownerId: string) {
    return this.db.get(ownerId) ?? null
  }
  async upsert(save: Save) {
    this.db.set(save.ownerId, save)
  }
  async delete(ownerId: string) {
    this.db.delete(ownerId)
  }
}

function makeSave(fighterCount: number): Save {
  const rng = new Rng(2024)
  const save = emptySave('owner-1', '测试经理')
  save.fighters = Array.from({ length: fighterCount }, () => generateFighter(rng))
  return save
}

function services() {
  const saves = new SaveService(new MemorySaveRepository())
  return { matches: new MatchService(), battles: new BattleService(saves), saves }
}

const daily = (save: Save) =>
  generateDaySchedule(save.ownerId, save.manager.dayIndex).find((m) => m.tier === 'daily')!

describe('报名前看得见对手', () => {
  it('预览就带着对手名单、到场人数与战力对比', () => {
    const { matches } = services()
    const save = makeSave(3)
    const preview = matches.preview({
      save,
      match: daily(save),
      blueIds: [save.fighters[0].id],
      hosted: false,
      ticket: 'standard',
      seed: 123,
    })
    expect(preview.plan.redRoster).toHaveLength(1)
    expect(preview.plan.redRoster[0].name).toBeTruthy()
    expect(preview.plan.attendance).toBeGreaterThan(0)
    expect(preview.bluePower).toBeGreaterThan(0)
    expect(preview.redPower).toBeGreaterThan(0)
  })

  it('同 seed 必得同一批对手与同一个到场数；换 seed 才换人', () => {
    const { matches } = services()
    const save = makeSave(3)
    const args = {
      save,
      match: daily(save),
      blueIds: [save.fighters[0].id],
      hosted: false as const,
      ticket: 'standard' as const,
    }
    const a = matches.preview({ ...args, seed: 123 })
    const b = matches.preview({ ...args, seed: 123 })
    const c = matches.preview({ ...args, seed: 456 })
    expect(b.plan.attendance).toBe(a.plan.attendance)
    expect(b.plan.redRoster.map((f) => f.name)).toEqual(a.plan.redRoster.map((f) => f.name))
    expect(c.plan.redRoster.map((f) => f.name)).not.toEqual(a.plan.redRoster.map((f) => f.name))
  })

  it('改票价不换对手，只改到场人数', () => {
    const { matches } = services()
    const save = makeSave(2)
    const base = matches.preview({
      save,
      match: daily(save),
      blueIds: [save.fighters[0].id],
      hosted: true,
      ticket: 'standard',
      seed: 77,
    })
    const pricier = matches.preview({
      save,
      match: daily(save),
      blueIds: [save.fighters[0].id],
      hosted: true,
      ticket: 'premium',
      seed: 77,
      redRoster: base.plan.redRoster,
    })
    expect(pricier.plan.redRoster).toEqual(base.plan.redRoster)
    expect(pricier.plan.attendance).toBeLessThan(base.plan.attendance)
  })
})

describe('开赛 → 结算 → 落存档', () => {
  it('报名页看到的到场人数就是结算用的人数，金币/观众/口碑一起落盘', async () => {
    const { matches, battles } = services()
    const save = makeSave(2)
    const before = { ...save.manager }

    const { plan } = matches.preview({
      save,
      match: daily(save),
      blueIds: [save.fighters[0].id],
      hosted: false,
      ticket: 'standard',
      seed: 4321,
    })

    const {
      save: after,
      settlement,
      crowd,
    } = await battles.start({
      save,
      plan,
      startMood: matches.startMood(save, plan.ticket),
    })

    expect(settlement.show?.attendance).toBe(plan.attendance)
    expect(after.manager.gold).toBe(before.gold + settlement.gold)
    expect(after.manager.audience).toBe(settlement.show!.audienceAfter)
    expect(after.manager.satisfaction).toBe(settlement.show!.satisfaction)
    // 看台确实在这场战斗里说了话
    expect(crowd.reactions.length).toBeGreaterThan(0)
    expect(crowd.moodAt.length).toBe(settlement.show ? crowd.moodAt.length : 0)
    // 这一场今天不能再打
    expect(after.playedMatchIds).toContain(plan.match.id)
  })

  it('自办主场：付不起主办费就不许开赛', async () => {
    const { matches, battles } = services()
    const save = makeSave(1)
    save.manager.gold = 10
    const { plan } = matches.preview({
      save,
      match: hostedMatch('daily', save.manager.dayIndex),
      blueIds: [save.fighters[0].id],
      hosted: true,
      ticket: 'standard',
      seed: 9,
    })
    await expect(
      battles.start({ save, plan, startMood: matches.startMood(save, plan.ticket) }),
    ).rejects.toThrow(/主办费/)
  })

  it('自办一场小赛：门票进账，主办费出账', async () => {
    const { matches, battles } = services()
    const save = makeSave(2)
    const { plan } = matches.preview({
      save,
      match: hostedMatch('daily', save.manager.dayIndex),
      blueIds: [save.fighters[0].id],
      hosted: true,
      ticket: 'cheap',
      seed: 555,
    })
    const { settlement } = await battles.start({
      save,
      plan,
      startMood: matches.startMood(save, plan.ticket),
    })
    expect(settlement.show!.ticketNet).toBeGreaterThan(0)
    expect(settlement.show!.hostCost).toBe(TIER_AUDIENCE.daily.hostCost)
    expect(settlement.lines.some((l) => l.label.includes('门票分成'))).toBe(true)
  })
})
