// 百科页的条目从 data/ 生成，说明文字在 i18n/messages/codex.ts。
// 这里守住两者对得上：data/ 加了技能或武器而百科没写说明，就会在这里红。

import { describe, expect, it } from 'vitest'

import { RARES, RARE_ROLL } from '../src/data/rares'
import { SKILLS } from '../src/data/skills'
import { WEAPONS } from '../src/data/weapons'
import { codex } from '../src/i18n/messages/codex'

const LOCALES = ['zh', 'en', 'de'] as const

describe('百科', () => {
  it.each(LOCALES)('%s：每个技能都有效果说明，且没有多余条目', (l) => {
    const table = codex[l].codex.skills as Record<string, string>
    expect(Object.keys(table).sort()).toEqual(SKILLS.map((s) => s.name).sort())
    for (const s of SKILLS) expect(table[s.name].length).toBeGreaterThan(5)
  })

  it.each(LOCALES)('%s：每种武器都有流派名和说明', (l) => {
    const schools = codex[l].codex.weapon.schools as Record<string, { name: string; desc: string }>
    for (const w of WEAPONS) {
      expect(schools[w.type]?.name).toBeTruthy()
      expect(schools[w.type]?.desc).toBeTruthy()
    }
  })

  it('稀有度阈值覆盖整个骰子范围', () => {
    expect(RARES[RARES.length - 1].threshold).toBeGreaterThanOrEqual(RARE_ROLL.max)
    expect(RARES[0].threshold).toBeGreaterThanOrEqual(RARE_ROLL.min)
  })
})
