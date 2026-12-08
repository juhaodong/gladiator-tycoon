// 经营主界面区域的多语言回归：
//   1. data/ 里赛事 / 社会地位 / 票价 / 看台的每一条在 en、de 都有译文
//   2. domain 给出的结构化文本（报名门槛、赛后结算、账本注释、到场因素、看台台词）
//      在 zh 下与原来的中文逐字一致，在 en / de 下没有汉字、没有没填的占位符
//   3. 本区域界面文案在 en / de 下没有汉字

import { describe, expect, it } from 'vitest'

import { CROWD_MOOD, REACTION_LINES, TICKET_PRICES, getTicketPrice } from '../src/data/audience'
import { SOCIAL_STATUS_TIERS } from '../src/data/progression'
import { TOURNAMENTS, type MatchTier } from '../src/data/tournaments'
import { estimateAttendance, seatsFor } from '../src/domain/audience/attendance'
import { runCrowd } from '../src/domain/audience/crowd'
import { runBattle } from '../src/domain/combat'
import { generateFighter } from '../src/domain/fighter/generate'
import {
  buildLedger,
  checkEligibility,
  generateDaySchedule,
  hostedMatch,
  settleBattle,
  type FacilityLevels,
} from '../src/domain/progression'
import { Rng } from '../src/domain/rng'
import { MESSAGES, createTranslator, interpolate, type Locale, type MessageKey } from '../src/i18n'
import {
  ARENA_GLOSSARY,
  arenaText,
  crowdLineText,
  eligibilityText,
  settlementLineText,
  tierName,
} from '../src/i18n/glossary/arena'
import type { Fighter } from '../src/models/Fighter'
import type { Manager } from '../src/models/Manager'

const CJK = /[一-鿿]/
const PLACEHOLDER = /\{\w+\}/
const FOREIGN: Exclude<Locale, 'zh'>[] = ['en', 'de']
const ALL: Locale[] = ['zh', 'en', 'de']

function clean(texts: readonly string[]) {
  expect(texts.length).toBeGreaterThan(0)
  for (const t of texts) {
    expect(t, t).not.toMatch(CJK)
    expect(t, t).not.toMatch(PLACEHOLDER)
  }
}

function manager(patch: Partial<Manager> = {}): Manager {
  return {
    name: '测试经理',
    age: 28,
    gold: 5000,
    lifestock: 500,
    prestige: 0,
    influence: 0,
    audience: 100,
    socialStatus: 1,
    dayIndex: 1,
    ...patch,
  }
}

function roster(n: number, seed = 42): Fighter[] {
  const rng = new Rng(seed)
  return Array.from({ length: n }, () => generateFighter(rng))
}

describe('数据表覆盖', () => {
  for (const locale of FOREIGN) {
    it(`${locale}: 赛事档次`, () => {
      const out: string[] = []
      for (const def of Object.values(TOURNAMENTS)) {
        const name = arenaText(locale, 'tournament', def.tier, def.label)
        const blurb = arenaText(locale, 'tournament', def.tier, def.blurb, 'blurb')
        expect(name).not.toBe(def.label)
        expect(blurb).not.toBe(def.blurb)
        // 按中文原文反查也要能查到
        expect(arenaText(locale, 'tournament', 'unknown', def.label)).toBe(name)
        out.push(name, blurb, tierName(locale, def.tier))
      }
      clean(out)
    })

    it(`${locale}: 社会地位称号`, () => {
      const out: string[] = []
      for (const t of SOCIAL_STATUS_TIERS) {
        const byLevel = arenaText(locale, 'progression', String(t.level), t.title)
        expect(byLevel).not.toBe(t.title)
        expect(arenaText(locale, 'progression', t.title, t.title)).toBe(byLevel)
        out.push(byLevel)
      }
      clean(out)
    })

    it(`${locale}: 票价、气氛档位、反应种类`, () => {
      const out: string[] = []
      for (const tp of TICKET_PRICES) {
        out.push(arenaText(locale, 'audience', tp.id, tp.name))
        out.push(arenaText(locale, 'audience', tp.id, tp.desc, 'desc'))
      }
      for (const b of CROWD_MOOD.BANDS) {
        const label = arenaText(locale, 'audience', b.label, b.label)
        expect(label).not.toBe(b.label)
        out.push(label)
      }
      for (const kind of Object.keys(REACTION_LINES)) {
        out.push(arenaText(locale, 'audience', kind, kind))
      }
      clean(out)
    })

    it(`${locale}: 看台台词与中文逐条对应，{name} 一个不少`, () => {
      const g = ARENA_GLOSSARY[locale]
      for (const [kind, zhLines] of Object.entries(REACTION_LINES)) {
        const lines = g.reactionLines[kind as keyof typeof REACTION_LINES]
        expect(lines.length, kind).toBe(zhLines.length)
        zhLines.forEach((zh, i) => {
          expect(lines[i].includes('{name}'), `${kind}.${i}`).toBe(zh.includes('{name}'))
          expect(arenaText(locale, 'reaction', `${kind}.${i}`, zh, 'text')).toBe(lines[i])
          expect(lines[i]).not.toMatch(CJK)
        })
      }
    })
  }
})

describe('报名门槛', () => {
  it('所有原因：zh 逐字一致，en / de 可读', () => {
    const empty = { ...manager(), influence: 0, prestige: 0, socialStatus: 1 }
    const out: string[] = []
    let codes = new Set<string>()
    for (const tier of Object.keys(TOURNAMENTS) as MatchTier[]) {
      const m = hostedMatch(tier, 1)
      const el = checkEligibility(m, empty, roster(1), [m.id])
      expect(el.details.length).toBe(el.reasons.length)
      el.details.forEach((d, i) => {
        expect(eligibilityText('zh', d)).toBe(el.reasons[i])
        for (const locale of FOREIGN) out.push(eligibilityText(locale, d))
      })
      codes = new Set([...codes, ...el.details.map((d) => d.code)])
    }
    // 自办一天一场：办过一档，再办另一档就被拦下
    const other = checkEligibility(hostedMatch('weekly', 1), empty, roster(1), [
      hostedMatch('daily', 1).id,
    ])
    other.details.forEach((d, i) => {
      expect(eligibilityText('zh', d)).toBe(other.reasons[i])
      for (const locale of FOREIGN) out.push(eligibilityText(locale, d))
    })
    codes = new Set([...codes, ...other.details.map((d) => d.code)])
    // 声望门槛眼下没有档次在用，但文案仍要齐（改回门槛的那天不至于露馅）
    const pr = { code: 'prestige' as const, need: 500, have: 0 }
    expect(eligibilityText('zh', pr)).toBe('声望需 500（现有 0）')
    for (const locale of FOREIGN) out.push(eligibilityText(locale, pr))
    codes.add('prestige')
    expect([...codes].sort()).toEqual(
      ['hostedToday', 'influence', 'played', 'prestige', 'socialStatus', 'squad'].sort(),
    )
    clean(out)
  })
})

describe('赛后结算明细', () => {
  it('zh 与 label 一致，en / de 可读', () => {
    const out: string[] = []
    let n = 0
    for (const tier of Object.keys(TOURNAMENTS) as MatchTier[]) {
      for (const winner of ['blue', 'red', 'draw'] as const) {
        for (const hosted of [true, false]) {
          const s = settleBattle({
            tier,
            winner,
            blueCount: 2,
            blueDeaths: 1,
            blueSurrenders: 1,
            rng: new Rng(n++),
            show: {
              hosted,
              attendance: 300,
              ticket: 'standard',
              excitement: 70,
              audience: 100,
              satisfaction: 50,
              audienceCap: 500,
              level: 2,
              hostCost: 200,
            },
          })
          for (const l of s.lines) {
            expect(l.key, l.label).toBeDefined()
            expect(settlementLineText('zh', l)).toBe(l.label)
            for (const locale of FOREIGN) out.push(settlementLineText(locale, l))
          }
        }
      }
    }
    clean(out)
  })
})

describe('账本', () => {
  const cases = [
    {
      facilities: { arena: 1, smithy: 1, kitchen: 1, brothel: 3 } as FacilityLevels,
      lifestock: 500,
    },
    { facilities: { arena: 2, training: 2, infirmary: 1 } as FacilityLevels, lifestock: -10 },
  ]
  it('每条注释都有结构化版本：zh 逐字一致，en / de 可读', () => {
    const out: string[] = []
    let seen = 0
    for (const c of cases) {
      for (const estateTier of [0, 2]) {
        const l = buildLedger({
          manager: manager({ lifestock: c.lifestock, estateTier, dayIndex: 7 }),
          fighters: roster(6),
          facilities: c.facilities,
          debt: { amount: 12345, since: 1, dueDay: 20 },
          openMatches: generateDaySchedule('owner', 7),
        })
        for (const line of l.lines) {
          if (!line.note) continue
          seen++
          expect(line.notes, line.key).toBeDefined()
          for (const locale of ALL) {
            const tr = createTranslator(locale)
            const text = line
              .notes!.map((n) => tr.t(`ledger.note.${n.key}` as MessageKey, n.params))
              .join(tr.t('ledger.noteSep'))
            if (locale === 'zh') expect(text).toBe(line.note)
            else out.push(text)
          }
        }
        for (const b of l.matches.breakdown) {
          expect(b.label).toBe(TOURNAMENTS[b.tier].label)
          for (const locale of FOREIGN) out.push(tierName(locale, b.tier))
        }
      }
    }
    expect(seen).toBeGreaterThan(3)
    clean(out)
  })
})

describe('到场因素', () => {
  it('每个因素都带 key', () => {
    for (const hosted of [true, false]) {
      const a = estimateAttendance({
        fanbase: 100,
        satisfaction: 50,
        seats: seatsFor(200),
        hype: 1,
        ticket: getTicketPrice('premium'),
        hosted,
        roster: roster(2),
        seed: 9,
      })
      for (const f of a.factors) expect(f.key, f.label).toBeDefined()
      expect(a.factors.some((f) => f.key === 'away')).toBe(!hosted)
    }
  })
})

describe('看台台词', () => {
  it('zh 原样，en / de 按下标重拼、名字换成当地写法', async () => {
    const out: string[] = []
    for (let s = 1; s <= 6; s++) {
      const [blue, red] = [generateFighter(new Rng(s * 11)), generateFighter(new Rng(s * 17))]
      const { events } = await runBattle({ blueRoster: [blue], redRoster: [red], seed: s })
      const crowd = runCrowd({ events, roster: [blue, red], seed: s })
      const names = new Map([
        [blue.id, blue.name],
        [red.id, red.name],
      ])
      for (const r of crowd.reactions) {
        expect(crowdLineText('zh', r, (id) => names.get(id)!)).toBe(r.text)
        for (const locale of FOREIGN) {
          const tr = createTranslator(locale)
          out.push(crowdLineText(locale, r, (id) => tr.givenName(names.get(id)!)))
        }
      }
    }
    clean(out)
  })
})

describe('界面文案', () => {
  const NAMESPACES = [
    'signIn',
    'home',
    'dayReport',
    'statusBar',
    'stamp',
    'bankrupt',
    'calendar',
    'schedule',
    'matchDlg',
    'ledger',
    'debt',
  ] as const

  function leaves(node: unknown, path: string, acc: [string, string][]) {
    if (typeof node === 'string') acc.push([path, node])
    else if (node && typeof node === 'object') {
      for (const [k, v] of Object.entries(node)) leaves(v, `${path}.${k}`, acc)
    }
    return acc
  }

  for (const locale of FOREIGN) {
    it(`${locale}: 没有汉字，占位符与 zh 一致`, () => {
      for (const ns of NAMESPACES) {
        const zh = new Map(leaves(MESSAGES.zh[ns], ns, []))
        for (const [path, text] of leaves(MESSAGES[locale][ns], ns, [])) {
          expect(text, path).not.toMatch(CJK)
          const want = (zh.get(path) ?? '').match(/\{\w+\}/g)?.sort() ?? []
          const got = text.match(/\{\w+\}/g)?.sort() ?? []
          expect([...new Set(got)], path).toEqual([...new Set(want)])
          // 填满所有占位符后不应再剩花括号
          const filled = interpolate(text, Object.fromEntries(want.map((p) => [p.slice(1, -1), 1])))
          expect(filled, path).not.toMatch(PLACEHOLDER)
        }
      }
    })
  }
})
