// 庄园经营区域的多语言：data/ 每一条都有 en / de 译文；结构化原因与事件在中文下
// 与 domain 拼出来的字符串逐字一致，在 en / de 下不残留中文或未替换的占位符。

import { describe, expect, it } from 'vitest'

import { ESTATE_TIERS } from '../src/data/estate'
import { DAILY_EVENTS } from '../src/data/events'
import { EXPEDITIONS, EXPEDITION_ORDER } from '../src/data/expeditions'
import { FACILITIES, FACILITY_ORDER } from '../src/data/facilities'
import { ASK_TIERS, BARRACKS_TIERS } from '../src/data/roster'
import { generateFighter } from '../src/domain/fighter/generate'
import { checkBuy, marketStock } from '../src/domain/progression/market'
import { checkExpedition } from '../src/domain/progression/expedition'
import { rollDailyEvent } from '../src/domain/progression/events'
import { quoteEstate } from '../src/domain/progression/estate'
import { quoteUpgrade } from '../src/domain/progression/facilities'
import { guideProgress } from '../src/domain/progression/guide'
import { canTakeAnother, type LudusIssue } from '../src/domain/progression/roster'
import { Rng } from '../src/domain/rng'
import { createTranslator, MESSAGES, type Locale } from '../src/i18n'
import {
  ludusErrorText,
  ludusEventText,
  ludusIssue,
  ludusIssues,
  ludusText,
} from '../src/i18n/glossary/ludus'
import { ISSUE_TEXT, LUDUS_DATA } from '../src/i18n/glossary/ludus-data'
import type { Fighter } from '../src/models/Fighter'
import type { Manager } from '../src/models/Manager'
import { LudusError } from '../src/services/LudusError'
import { emptySave } from '../src/services/SaveService'

const CJK = /[一-鿿]/
const PLACEHOLDER = /\{\w+\}/
const FOREIGN: Exclude<Locale, 'zh'>[] = ['en', 'de']

function clean(s: string | undefined, where: string) {
  expect(s, where).toBeTruthy()
  expect(CJK.test(s!), `${where}: ${s}`).toBe(false)
}

function manager(patch: Partial<Manager> = {}): Manager {
  return {
    name: 'M',
    age: 28,
    gold: 100,
    lifestock: 500,
    prestige: 0,
    influence: 0,
    audience: 100,
    socialStatus: 1,
    dayIndex: 1,
    ...patch,
  }
}

function roster(n: number, seed = 7): Fighter[] {
  return Array.from({ length: n }, (_, i) => generateFighter(new Rng(seed * 100 + i)))
}

describe('ludus 数据表：每一条都有 en / de 译文', () => {
  for (const locale of FOREIGN) {
    const d = LUDUS_DATA[locale]

    it(`${locale}: 设施（名称 / 拉丁名 / 说明 / 三级效果）`, () => {
      for (const key of FACILITY_ORDER) {
        for (const f of ['name', 'latin', 'blurb', 'effect1', 'effect2', 'effect3']) {
          clean(d.facility[key]?.[f], `facility.${key}.${f}`)
        }
        // 经由 ludusText 也能拿到（含按中文名反查）
        const def = FACILITIES[key]
        expect(ludusText(locale, 'facility', def.name, def.name)).toBe(d.facility[key].name)
        def.tiers.forEach((tier, i) =>
          expect(ludusText(locale, 'facility', key, tier.effect, `effect${i + 1}`)).toBe(
            d.facility[key][`effect${i + 1}`],
          ),
        )
      }
    })

    it(`${locale}: 田产各档`, () => {
      ESTATE_TIERS.forEach((t, i) => {
        clean(d.estate[t.name]?.name, `estate.${t.name}.name`)
        clean(d.estate[t.name]?.blurb, `estate.${t.name}.blurb`)
        expect(ludusText(locale, 'estate', String(i), t.name)).toBe(d.estate[t.name].name)
      })
    })

    it(`${locale}: 远征（名称 / 说明 / 讣告句）`, () => {
      for (const k of EXPEDITION_ORDER) {
        for (const f of ['name', 'blurb', 'deathLine']) clean(d.expedition[k]?.[f], `exp.${k}.${f}`)
        const def = EXPEDITIONS[k]
        expect(ludusText(locale, 'expedition', k, def.label, 'label')).toBe(d.expedition[k].name)
        // 阵亡信只拿得到中文讣告句 —— 反查也要成立
        expect(ludusText(locale, 'expedition', def.deathLine, def.deathLine, 'deathLine')).toBe(
          d.expedition[k].deathLine,
        )
      }
    })

    it(`${locale}: 随机事件（标题 / 正文模板）`, () => {
      const allowed = new Set(['a', 'b', 'name', 'gold', 'amount', 'prestige', 'influence'])
      for (const e of DAILY_EVENTS) {
        clean(d.event[e.kind]?.name, `event.${e.kind}.name`)
        clean(d.event[e.kind]?.text, `event.${e.kind}.text`)
        expect(ludusText(locale, 'event', e.kind, e.title, 'title')).toBe(d.event[e.kind].name)
        for (const m of d.event[e.kind].text.matchAll(/\{(\w+)\}/g)) {
          expect(allowed.has(m[1]), `${e.kind}: {${m[1]}}`).toBe(true)
        }
      }
    })

    it(`${locale}: 宿舍档与挂牌要价`, () => {
      for (const t of ASK_TIERS) {
        clean(d.roster[t.key]?.name, `roster.${t.key}.name`)
        clean(d.roster[t.key]?.hint, `roster.${t.key}.hint`)
        expect(ludusText(locale, 'roster', t.key, t.label, 'label')).toBe(d.roster[t.key].name)
        expect(ludusText(locale, 'roster', t.key, t.hint, 'hint')).toBe(d.roster[t.key].hint)
      }
      for (const t of BARRACKS_TIERS) {
        clean(d.roster[t.label]?.name, `roster.${t.label}`)
        expect(ludusText(locale, 'roster', t.label, t.label, 'label')).toBe(d.roster[t.label].name)
      }
    })

    it(`${locale}: 界面文案（facility / estate / expedition / guide / letter / ludus）无中文`, () => {
      const walk = (node: unknown, path: string) => {
        if (typeof node === 'string') return clean(node, path)
        for (const [k, v] of Object.entries(node as object)) walk(v, `${path}.${k}`)
      }
      const m = MESSAGES[locale]
      for (const ns of ['facility', 'estate', 'expedition', 'guide', 'letter', 'ludus'] as const) {
        walk(m[ns], ns)
      }
    })
  }

  it('zh 恒返回 fallback；不认识的 id 回落到 fallback', () => {
    expect(ludusText('zh', 'facility', 'arena', '优秀竞技场')).toBe('优秀竞技场')
    expect(ludusText('en', 'facility', 'nope', '原文')).toBe('原文')
    expect(ludusText('en', 'market', 'x', '原文')).toBe('原文')
  })
})

/** 各种「不能」的场景，覆盖每一个 issue code */
function issueCases(): { reasons: readonly string[]; issues: readonly LudusIssue[] }[] {
  const fs = roster(6)
  const out: { reasons: readonly string[]; issues: readonly LudusIssue[] }[] = []
  out.push(quoteUpgrade({ arena: 3 }, 'arena', 0))
  out.push(quoteUpgrade({ arena: 1 }, 'arena', 10))
  const e1 = quoteEstate(0, 10)
  out.push({ reasons: [e1.reason!], issues: [e1.issue!] })
  const e2 = quoteEstate(99, 10)
  out.push({ reasons: [e2.reason!], issues: [e2.issue!] })
  const squad = [
    fs[0],
    { ...fs[1], status: 'injured' as const },
    { ...fs[2], status: 'dead' as const },
  ]
  out.push(
    checkExpedition({
      def: EXPEDITIONS.raid,
      squad,
      influence: 0,
      away: new Set([fs[0].id]),
    }),
  )
  const slot = marketStock('u', 1)[0]
  out.push(checkBuy({ slot, gold: 0, freeBeds: 0, boughtIds: [slot.id] }))
  out.push(canTakeAnother(0, roster(8), 0, 300))
  out.push(canTakeAnother(0, roster(6), 0, 300))
  return out
}

describe('结构化原因（LudusIssue）', () => {
  it('中文渲染与 domain 拼出来的 reasons 逐字一致', () => {
    for (const c of issueCases()) {
      expect(c.issues.length).toBe(c.reasons.length)
      expect(ludusIssues('zh', c.issues)).toBe(c.reasons.join('；'))
    }
  })

  it('每个 code 都有三语模板，en / de 不残留中文或占位符', () => {
    const params = {
      cost: 1,
      gold: 2,
      short: 3,
      need: 4,
      have: 5,
      used: 6,
      beds: 7,
      name: 'Marcus',
      facility: 'arena',
    }
    for (const code of Object.keys(ISSUE_TEXT) as LudusIssue['code'][]) {
      for (const locale of FOREIGN) {
        const s = ludusIssue(locale, { code, params })
        clean(s, `${locale}:${code}`)
        expect(PLACEHOLDER.test(s), `${locale}:${code}: ${s}`).toBe(false)
      }
    }
  })

  it('场景里出现过的 code 在 en / de 下渲染干净（斗士名走转写）', () => {
    const codes = new Set<string>()
    for (const locale of FOREIGN) {
      const tr = createTranslator(locale)
      for (const c of issueCases()) {
        for (const i of c.issues) {
          codes.add(i.code)
          const s = ludusIssue(locale, i, tr.givenName)
          clean(s, `${locale}:${i.code}`)
          expect(PLACEHOLDER.test(s)).toBe(false)
        }
      }
    }
    // 业务场景应覆盖 domain 产出的全部 code
    for (const code of [
      'facility.maxed',
      'facility.gold',
      'estate.maxed',
      'estate.short',
      'expedition.squadSize',
      'expedition.influence',
      'expedition.away',
      'expedition.injured',
      'expedition.gone',
      'market.bought',
      'market.short',
      'market.noBed',
      'roster.over',
      'roster.full',
      'roster.gold',
    ]) {
      expect(codes.has(code), code).toBe(true)
    }
  })

  it('LudusError：中文用原 message，en / de 按 issues 重拼', () => {
    const q = quoteUpgrade({ seating: 0 }, 'seating', 5)
    const err = new LudusError(
      `${FACILITIES.seating.name}升不了：${q.reasons.join('；')}`,
      q.issues,
      {
        code: 'facility.blocked',
        params: { facility: 'seating' },
      },
    )
    expect(ludusErrorText('zh', err)).toBe(err.message)
    expect(ludusIssue('zh', err.head!) + ludusIssues('zh', err.issues)).toBe(err.message)
    for (const locale of FOREIGN) clean(ludusErrorText(locale, err), locale)
    expect(ludusErrorText('en', new Error('plain'))).toBe('plain')
  })
})

describe('每日随机事件', () => {
  it('中文正文不变；en / de 按 params 重拼，覆盖全部事件', () => {
    const seen = new Set<string>()
    const hurt = roster(4, 11).map((f, i) => (i === 0 ? { ...f, status: 'injured' as const } : f))
    for (let seed = 1; seed < 4000 && seen.size < DAILY_EVENTS.length; seed++) {
      const out = rollDailyEvent({
        manager: manager(),
        fighters: hurt,
        rng: new Rng(seed),
        spawnFighter: () => generateFighter(new Rng(seed + 99999)),
      })
      const ev = out.event
      if (!ev) continue
      seen.add(ev.kind)
      expect(ludusEventText('zh', ev)).toBe(ev.text)
      for (const locale of FOREIGN) {
        const tr = createTranslator(locale)
        const s = ludusEventText(locale, ev, tr.givenName)
        clean(s, `${locale}:${ev.kind}`)
        expect(PLACEHOLDER.test(s), `${locale}:${ev.kind}: ${s}`).toBe(false)
      }
    }
    expect([...seen].sort()).toEqual(DAILY_EVENTS.map((e) => e.kind).sort())
  })

  it('老数据没有 params 时回落到中文原文', () => {
    expect(ludusEventText('en', { kind: 'fire', text: '原文' })).toBe('原文')
  })
})

describe('新手引导', () => {
  it('zh 文案与 domain/progression/guide 的步骤逐字一致', () => {
    const steps = guideProgress(emptySave('u', 'M')).steps
    for (const s of steps) {
      const m = MESSAGES.zh.guide.steps[s.id]
      expect(m.title).toBe(s.title)
      expect(m.why).toBe(s.why)
      expect(m.where).toBe(s.where)
    }
  })
})
