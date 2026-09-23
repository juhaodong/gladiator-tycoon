import { describe, expect, it } from 'vitest'

import { CULTURES } from '../src/data/cultures'
import { FAMILY_NAMES, GIVEN_NAMES } from '../src/data/names'
import { EPITHET_MODIFIERS, EPITHET_NOUNS } from '../src/data/nicknames'
import { RARES } from '../src/data/rares'
import { ADULT_HOODS, CHASES, CHILD_HOODS, PROFESSIONS, REASONS } from '../src/data/stories'
import { TALENTS } from '../src/data/talents'
import { WEAPONS } from '../src/data/weapons'
import { fighterStory, generateFighter } from '../src/domain/fighter/generate'
import { fullTitle, makeNickname, nicknameOf, nicknameParts } from '../src/domain/fighter/nickname'
import { Rng } from '../src/domain/rng'
import { createTranslator, interpolate, detectLocale, GLOSSARIES, type Locale } from '../src/i18n'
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

    it(`${locale}: 每个名 / 姓都有译名，且不含中文`, () => {
      expect(missing(GIVEN_NAMES, g.names)).toEqual([])
      expect(missing(FAMILY_NAMES, g.familyNames)).toEqual([])
      for (const n of GIVEN_NAMES) expect(g.names[n], n).not.toMatch(CJK)
      for (const n of FAMILY_NAMES) expect(g.familyNames[n], n).not.toMatch(CJK)
    })

    it(`${locale}: 绰号的每个定语 / 名号都有译文`, () => {
      expect(missing(EPITHET_MODIFIERS, g.epithetModifiers)).toEqual([])
      expect(missing(EPITHET_NOUNS.flat(), g.epithetNouns)).toEqual([])
      for (const m of EPITHET_MODIFIERS) expect(g.epithetModifiers[m], m).toContain('{noun}')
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

describe('斗士姓名与绰号', () => {
  it('zh 与原来逐字一致', () => {
    const zh = createTranslator('zh')
    for (const f of fighters(50)) {
      expect(zh.fullName(f)).toBe(`${f.name}·${f.familyName}`)
      expect(zh.nickname(f)).toBe(nicknameOf(f))
      expect(zh.nicknameQuoted(f)).toBe(`「${nicknameOf(f)}」`)
      expect(zh.fullTitle(f)).toBe(fullTitle(f))
    }
  })

  it('en / de 不残留中文或占位符（全部定语 × 名号组合）', () => {
    const f = fighters(1)[0]
    for (const locale of FOREIGN) {
      const tr = createTranslator(locale)
      for (const mod of EPITHET_MODIFIERS) {
        for (const noun of EPITHET_NOUNS.flat()) {
          const nick = tr.nickname({ ...f, nickname: `${mod}${noun}` })
          expect(nick, nick).not.toMatch(CJK)
          expect(nick, nick).not.toMatch(PLACEHOLDER)
        }
      }
      for (const x of fighters(80)) {
        for (const s of [tr.fullName(x), tr.fullTitle(x)]) {
          expect(s, s).not.toMatch(CJK)
          expect(s, s).not.toMatch(PLACEHOLDER)
        }
      }
    }
  })

  it('de 绰号的形容词按名号词性变格', () => {
    const tr = createTranslator('de')
    const f = fighters(1)[0]
    expect(tr.nickname({ ...f, nickname: '沉默的公牛' })).toBe('Stummer Stier')
    expect(tr.nickname({ ...f, nickname: '沉默的游蛇' })).toBe('Stumme Natter')
    expect(tr.nickname({ ...f, nickname: '沉默的铁心' })).toBe('Stummes Eisenherz')
    expect(tr.nickname({ ...f, nickname: '九条命的公牛' })).toBe('Stier mit neun Leben')
  })

  it('老存档：没存绰号的现算；拆不开的绰号原样显示', () => {
    const en = createTranslator('en')
    const f = fighters(1)[0]
    const legacy = { ...f, nickname: undefined }
    expect(en.nickname(legacy)).not.toMatch(CJK)
    expect(nicknameParts(makeNickname(f.properties, f.id))).not.toBeNull()
    expect(en.nickname({ ...f, nickname: '无名氏' })).toBe('无名氏')
  })

  it('老存档的拉丁名：en 原样，de 姓氏译成德文', () => {
    const f = fighters(1)[0]
    const legacy = { ...f, name: 'Marcus', familyName: 'Stone' }
    expect(createTranslator('en').fullName(legacy)).toBe('Marcus Stone')
    expect(createTranslator('de').fullName(legacy)).toBe('Marcus Stein')
    expect(createTranslator('zh').fullName(legacy)).toBe('Marcus·Stone')
  })

  it('新名字按原文还原', () => {
    const f = { ...fighters(1)[0], name: '马库斯', familyName: '磐石' }
    expect(createTranslator('en').fullName(f)).toBe('Marcus Stone')
    expect(createTranslator('de').fullName(f)).toBe('Marcus Stein')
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

describe('interpolate', () => {
  it('占位符与单复数', () => {
    expect(interpolate('{n} {n|fighter|fighters}', { n: 1 })).toBe('1 fighter')
    expect(interpolate('{n} {n|fighter|fighters}', { n: 3 })).toBe('3 fighters')
    expect(interpolate('{n} {n|Tag|Tage}', { n: 0 })).toBe('0 Tage')
    expect(interpolate('{missing} {x|a|b}', {})).toBe('{missing} {x|a|b}')
  })
})
