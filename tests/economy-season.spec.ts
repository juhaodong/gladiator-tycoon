// 一整季的经济回归：一个「照常玩」的经理，用真实的 services + 引擎跑满 30 天。
//
// 照常玩 = 开局招三个人；每天打能报的受邀比赛、自办一场；有钱就建训练机构、
// 每天把名额练满；粮快没了买块地；竞技场有余钱就扩；人少于四个就补。
//
// 守的是「理顺经济」那一轮（docs/99 §7.26）定下的几条线：
//   - 照常玩不破产
//   - 第一季里够得着月度锦标（社会地位 3 级）
//   - 钱不会多到没处花：第 30 天前金币不会滚到五位数后半
//   - 变强有用：对手一半看档次，练过的人战力真的涨了

import { describe, expect, it } from 'vitest'

import type { MatchTier } from '../src/data/tournaments'
import { TOURNAMENTS } from '../src/data/tournaments'
import { generateFighter } from '../src/domain/fighter/generate'
import {
  busyFighterIds,
  checkEligibility,
  generateDaySchedule,
  hostedMatch,
  levelOf,
  quoteTraining,
} from '../src/domain/progression'
import { fighterPower, opponentTarget } from '../src/domain/progression/opponents'
import { Rng } from '../src/domain/rng'
import type { Save } from '../src/models/Save'
import type { SaveRepository } from '../src/repositories/SaveRepository'
import { BattleService } from '../src/services/BattleService'
import { MatchService } from '../src/services/MatchService'
import { RecruitService } from '../src/services/RecruitService'
import { SaveService } from '../src/services/SaveService'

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

interface DayLog {
  day: number
  gold: number
  prestige: number
  status: number
}

async function playSeason(owner: string, days = 30): Promise<{ save: Save; log: DayLog[] }> {
  const saves = new SaveService(new Mem())
  const battles = new BattleService(saves)
  const matches = new MatchService()
  const recruits = new RecruitService(saves)
  let save = await saves.loadOrCreate(owner, 'sim')
  for (let i = 0; i < 3; i++) save = (await recruits.recruit(save, 1000 + i)).save
  const log: DayLog[] = []
  let seed = 1

  for (let day = 1; day <= days && save.bankruptAt === undefined; day++) {
    const list = [
      ...generateDaySchedule(save.ownerId, save.manager.dayIndex).map((m) => ({
        m,
        hosted: false,
      })),
      ...(['daily', 'weekly'] as MatchTier[]).map((t) => ({
        m: hostedMatch(t, save.manager.dayIndex),
        hosted: true,
      })),
    ]
    for (const { m, hosted } of list) {
      const busy = busyFighterIds(save)
      if (
        !checkEligibility(
          m,
          save.manager,
          save.fighters,
          save.playedMatchIds ?? [],
          save.listings,
          busy,
        ).ok
      )
        continue
      const pick = save.fighters
        .filter((f) => f.status === 'healthy' && !busy.has(f.id))
        .sort((a, b) => fighterPower(b) - fighterPower(a))
        .slice(0, m.def.squadSize)
        .map((f) => f.id)
      const { plan } = matches.preview({
        save,
        match: m,
        blueIds: pick,
        hosted,
        ticket: 'standard',
        seed: seed++,
      })
      save = (await battles.start({ save, plan, startMood: matches.startMood(save, 'standard') }))
        .save
    }

    if (levelOf(save.facilities, 'training') === 0 && save.manager.gold > 1500)
      save = await saves.upgradeFacility(save, 'training')
    for (const f of save.fighters) {
      let best: { t: number | 'weapon'; c: number } | null = null
      for (const t of [0, 1, 3, 4, 5, 'weapon'] as const) {
        const q = quoteTraining(save, f, t)
        if (q.ok && save.manager.gold - q.cost > 600 && (!best || q.cost < best.c))
          best = { t, c: q.cost }
      }
      if (best) save = await saves.trainFighter(save, f.id, best.t)
    }
    if (levelOf(save.facilities, 'arena') === 1 && save.manager.gold > 3500)
      save = await saves.upgradeFacility(save, 'arena')
    if (
      (save.manager.estateTier ?? 0) === 0 &&
      save.manager.lifestock < 150 &&
      save.manager.gold > 1500
    )
      save = await saves.expandEstate(save)
    while (save.fighters.length < 4 && save.manager.gold > 700)
      save = (await recruits.recruit(save, 5000 + day)).save

    save = (await saves.advanceDay(save, () => generateFighter(new Rng(day)))).save
    log.push({
      day,
      gold: save.manager.gold,
      prestige: save.manager.prestige,
      status: save.manager.socialStatus,
    })
  }
  return { save, log }
}

describe('一整季照常玩', () => {
  it('不破产、第一季够得着月度锦标、钱不会滚成天文数字', async () => {
    for (const owner of ['season-a', 'season-b', 'season-c']) {
      const { save, log } = await playSeason(owner)
      expect(save.bankruptAt, owner).toBeUndefined()
      // 社会地位 3 级（月度锦标的门槛）在第一季里够得着
      expect(Math.max(...log.map((d) => d.status)), owner).toBeGreaterThanOrEqual(3)
      // 终局赛前一天的金币：有余钱可花，但不至于无处可花
      const eve = log.find((d) => d.day === 29)!
      expect(eve.gold, owner).toBeGreaterThan(2000)
      expect(eve.gold, owner).toBeLessThan(45000)
    }
  }, 120000)
})

describe('两季照常玩（赛季循环，docs/99 §7.30）', () => {
  it('第二季场子变大也不破产；第一季落幕记了一条，评级不全是 F', async () => {
    const ratings: string[] = []
    for (const owner of ['season-a', 'season-c']) {
      const { save } = await playSeason(owner, 60)
      expect(save.bankruptAt, owner).toBeUndefined()
      expect(
        save.seasons?.map((r) => r.season),
        owner,
      ).toEqual([1, 2])
      ratings.push(...save.seasons!.map((r) => r.rating))
    }
    expect(ratings.some((r) => r !== 'F')).toBe(true)
  }, 120000)
})

describe('对手强度一半看档次', () => {
  it('同一档：你越强，对手只跟着涨一部分 —— 比值在变小', () => {
    const def = TOURNAMENTS.daily
    const weak = opponentTarget({
      targetPower: 70,
      powerMult: def.opponentPower,
      basePower: def.basePower,
    })
    const strong = opponentTarget({
      targetPower: 170,
      powerMult: def.opponentPower,
      basePower: def.basePower,
    })
    expect(strong).toBeGreaterThan(weak)
    expect(strong / 170).toBeLessThan(weak / 70)
  })

  it('档次越高，同一个人面对的对手越强', () => {
    const tiers: MatchTier[] = ['daily', 'weekly', 'monthly', 'invitational', 'finale']
    const t = tiers.map((k) =>
      opponentTarget({
        targetPower: 110,
        powerMult: TOURNAMENTS[k].opponentPower,
        basePower: TOURNAMENTS[k].basePower,
      }),
    )
    for (let i = 1; i < t.length; i++) expect(t[i]).toBeGreaterThan(t[i - 1])
  })
})
