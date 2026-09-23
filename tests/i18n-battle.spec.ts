import { describe, expect, it } from 'vitest'

import {
  RULE_INTENT_PHRASES,
  ZH_NARRATION_LINES,
  ZH_NARRATION_PHRASES,
} from '../src/data/combatNarration'
import { SKILLS } from '../src/data/skills'
import { runBattle } from '../src/domain/combat'
import { narrateBattle, type NarrationActor } from '../src/domain/combat/narrate'
import { summarizeFallen } from '../src/domain/combat/postmortem'
import { generateFighter } from '../src/domain/fighter/generate'
import { Rng } from '../src/domain/rng'
import { createTranslator, type Locale } from '../src/i18n'
import { BATTLE_GLOSSARY } from '../src/i18n/glossary/battle'
import {
  NARRATION_LINES,
  NARRATION_PHRASES,
  narrationBook,
} from '../src/i18n/glossary/battle-narration'
import type { BattleEvent } from '../src/models/Battle'

const CJK = /[一-鿿]/
const PLACEHOLDER = /\{[^{}]+\}/
const FOREIGN: Exclude<Locale, 'zh'>[] = ['en', 'de']

/** 结构相同：对象 key 一致，数组条数一致（下标哈希挑出的必须是同一句的译文） */
function sameShape(a: unknown, b: unknown, path = ''): string[] {
  if (Array.isArray(a)) {
    if (!Array.isArray(b)) return [`${path}: 不是数组`]
    return a.length === b.length ? [] : [`${path}: ${a.length} ≠ ${b.length}`]
  }
  if (a && typeof a === 'object') {
    if (!b || typeof b !== 'object') return [`${path}: 不是对象`]
    const ka = Object.keys(a).sort()
    const kb = Object.keys(b).sort()
    if (ka.join() !== kb.join()) return [`${path}: keys ${ka} ≠ ${kb}`]
    return ka.flatMap((k) =>
      sameShape(
        (a as Record<string, unknown>)[k],
        (b as Record<string, unknown>)[k],
        `${path}.${k}`,
      ),
    )
  }
  return []
}

interface Sample {
  events: readonly BattleEvent[]
  /** 拉丁字母占位名 —— 与名字译名表解耦，只测模板本身 */
  actors: Map<string, NarrationActor>
}

async function sampleBattles(n: number): Promise<Sample[]> {
  const out: Sample[] = []
  for (let s = 1; s <= n; s++) {
    const [blue, red] = [generateFighter(new Rng(s * 7)), generateFighter(new Rng(s * 13))]
    const { events } = await runBattle({ blueRoster: [blue], redRoster: [red], seed: s })
    out.push({
      events,
      actors: new Map([
        [blue.id, { name: 'Marcus', side: 'blue', maxHp: 400 }],
        [red.id, { name: 'Brutus', side: 'red', maxHp: 400 }],
      ]),
    })
  }
  return out
}

const samples = sampleBattles(40)

describe('战斗 glossary 覆盖', () => {
  for (const locale of FOREIGN) {
    it(`${locale}: 全部技能 + 脱手`, () => {
      const missing = [...SKILLS.map((s) => s.name), '脱手'].filter(
        (n) => !(n in BATTLE_GLOSSARY[locale].skills),
      )
      expect(missing).toEqual([])
    })

    it(`${locale}: 每条技能模板（含变体）填满参数后无中文、无残留占位符`, () => {
      const nameOf = (id: string) => ({ A: 'Marcus', D: 'Brutus', S: 'Livia' })[id] ?? id
      const tr = createTranslator(locale)
      for (const [skillName, g] of Object.entries(BATTLE_GLOSSARY[locale].skills)) {
        for (const v of [undefined, ...Object.keys(g.variants ?? {})]) {
          const text = tr.skillText(
            {
              type: 'skill-trigger',
              fighterId: 'S',
              skillName,
              text: '',
              params: { a: 'A', d: 'D', s: 'S', n: 7, w: '短剑', v },
            },
            nameOf,
          )
          expect(text, `${skillName}/${v}`).not.toMatch(CJK)
          expect(text, `${skillName}/${v}`).not.toMatch(PLACEHOLDER)
        }
      }
    })

    it(`${locale}: 规则型心声全部有译文`, () => {
      const tr = createTranslator(locale)
      for (const zh of Object.values(RULE_INTENT_PHRASES).flat()) {
        expect(tr.reasoning(zh), zh).not.toMatch(CJK)
      }
      for (const zh of ['挣扎着起身', '挣扎起身', '稳住身形', '气力不济']) {
        expect(tr.reasoning(zh), zh).not.toMatch(CJK)
      }
    })

    it(`${locale}: 纪事模板表与中文同形`, () => {
      expect(sameShape(ZH_NARRATION_PHRASES, NARRATION_PHRASES[locale])).toEqual([])
      expect(sameShape(ZH_NARRATION_LINES, NARRATION_LINES[locale])).toEqual([])
    })
  }
})

describe('战斗日志（真实战斗）', () => {
  it('每条 skill-trigger 都带 params，变体都有译文', async () => {
    let n = 0
    for (const { events } of await samples) {
      for (const e of events) {
        if (e.type !== 'skill-trigger') continue
        n++
        expect(e.params, e.skillName).toBeDefined()
        for (const locale of FOREIGN) {
          const g = BATTLE_GLOSSARY[locale].skills[e.skillName]
          expect(g, e.skillName).toBeDefined()
          if (e.params?.v)
            expect(g.variants?.[e.params.v], `${e.skillName}/${e.params.v}`).toBeDefined()
        }
      }
    }
    expect(n).toBeGreaterThan(0)
  })

  it('en / de：纪事、技能行、心声全部翻译，没有中文与残留占位符', async () => {
    let checked = 0
    for (const { events, actors } of await samples) {
      for (const locale of FOREIGN) {
        const lines = narrateBattle(events, actors, narrationBook(locale))
        for (const l of lines) {
          for (const t of [l.text, l.reasoning ?? '']) {
            expect(t, `${locale}: ${t}`).not.toMatch(CJK)
            expect(t, `${locale}: ${t}`).not.toMatch(PLACEHOLDER)
          }
          checked++
        }
      }
    }
    expect(checked).toBeGreaterThan(1000)
  })

  it('en / de 与中文逐行对应（同一事件、同一类行）', async () => {
    const { events, actors } = (await samples)[0]
    const zh = narrateBattle(events, actors)
    for (const locale of FOREIGN) {
      const other = narrateBattle(events, actors, narrationBook(locale))
      expect(other.map((l) => [l.index, l.kind, l.tone])).toEqual(
        zh.map((l) => [l.index, l.kind, l.tone]),
      )
    }
  })

  it('zh：技能行与心声就是 domain 产出的中文原文', async () => {
    const tr = createTranslator('zh')
    expect(narrationBook('zh')).toBeUndefined()
    for (const { events, actors } of await samples) {
      const lines = narrateBattle(events, actors)
      const byIndex = new Map(lines.map((l) => [l.index, l]))
      events.forEach((e, i) => {
        if (e.type === 'skill-trigger') {
          expect(tr.skillText(e, (id) => id)).toBe(e.text)
          expect(byIndex.get(i)?.text).toBe(`${e.skillName} —— ${e.text}`)
        }
        if (e.type === 'action-announce' && e.reasoning) {
          expect(tr.reasoning(e.reasoning)).toBe(e.reasoning)
          expect(byIndex.get(i)?.reasoning).toBe(e.reasoning)
        }
      })
    }
  })
})

describe('讣告的致命一击', () => {
  it('en / de 叙述出的致命一击是完整的本地句子，中文与缺省一致', async () => {
    let checked = 0
    for (const { events, actors } of await samples) {
      const zh = summarizeFallen(events, actors)
      expect(summarizeFallen(events, actors, narrationBook('zh'))).toEqual(zh)
      for (const locale of FOREIGN) {
        const local = summarizeFallen(events, actors, narrationBook(locale))
        expect(local.map((x) => x.fighterId)).toEqual(zh.map((x) => x.fighterId))
        for (const sum of local) {
          if (!sum.fatalLine) continue
          checked++
          expect(sum.fatalLine, sum.fatalLine).not.toMatch(CJK)
          expect(sum.fatalLine, sum.fatalLine).not.toMatch(PLACEHOLDER)
        }
      }
    }
    expect(checked).toBeGreaterThan(0)
  })
})
