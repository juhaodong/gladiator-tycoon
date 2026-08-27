import { describe, expect, it } from 'vitest'

import { CULTURES } from '../src/data/cultures'
import { getCultureLook } from '../src/data/portraits'
import { portraitOf } from '../src/domain/avatar/portrait'
import { generateFighter } from '../src/domain/fighter/generate'
import { Rng } from '../src/domain/rng'

describe('斗士头像', () => {
  it('同一个斗士永远长同一张脸', () => {
    const f = generateFighter(new Rng(3))
    expect(portraitOf(f)).toEqual(portraitOf(f))
  })

  it('每种文化都有自己的形象素材（没有漏配）', () => {
    for (const c of CULTURES) {
      const look = getCultureLook(c.name)
      expect(look.skins.length).toBeGreaterThan(0)
      expect(look.hairStyles.length).toBeGreaterThan(0)
      expect(look.headgears.length).toBeGreaterThan(0)
    }
  })

  it('女性斗士不会分到光头 / 莫西干 / 胡子', () => {
    const rng = new Rng(17)
    let checked = 0
    for (let i = 0; i < 400 && checked < 20; i++) {
      const f = generateFighter(rng)
      if (f.gender !== '她') continue
      checked++
      const p = portraitOf(f)
      expect(p.beard).toBe('none')
      expect(['bald', 'mohawk']).not.toContain(p.hairStyle)
    }
    expect(checked).toBeGreaterThan(0)
  })

  it('形象描述里的颜色都是合法十六进制', () => {
    const rng = new Rng(29)
    for (let i = 0; i < 50; i++) {
      const p = portraitOf(generateFighter(rng))
      for (const c of [p.skin, p.hair, p.cloth, p.ring, p.bg]) {
        expect(c).toMatch(/^#[0-9a-fA-F]{6}$/)
      }
    }
  })
})
