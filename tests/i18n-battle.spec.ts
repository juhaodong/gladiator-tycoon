import { describe, expect, it } from 'vitest'

import { SKILLS } from '../src/data/skills'
import { runBattle } from '../src/domain/combat'
import { generateFighter } from '../src/domain/fighter/generate'
import { Rng } from '../src/domain/rng'
import { createTranslator, type Locale } from '../src/i18n'
import { BATTLE_GLOSSARY } from '../src/i18n/glossary/battle'

const CJK = /[\u4e00-\u9fff]/
const PLACEHOLDER = /\{\w+\}/
const FOREIGN: Exclude<Locale, 'zh'>[] = ['en', 'de']

describe('战斗 glossary 覆盖', () => {
  for (const locale of FOREIGN) {
    it(`${locale}: 全部技能`, () => {
      const missing = SKILLS.map((s) => s.name).filter(
        (n) => !(n in BATTLE_GLOSSARY[locale].skills),
      )
      expect(missing).toEqual([])
    })
  }
})

describe('战斗日志', () => {
  it('技能日志与规则型 reasoning 在 en / de 下都能完整翻译', async () => {
    const texts: string[] = []
    for (let s = 1; s <= 15; s++) {
      const [blue, red] = [generateFighter(new Rng(s * 7)), generateFighter(new Rng(s * 13))]
      const names = new Map([
        [blue.id, blue.name],
        [red.id, red.name],
      ])
      const { events } = await runBattle({ blueRoster: [blue], redRoster: [red], seed: s })
      for (const locale of FOREIGN) {
        const tr = createTranslator(locale)
        const nameOf = (id: string) => tr.givenName(names.get(id) ?? id)
        for (const e of events) {
          if (e.type === 'skill-trigger') {
            expect(e.params, e.skillName).toBeDefined()
            texts.push(tr.skill(e.skillName), tr.skillText(e, nameOf))
          }
          if (e.type === 'action-announce' && e.reasoning) texts.push(tr.reasoning(e.reasoning))
          if (e.type === 'weapon-switch') texts.push(tr.weapon(e.toWeapon))
        }
      }
    }
    expect(texts.length).toBeGreaterThan(0)
    for (const t of texts) {
      expect(t, t).not.toMatch(CJK)
      expect(t, t).not.toMatch(PLACEHOLDER)
    }
  })
})
