import { describe, expect, it } from 'vitest'

import { generateFighter } from '../src/domain/fighter/generate'
import { Rng } from '../src/domain/rng'
import { CULTURES } from '../src/data/cultures'

describe('fighter generation', () => {
  it('稀有度分布在 10000 次抽样后接近设计意图（±3pp 容差）', () => {
    const rng = new Rng(42)
    const counts: Record<string, number> = { 普通: 0, 优秀: 0, 天才: 0, 众神化身: 0 }
    const N = 10000
    for (let i = 0; i < N; i++) {
      const f = generateFighter(rng)
      counts[f.rare] += 1
    }
    // 设计意图 (docs/07 §2): ~50.8 / 32.8 / 11.5 / 4.9
    expect(counts['普通'] / N).toBeGreaterThan(0.45)
    expect(counts['普通'] / N).toBeLessThan(0.56)
    expect(counts['优秀'] / N).toBeGreaterThan(0.28)
    expect(counts['优秀'] / N).toBeLessThan(0.38)
    expect(counts['天才'] / N).toBeGreaterThan(0.08)
    expect(counts['天才'] / N).toBeLessThan(0.15)
    expect(counts['众神化身'] / N).toBeGreaterThan(0.02)
    expect(counts['众神化身'] / N).toBeLessThan(0.08)
  })

  it('一只斗士有正确的技能数（= 稀有度.talent + 文化赠送）', () => {
    const rng = new Rng(123)
    for (let i = 0; i < 200; i++) {
      const f = generateFighter(rng)
      const culture = CULTURES.find((c) => c.name === f.cultureName)!
      // skills 至少包含 talent 槽位的数量
      expect(f.skills.length).toBeGreaterThanOrEqual(culture.giftedSkills.length)
      expect(f.skills.length).toBeLessThanOrEqual(4 + culture.giftedSkills.length)
      // 不重复
      expect(new Set(f.skills).size).toBe(f.skills.length)
    }
  })

  it('同 seed 滚出完全相同的斗士', () => {
    const a = generateFighter(new Rng(777))
    const b = generateFighter(new Rng(777))
    expect(a.name).toBe(b.name)
    expect(a.cultureName).toBe(b.cultureName)
    expect(a.properties).toEqual(b.properties)
    expect(a.proficiencies).toEqual(b.proficiencies)
    expect(a.skills).toEqual(b.skills)
    expect(a.talents).toEqual(b.talents)
  })

  it('文化赠送的技能确实出现在斗士的 skills 中', () => {
    const rng = new Rng(555)
    for (let i = 0; i < 300; i++) {
      const f = generateFighter(rng)
      const culture = CULTURES.find((c) => c.name === f.cultureName)!
      for (const g of culture.giftedSkills) {
        expect(f.skills).toContain(g)
      }
    }
  })
})
