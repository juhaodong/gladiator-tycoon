// 属性增减类技能的回归。
//
// 曾经的 bug：技能直接写 properties，但 baseAttack / movePointsMax 是
// 入场时算好存下来的快照。结果「+2 全属性」只影响命中和闪避（读实时属性），
// 伤害一点没变 —— 玩家看得见技能触发，看不见任何效果。

import { describe, expect, it } from 'vitest'

import { trySkillsAtTiming } from '../src/domain/combat/skills'
import { attackOf, moveMaxOf, propAt } from '../src/domain/combat/stats'
import { generateFighter } from '../src/domain/fighter/generate'
import { Rng } from '../src/domain/rng'
import type { SkillTiming } from '../src/data/skills'
import type { BattleContext, FighterBattleState } from '../src/domain/combat/types'
import { WEAPONS } from '../src/data/weapons'

function state(overrides: Partial<FighterBattleState> = {}): FighterBattleState {
  const f = generateFighter(new Rng(7))
  const props = [...f.properties] as number[]
  const w = WEAPONS[1]
  return {
    id: 'x',
    side: 'blue',
    pos: [0, 0],
    name: f.name,
    familyName: f.familyName,
    cultureName: f.cultureName,
    skills: [],
    properties: props,
    hp: 300,
    maxHp: 400,
    st: 50,
    maxSt: 80,
    movePointsRemaining: 6 + props[1],
    weapon: {
      proficiency: w.proficiency,
      name: w.name,
      type: w.type,
      rear: w.rear,
      far: w.far,
      toughness: w.toughness,
      damage: w.damage,
    },
    modifiers: [],
    combo: 0,
    stun: false,
    skip: false,
    alive: true,
    surrendered: false,
    usedSkillFlags: {},
    ...overrides,
  } as FighterBattleState
}

function ctx(self: FighterBattleState, defender?: FighterBattleState) {
  const c = {
    config: { width: 20, height: 14, roundLimit: 60, seed: 1 },
    fighters: defender ? [self, defender] : [self],
    events: [],
    round: 1,
    turnCount: 1,
    rng: new Rng(3),
    wallSet: new Set<string>(),
  } as unknown as BattleContext
  return { self, defender, ctx: c }
}

/**
 * 必中的 rng。技能有 chance（眩晕重击只有 20%），
 * 固定种子会随机漏触发 —— 这里要测的是「触发之后有没有效果」，不是概率。
 */
function alwaysHit(): Rng {
  return {
    next: () => 0,
    int: (min: number) => min,
    float: (min: number) => min,
    range: (min: number) => min,
    pick: <T>(a: readonly T[]) => a[0],
    sampleN: <T>(a: readonly T[], n: number) => a.slice(0, n),
    weightedSampleN: <T>(a: readonly T[], _w: readonly number[], n: number) => a.slice(0, n),
    uint32: () => 0,
  } as unknown as Rng
}

/**
 * 触发一个技能。REGISTRY 没导出，所以走公开入口 trySkillsAtTiming ——
 * 让 self 只带这一个技能，rng 必中。
 */
function fire(name: string, self: FighterBattleState, defender?: FighterBattleState) {
  const withSkill = { ...self, skills: [name] } as FighterBattleState
  // trySkillsAtTiming 会读 def.timing，所以逐个 timing 都试一遍，命中即止
  const timings: SkillTiming[] = [
    'Initial',
    'Rest',
    'BeforeHit',
    'Hitted',
    'GetHitted',
    'Blocked',
    'GetBlocked',
    'NotHitted',
    'Dogded',
    'NearDeath',
    'Moving',
  ]
  const c = ctx(withSkill, defender)
  for (const t of timings) {
    trySkillsAtTiming(t, {
      ...c.ctx,
      self: withSkill,
      attacker: withSkill,
      defender,
      rng: alwaysHit(),
      events: [],
    } as never)
  }
  // 把 modifier 搬回原对象，方便断言
  self.modifiers = withSkill.modifiers
}

describe('加属性的技能真的加了战力', () => {
  it('绝境之虎：属性、攻击力、移动力一起涨', () => {
    const f = state()
    const before = { p: propAt(f, 0), ba: attackOf(f), mv: moveMaxOf(f) }
    fire('绝境之虎', f)
    expect(propAt(f, 0)).toBe(before.p + 2)
    // 这一条才是当初漏掉的：baseAttack 必须跟着重算
    expect(attackOf(f)).toBeGreaterThan(before.ba)
    expect(attackOf(f)).toBeCloseTo(propAt(f, 0) * 2 + propAt(f, 1) * 0.5)
    expect(moveMaxOf(f)).toBe(before.mv + 2)
  })

  it('全能之神：+3 全属性，攻击力同步', () => {
    const f = state()
    const ba = attackOf(f)
    fire('全能之神', f)
    expect(attackOf(f)).toBeCloseTo(propAt(f, 0) * 2 + propAt(f, 1) * 0.5)
    expect(attackOf(f) - ba).toBeCloseTo(3 * 2 + 3 * 0.5)
  })

  it('嗜血渴望：掉血越多加得越多', () => {
    const light = state({ hp: 390, maxHp: 400 })
    const heavy = state({ hp: 100, maxHp: 400 })
    const l0 = attackOf(light)
    const h0 = attackOf(heavy)
    fire('嗜血渴望', light)
    fire('嗜血渴望', heavy)
    expect(attackOf(heavy) - h0).toBeGreaterThan(attackOf(light) - l0)
  })

  it('嗜血渴望：满血时不触发', () => {
    const f = state({ hp: 400, maxHp: 400 })
    const ba = attackOf(f)
    fire('嗜血渴望', f)
    expect(attackOf(f)).toBe(ba)
  })
})

describe('减属性的技能真的削了战力', () => {
  it('震慑：对手攻击力跟着掉', () => {
    const me = state()
    const foe = state({ id: 'y', side: 'red' })
    const ba = attackOf(foe)
    fire('震慑', me, foe)
    expect(attackOf(foe)).toBeLessThan(ba)
    expect(attackOf(foe)).toBeCloseTo(propAt(foe, 0) * 2 + propAt(foe, 1) * 0.5)
  })

  it('眩晕重击：同样要削到攻击力', () => {
    const me = state()
    const foe = state({ id: 'y', side: 'red' })
    const ba = attackOf(foe)
    fire('眩晕重击', me, foe)
    expect(attackOf(foe)).toBeLessThan(ba)
  })

  it('属性不会被削成负数', () => {
    const me = state()
    const foe = state({ id: 'y', side: 'red', properties: [1, 1, 1, 1, 1, 1] })
    fire('震慑', me, foe)
    expect([0, 1, 2, 3, 4, 5].every((i) => propAt(foe, i) >= 0)).toBe(true)
    expect(attackOf(foe)).toBeGreaterThanOrEqual(0)
  })
})
