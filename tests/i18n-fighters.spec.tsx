// 斗士卡片 / 头像在三种语言下的渲染：en / de 不残留中文与占位符，zh 保持原样。

import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { FighterCard } from '../src/components/FighterCard'
import { generateFighter } from '../src/domain/fighter/generate'
import { nicknameOf } from '../src/domain/fighter/nickname'
import { Rng } from '../src/domain/rng'
import type { Locale } from '../src/i18n'
import type { Fighter } from '../src/models/Fighter'
import { useLocaleStore } from '../src/store/locale'

const CJK = /[一-鿿]/
const PLACEHOLDER = /\{\w+\}/

function fighters(n: number): Fighter[] {
  const out: Fighter[] = []
  for (let s = 1; s <= n; s++) out.push(generateFighter(new Rng(s * 17)))
  return out
}

function cardText(locale: Locale, f: Fighter): string {
  useLocaleStore.setState({ locale })
  const { container } = render(<FighterCard fighter={f} />)
  const svgLabel = container.querySelector('svg')?.getAttribute('aria-label') ?? ''
  return `${container.textContent ?? ''} ${svgLabel}`
}

afterEach(() => cleanup())

describe('FighterCard 多语言', () => {
  for (const locale of ['en', 'de'] as const) {
    it(`${locale}: 不残留中文或占位符（含男女）`, () => {
      for (const f of fighters(30)) {
        for (const gender of ['他', '她'] as const) {
          const text = cardText(locale, { ...f, gender })
          expect(text, text).not.toMatch(CJK)
          expect(text, text).not.toMatch(PLACEHOLDER)
          cleanup()
        }
      }
    })
  }

  it('zh: 绰号、全名、武器行保持原来的写法', () => {
    const f = fighters(1)[0]
    const text = cardText('zh', f)
    expect(text).toContain(`「${nicknameOf(f)}」`)
    expect(text).toContain(`${f.name}·${f.familyName}`)
    expect(text).toContain(`熟练度 ${f.proficiencies[f.preferredWeapon]}）`)
  })
})
