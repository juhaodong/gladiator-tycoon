// 赛季循环（docs/06 §6、docs/99 §7.30）。守的是：
//   - 第 30 天收工才落幕，落幕一次只记一条；流水清零、从当前声望开季
//   - 评级看这一季净挣的声望，不看累计
//   - 赏赐挑一次、发一次；名师指点不越训练上限
//   - 新一季的场子更大，名帖上的彩头就是结算的彩头
//   - 第二、三季的剧情按季触发，结局两两互斥

import { describe, expect, it } from 'vitest'

import { RATING_TIERS, SEASON_BOONS } from '../src/data/season'
import { SEASON_DAYS, TOURNAMENTS } from '../src/data/tournaments'
import { generateFighter } from '../src/domain/fighter/generate'
import {
  claimSeason,
  closeSeasonIfDue,
  generateDaySchedule,
  hostedMatch,
  legendWall,
  markSeen,
  pendingBeat,
  pendingSeasonReview,
  ratingFor,
  seasonDef,
  settleBattle,
  trainingCap,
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

function withFighters(n: number, day = SEASON_DAYS): Save {
  const s = emptySave('season-owner', '测试')
  s.manager = { ...s.manager, dayIndex: day, gold: 50000, lifestock: 5000 }
  s.fighters = Array.from({ length: n }, (_, i) => {
    const f = generateFighter(new Rng(100 + i))
    return { ...f, record: { fights: 5, wins: i, goldEarned: 0 } }
  })
  return s
}

describe('评级', () => {
  it('按净挣声望分档，门槛递增', () => {
    for (let i = 1; i < RATING_TIERS.length; i++)
      expect(RATING_TIERS[i].minPrestige).toBeGreaterThan(RATING_TIERS[i - 1].minPrestige)
    expect(ratingFor(0)).toBe('F')
    expect(ratingFor(RATING_TIERS[2].minPrestige)).toBe(RATING_TIERS[2].rating)
    expect(ratingFor(999999)).toBe('S')
  })
})

describe('落幕', () => {
  it('第 30 天收工落幕：记一条、流水清零、从当前声望开季、弹结算', async () => {
    const saves = new SaveService(new Mem())
    let s = withFighters(3)
    s.manager.prestige = 900
    s.season = { prestige0: 300, fights: 20, wins: 15, purse: 4000, fallen: 1 }
    s = (await saves.advanceDay(s, () => generateFighter(new Rng(9)))).save
    expect(s.manager.dayIndex).toBe(SEASON_DAYS + 1)
    expect(s.seasons).toHaveLength(1)
    const rec = s.seasons![0]
    expect(rec).toMatchObject({ season: 1, prestige: 600, fights: 20, wins: 15, purse: 4000 })
    expect(rec.rating).toBe(ratingFor(600))
    // 头牌是胜场最多的那个
    expect(rec.champion?.id).toBe(s.fighters[2].id)
    expect(s.season).toEqual({ prestige0: 900, fights: 0, wins: 0, purse: 0, fallen: 0 })
    expect(pendingSeasonReview(s)?.season).toBe(1)
  })

  it('不是第 30 天收工就不落幕；同一季不会记两次', () => {
    const mid = withFighters(1, 12)
    expect(closeSeasonIfDue({ ...mid, manager: { ...mid.manager, dayIndex: 13 } }, 12)).toEqual({
      ...mid,
      manager: { ...mid.manager, dayIndex: 13 },
    })
    const s = withFighters(1)
    const once = closeSeasonIfDue({ ...s, manager: { ...s.manager, dayIndex: 31 } }, 30)
    expect(closeSeasonIfDue(once, 30)).toBe(once)
  })
})

describe('赏赐', () => {
  function closed(): Save {
    const s = withFighters(2)
    s.manager.prestige = RATING_TIERS[3].minPrestige
    return closeSeasonIfDue({ ...s, manager: { ...s.manager, dayIndex: 31 } }, 30)
  }

  it('城邦拨款按评级发金币，只发一次', () => {
    const s = closed()
    const out = claimSeason(s, 1, 'grant')
    expect(out.manager.gold).toBe(s.manager.gold + SEASON_BOONS.grant[3])
    expect(pendingSeasonReview(out)).toBeUndefined()
    expect(claimSeason(out, 1, 'favor')).toBe(out)
  })

  it('元老的人情发影响力', () => {
    const s = closed()
    expect(claimSeason(s, 1, 'favor').manager.influence).toBe(
      s.manager.influence + SEASON_BOONS.favor[3],
    )
  })

  it('名师指点涨主武器，不越训练上限', () => {
    const s = closed()
    const f = s.fighters[0]
    const cap = trainingCap(f, 'weapon')
    const capped = { ...s, fighters: s.fighters.map((x) => ({ ...x })) }
    const prof = [...capped.fighters[1].proficiencies] as unknown as number[]
    prof[capped.fighters[1].preferredWeapon] = trainingCap(capped.fighters[1], 'weapon')
    capped.fighters[1] = {
      ...capped.fighters[1],
      proficiencies: prof as unknown as Save['fighters'][number]['proficiencies'],
    }
    const out = claimSeason(capped, 1, 'drill')
    expect(out.fighters[0].proficiencies[f.preferredWeapon]).toBe(
      Math.min(cap, f.proficiencies[f.preferredWeapon] + SEASON_BOONS.drill[3]),
    )
    expect(out.fighters[1].proficiencies[out.fighters[1].preferredWeapon]).toBe(
      trainingCap(out.fighters[1], 'weapon'),
    )
  })

  it('传奇墙列出每季头牌，新的在前', () => {
    const s = claimSeason(closed(), 1, 'grant')
    const wall = legendWall(s)
    expect(wall).toHaveLength(1)
    expect(wall[0].season).toBe(1)
  })
})

describe('新一季的场子更大', () => {
  it('第一季原表；之后对手和彩头逐季放大，声望不变', () => {
    expect(seasonDef('daily', 1)).toBe(TOURNAMENTS.daily)
    const s2 = seasonDef('weekly', 2)
    const s3 = seasonDef('weekly', 3)
    expect(s2.basePower).toBeGreaterThan(TOURNAMENTS.weekly.basePower)
    expect(s3.goldWinMax).toBeGreaterThan(s2.goldWinMax)
    expect(s3.prestigeWin).toBe(TOURNAMENTS.weekly.prestigeWin)
    // 封顶
    expect(seasonDef('daily', 50)).toEqual(seasonDef('daily', 6))
  })

  it('赛程和自办都用这一季的表', () => {
    const d = SEASON_DAYS + 3
    for (const m of generateDaySchedule('o', d)) expect(m.def).toEqual(seasonDef(m.tier, 2))
    expect(hostedMatch('daily', d).def).toEqual(seasonDef('daily', 2))
  })

  it('名帖上的彩头就是结算的彩头', () => {
    const def = seasonDef('weekly', 3)
    const r = settleBattle({
      tier: 'weekly',
      def,
      winner: 'blue',
      blueCount: 2,
      blueDeaths: 0,
      blueSurrenders: 0,
      rng: new Rng(1),
    })
    expect(r.gold).toBeGreaterThanOrEqual(def.goldWinMin)
    expect(r.gold).toBeLessThanOrEqual(def.goldWinMax)
  })
})

describe('第二、三季的剧情', () => {
  function at(day: number, patch: (s: Save) => void = () => {}): Save {
    const s = withFighters(3, day)
    s.guide = { letterSeen: true }
    // 第一季的段落都当演过了
    s.story = {
      seen: [
        'prologue',
        'firstWin',
        'firstWeekly',
        'status3',
        'monthly',
        'finaleEve',
        'endingWon',
        'endingLost',
        'tipInjury',
        'tipGates',
        'tipFood',
        'tipTraining',
        'tipAudience',
        'tipBeds',
        'tipSeason',
      ],
      firstWinDay: 1,
      finale: 'won',
    }
    s.manager.socialStatus = 3
    patch(s)
    return s
  }

  it('第二季开季先演开场，瓦莱里娅接着登门（带一笔钱）', () => {
    let s = at(SEASON_DAYS + 3)
    expect(pendingBeat(s)?.id).toBe('s2Open')
    s = markSeen(s, 's2Open')
    expect(pendingBeat(s)?.id).toBe('s2Valeria')
    const gold = s.manager.gold
    s = markSeen(s, 's2Valeria')
    expect(s.manager.gold).toBe(gold + 1500)
  })

  it('第二季的终局赛结果记在 finales，不改第一季的结局；结局两两互斥', () => {
    let s = at(2 * SEASON_DAYS, (x) => {
      x.story!.seen!.push('s2Open', 's2Valeria', 's2Scheme')
    })
    expect(pendingBeat(s)?.id).toBe('s2FinaleEve')
    s = markSeen(s, 's2FinaleEve')
    s = { ...s, story: { ...s.story, finales: { '2': 'lost' } } }
    expect(pendingBeat(s)?.id).toBe('s2EndingLost')
    s = markSeen(s, 's2EndingLost')
    expect(s.story?.seen).toContain('s2EndingWon')
    expect(s.story?.finale).toBe('won')
  })

  it('第三季：开场 → 奥鲁斯（人情）→ 鲁弗斯服软', () => {
    let s = at(2 * SEASON_DAYS + 2)
    expect(pendingBeat(s)?.id).toBe('s3Open')
    s = markSeen(s, 's3Open')
    s = { ...s, manager: { ...s.manager, dayIndex: 2 * SEASON_DAYS + 10 } }
    expect(pendingBeat(s)?.id).toBe('s3Aulus')
    const inf = s.manager.influence
    s = markSeen(s, 's3Aulus')
    expect(s.manager.influence).toBe(inf + 20)
    s = { ...s, manager: { ...s.manager, dayIndex: 2 * SEASON_DAYS + 18 } }
    expect(pendingBeat(s)?.id).toBe('s3Rufus')
  })

  it('第四季没有新章节', () => {
    const s = at(3 * SEASON_DAYS + 3)
    expect(pendingBeat(s)).toBeUndefined()
  })
})

describe('经理手册的往事', () => {
  it('结局成对记进 seen，手册里只列真演了的那个', async () => {
    const { seenBeats } = await import('../src/domain/progression')
    const s = emptySave('o', '测试')
    s.story = {
      seen: ['endingWon', 'endingLost', 's2EndingWon', 's2EndingLost'],
      finale: 'lost',
      finales: { '2': 'won' },
    }
    const ids = seenBeats(s).map((b) => b.id)
    expect(ids).toEqual(expect.arrayContaining(['endingLost', 's2EndingWon']))
    expect(ids).not.toContain('endingWon')
    expect(ids).not.toContain('s2EndingLost')
  })
})
