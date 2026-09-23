import { describe, expect, it } from 'vitest'

import { CULTURES } from '../src/data/cultures'
import { GIVEN_NAMES } from '../src/data/names'
import { RARES } from '../src/data/rares'
import { ADULT_HOODS, CHASES, CHILD_HOODS, PROFESSIONS, REASONS } from '../src/data/stories'
import { TALENTS } from '../src/data/talents'
import { WEAPONS } from '../src/data/weapons'
import { fighterStory, generateFighter } from '../src/domain/fighter/generate'
import { Rng } from '../src/domain/rng'
import { createTranslator, detectLocale, GLOSSARIES, type Locale } from '../src/i18n'
import type { Fighter } from '../src/models/Fighter'

const CJK = /[一-鿿]/
const PLACEHOLDER = /\{\w+\}/
const FOREIGN: Locale[] = ['en', 'de']

function fighters(n: number): Fighter[] {
  const out: Fighter[] = []
  for (let s = 1; s <= n; s++) out.push(generateFighter(new Rng(s * 31)))
  return out
}

describe('i18n glossary 覆盖 data/ 全部条目', () => {
  for (const locale of FOREIGN) {
    const g = GLOSSARIES[locale]!
    const missing = (keys: readonly string[], table: Record<string, unknown>) =>
      keys.filter((k) => !(k in table))

    it(`${locale}: 文化 / 武器 / 稀有度 / 天赋`, () => {
      expect(
        missing(
          CULTURES.map((c) => c.name),
          g.cultures,
        ),
      ).toEqual([])
      expect(
        missing(
          WEAPONS.map((w) => w.name),
          g.weapons,
        ),
      ).toEqual([])
      expect(
        missing(
          RARES.map((r) => r.type),
          g.rares,
        ),
      ).toEqual([])
      expect(missing(TALENTS, g.talents)).toEqual([])
    })

    it(`${locale}: 叙事片段`, () => {
      const names = (xs: readonly { name: string }[]) => xs.map((x) => x.name)
      expect(missing(names(PROFESSIONS), g.professions)).toEqual([])
      expect(missing(names(CHILD_HOODS), g.childHoods)).toEqual([])
      expect(missing(names(ADULT_HOODS), g.adultHoods)).toEqual([])
      expect(missing(names(REASONS), g.reasons)).toEqual([])
      expect(missing(names(CHASES), g.chases)).toEqual([])
    })

    it(`${locale}: 非拉丁名字有转写`, () => {
      expect(
        missing(
          GIVEN_NAMES.filter((n) => CJK.test(n)),
          g.names,
        ),
      ).toEqual([])
    })
  }
})

describe('斗士故事', () => {
  it('中文与原 fighterStory 逐字一致', () => {
    const zh = createTranslator('zh')
    for (const f of fighters(50)) expect(zh.story(f)).toBe(fighterStory(f))
  })

  it('en / de 不残留中文或未替换的占位符（含男女）', () => {
    for (const locale of FOREIGN) {
      const tr = createTranslator(locale)
      for (const f of fighters(80)) {
        for (const gender of ['他', '她'] as const) {
          const story = tr.story({ ...f, gender })
          expect(story, story).not.toMatch(CJK)
          expect(story, story).not.toMatch(PLACEHOLDER)
        }
      }
    }
  })

  it('de 按性别切换人称', () => {
    const tr = createTranslator('de')
    const f = fighters(1)[0]
    expect(tr.story({ ...f, gender: '她' }).startsWith('Sie war einst')).toBe(true)
    expect(tr.story({ ...f, gender: '他' }).startsWith('Er war einst')).toBe(true)
  })
})

describe('detectLocale', () => {
  it('按浏览器语言挑选，未知语言回落中文', () => {
    expect(detectLocale(['de-DE', 'en'])).toBe('de')
    expect(detectLocale(['en-US'])).toBe('en')
    expect(detectLocale(['zh-TW'])).toBe('zh')
    expect(detectLocale(['fr-FR'])).toBe('zh')
    expect(detectLocale([])).toBe('zh')
  })
})
