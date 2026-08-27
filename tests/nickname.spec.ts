// 绰号。真的角斗士都顶着艺名上场 —— 观众记住的是艺名，不是本名。
//
// 这里最要紧的一条是**不能漂**：绰号由「最突出的属性」决定，而属性会变
// （技能、训练、buff）。每次读都现算的话，一个人练完体质就会从「疾风」
// 变成「铁砧」—— 名字跟着数值漂，那就不是名字了。

import { describe, expect, it } from 'vitest'

import { GIVEN_NAMES } from '../src/data/names'
import { EPITHET_MODIFIERS, EPITHET_NOUNS } from '../src/data/nicknames'
import { generateFighter } from '../src/domain/fighter/generate'
import {
  fullTitle,
  makeNickname,
  nicknameOf,
  standoutProperty,
} from '../src/domain/fighter/nickname'
import { Rng } from '../src/domain/rng'
import type { Fighter } from '../src/models/Fighter'

describe('名号跟着最突出的属性走', () => {
  it('体质最高就取体质那一组的名号', () => {
    const n = makeNickname([30, 1, 1, 1, 1, 1], 'seed')
    expect(EPITHET_NOUNS[0].some((x) => n.endsWith(x))).toBe(true)
  })

  it('意志最高就取意志那一组', () => {
    const n = makeNickname([1, 1, 1, 1, 1, 30], 'seed')
    expect(EPITHET_NOUNS[5].some((x) => n.endsWith(x))).toBe(true)
  })

  it('并列时取靠前的 —— 要的是确定，不是公平', () => {
    expect(standoutProperty([9, 9, 9, 9, 9, 9])).toBe(0)
    expect(standoutProperty([1, 9, 9, 1, 1, 1])).toBe(1)
  })

  it('定语一定来自定语池', () => {
    const n = makeNickname([5, 5, 5, 5, 5, 20], 'x')
    expect(EPITHET_MODIFIERS.some((m) => n.startsWith(m))).toBe(true)
  })
})

describe('同样的输入永远同一个绰号', () => {
  it('算一百次都一样', () => {
    const a = makeNickname([12, 8, 3, 4, 9, 6], 'fighter-1')
    for (let i = 0; i < 100; i++) {
      expect(makeNickname([12, 8, 3, 4, 9, 6], 'fighter-1')).toBe(a)
    }
  })

  it('不同的人多半不同名 —— 否则满院子都叫一个绰号', () => {
    const seen = new Set<string>()
    const rng = new Rng(7)
    for (let i = 0; i < 200; i++) {
      seen.add(nicknameOf(generateFighter(rng)))
    }
    // 6 组名号 × 6 个 × 16 个定语 = 576 种，200 个人不该挤在个位数里
    expect(seen.size).toBeGreaterThan(40)
  })
})

describe('绰号不会漂', () => {
  it('生成时就存下来了', () => {
    const f = generateFighter(new Rng(3))
    expect(f.nickname).toBeTruthy()
    expect(nicknameOf(f)).toBe(f.nickname)
  })

  it('**练高了属性也不改名** —— 这正是要存而不是现算的原因', () => {
    const f = generateFighter(new Rng(3))
    const before = nicknameOf(f)
    const trained: Fighter = { ...f, properties: [99, 99, 99, 99, 99, 99] }
    expect(nicknameOf(trained)).toBe(before)
  })

  it('老存档没有这个字段的，现算一个顶上', () => {
    const f = generateFighter(new Rng(3))
    const legacy = { ...f }
    delete legacy.nickname
    expect(nicknameOf(legacy)).toBeTruthy()
    expect(nicknameOf(legacy)).toBe(makeNickname(f.properties, f.id))
  })
})

describe('完整称谓', () => {
  it('绰号在前，本名在后', () => {
    const f = generateFighter(new Rng(11))
    expect(fullTitle(f)).toBe(`「${nicknameOf(f)}」${f.name}·${f.familyName}`)
  })
})

describe('定语不能断言身体事实', () => {
  it('没有「独眼」「瘸腿」这类词 —— 六维全满没受过伤的人被这么叫是穿帮', () => {
    const banned = ['独眼', '瘸腿', '跛', '断手', '断臂', '缺耳']
    for (const m of EPITHET_MODIFIERS) {
      for (const b of banned) expect(m).not.toContain(b)
    }
  })
})

describe('避免重名', () => {
  it('抽到的名字会绕开名册上已有的', () => {
    const taken = new Set(GIVEN_NAMES.slice(0, 90))
    const rng = new Rng(5)
    for (let i = 0; i < 50; i++) {
      const f = generateFighter(rng, { avoidNames: taken })
      expect(taken.has(f.name)).toBe(false)
    }
  })

  it('池子被占满时允许重名 —— 那时候玩家有一百个斗士，是他自找的', () => {
    const all = new Set(GIVEN_NAMES)
    const f = generateFighter(new Rng(5), { avoidNames: all })
    expect(GIVEN_NAMES).toContain(f.name)
  })

  it('不传 avoidNames 时行为不变 —— 推导出来的摊子不能跟着名册变', () => {
    const a = generateFighter(new Rng(77))
    const b = generateFighter(new Rng(77))
    expect(a.name).toBe(b.name)
  })
})
