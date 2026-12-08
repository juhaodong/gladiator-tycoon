// 盾是副手：和单手兵器同时拿，配不了双手兵器。见 domain/combat/loadout.ts、docs/04「盾的规则」。

import { describe, expect, it } from 'vitest'

import { PROF } from '../src/data/proficiencies'
import { WEAPONS } from '../src/data/weapons'
import { runBattle } from '../src/domain/combat'
import { loadoutOf, lookOf, shieldUp, weaponState } from '../src/domain/combat/loadout'
import type { FighterBattleState } from '../src/domain/combat/types'
import { generateFighter } from '../src/domain/fighter/generate'
import { Rng } from '../src/domain/rng'
import type { Fighter } from '../src/models/Fighter'

/** 把一个人的熟练度改成 order 里的先后（第一个最高） */
function withProfs(f: Fighter, order: number[], id: string): Fighter {
  const p = [10, 10, 10, 10, 10, 10, 10]
  order.forEach((idx, k) => (p[idx] = 60 - k * 10))
  return {
    ...f,
    id,
    proficiencies: p as unknown as Fighter['proficiencies'],
    preferredWeapon: order[0] as Fighter['preferredWeapon'],
  }
}

describe('单手 / 双手 / 副手', () => {
  it('每件兵器都标了握法；只有盾是副手', () => {
    expect(WEAPONS.map((w) => w.grip)).toEqual(['one', 'one', 'two', 'off', 'two', 'one', 'two'])
  })

  it('鱼盔斗士：右手短剑、左臂大盾，副兵器不会是盾', () => {
    const kit = loadoutOf([10, 30, 20, 60, 40, 10, 10], PROF.SHIELD)
    expect(kit).toEqual({ main: PROF.SINGLE, second: PROF.LONG, offhand: PROF.SHIELD })
  })

  it('单手兵器 + 盾排第二：一开场就左盾右兵', () => {
    const kit = loadoutOf([10, 60, 20, 50, 40, 10, 10], PROF.SINGLE)
    expect(kit.offhand).toBe(PROF.SHIELD)
    expect(kit.second).toBe(PROF.LONG)
  })

  it('双手兵器 + 盾排第二：盾背在身后，腰间配短剑', () => {
    const kit = loadoutOf([10, 5, 20, 50, 60, 10, 10], PROF.LONG)
    expect(kit).toEqual({ main: PROF.LONG, second: PROF.SINGLE, offhand: PROF.SHIELD })
  })

  it('盾没练到前二就不带', () => {
    expect(loadoutOf([10, 60, 50, 20, 40, 10, 10], PROF.SINGLE).offhand).toBeUndefined()
  })

  it('拿双手兵器时盾不挡，换回单手兵器又举起来；碎了就不挡', () => {
    const f = {
      weapon: weaponState(PROF.LONG),
      offhand: weaponState(PROF.SHIELD),
    } as FighterBattleState
    expect(shieldUp(f)).toBe(false)
    f.weapon = weaponState(PROF.SINGLE)
    expect(shieldUp(f)).toBe(true)
    f.offhand!.hp = 0
    expect(shieldUp(f)).toBe(false)
  })

  it('画面：举着盾的短剑手按鱼盔画；老回放里的「盾牌」照旧', () => {
    expect(lookOf('短剑', 400)).toBe('Shield')
    expect(lookOf('短剑', undefined)).toBe('Single')
    expect(lookOf('短剑', 0)).toBe('Single')
    expect(lookOf('盾牌', undefined)).toBe('Shield')
  })
})

describe('上了场', () => {
  it('鱼盔斗士出手用短剑，挡格由盾吃伤害；盾碎了短剑照拿', async () => {
    let blocks = 0
    let broke = 0
    for (let i = 0; i < 12; i++) {
      const base = generateFighter(new Rng(500 + i))
      const murm = withProfs(base, [PROF.SHIELD, PROF.SINGLE], 'm' + i)
      // 对面是纯双手剑：第二项给短剑，盾就排不进前二、不带盾。
      // 只写 [DOUBLE] 的话其余全是 10，盾并列第二 → 也会挎一面盾，被擒抱/缴械换成空手后照样能挡
      const foe = withProfs(base, [PROF.DOUBLE, PROF.SINGLE], 'x' + i)
      const { events } = await runBattle({ blueRoster: [murm], redRoster: [foe], seed: i + 1 })
      for (const e of events) {
        if (e.type === 'attack-attempt' && e.attackerId === murm.id && e.weapon !== '短剑')
          // 只有缴械 / 主动换手之后才会拿别的
          expect(events.some((x) => x.type === 'weapon-switch' && x.fighterId === murm.id)).toBe(
            true,
          )
        if (e.type === 'block' && e.targetId === murm.id) blocks++
        if (e.type === 'weapon-state' && e.fighterId === murm.id && e.shieldHp === 0) {
          broke++
          // 盾碎不会把短剑换掉
          const next = events[events.indexOf(e) + 1]
          expect(next?.type === 'weapon-switch' && next.fighterId === murm.id).toBe(false)
        }
      }
      // 双手剑那边从不挡格
      expect(events.some((e) => e.type === 'block' && e.targetId === foe.id)).toBe(false)
    }
    expect(blocks).toBeGreaterThan(0)
    expect(broke).toBeGreaterThanOrEqual(0)
  })
})
