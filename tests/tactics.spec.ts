// 战前军令 + 卡死角走位。docs/02 §9.1、§9.2

import { describe, expect, it } from 'vitest'

import { TACTICS, type TacticId } from '../src/data/tactics'
import { WEAPONS } from '../src/data/weapons'
import { runBattle } from '../src/domain/combat'
import { fallbackDecide, isLegalAction } from '../src/domain/combat/ai'
import { narrateBattle } from '../src/domain/combat/narrate'
import type { BattleContext, FighterBattleState } from '../src/domain/combat/types'
import { generateFighter } from '../src/domain/fighter/generate'
import {
  opponentTactics,
  settleBattle,
  tacticCrowdMood,
  tacticPrestigeMult,
} from '../src/domain/progression'
import { Rng } from '../src/domain/rng'

async function many(tactic: TacticId, n = 80) {
  let surrenders = 0
  let deaths = 0
  for (let seed = 1; seed <= n; seed++) {
    const rng = new Rng(seed * 13)
    const b = generateFighter(rng, { id: `b${seed}` })
    const r = generateFighter(rng, { id: `r${seed}` })
    const out = await runBattle({
      blueRoster: [b],
      redRoster: [r],
      seed,
      tactics: { [b.id]: tactic, [r.id]: tactic },
    })
    surrenders += out.events.filter((e) => e.type === 'surrender').length
    deaths += out.result.deaths.length
  }
  return { surrenders, deaths }
}

describe('战前军令', () => {
  it('死斗：没人投降，死的人比照常多', async () => {
    const dm = await many('deathmatch')
    const std = await many('standard')
    expect(dm.surrenders).toBe(0)
    expect(dm.deaths).toBeGreaterThan(std.deaths)
  })

  it('见好就收：投降比照常多、死的人比照常少', async () => {
    const safe = await many('cautious')
    const std = await many('standard')
    expect(safe.surrenders).toBeGreaterThan(std.surrenders)
    expect(safe.deaths).toBeLessThan(std.deaths)
  })

  it('死斗时 LLM 想投降也不算数', () => {
    const f = state('a', 'blue', [0, 0], 0, 'deathmatch')
    expect(isLegalAction({ type: 'surrender' }, f, [], 0)).toBe(false)
    f.tactic = 'standard'
    expect(isLegalAction({ type: 'surrender' }, f, [], 0)).toBe(true)
  })

  it('开场纪事念出不是「照常」的军令', async () => {
    const rng = new Rng(5)
    const b = generateFighter(rng, { id: 'b' })
    const r = generateFighter(rng, { id: 'r' })
    const out = await runBattle({
      blueRoster: [b],
      redRoster: [r],
      seed: 5,
      tactics: { b: 'deathmatch', r: 'standard' },
    })
    const begin = out.events[0]
    expect(begin.type === 'battle-begin' && begin.tactics).toEqual({ b: 'deathmatch' })
    const actors = new Map([
      ['b', { name: '甲', side: 'blue' as const, maxHp: 100 }],
      ['r', { name: '乙', side: 'red' as const, maxHp: 100 }],
    ])
    const text = narrateBattle(out.events, actors)
      .map((l) => l.text)
      .join('\n')
    expect(text).toContain('甲 领了死斗令')
    expect(text).not.toContain('乙 照常')
  })

  it('胜利声望按军令平均倍率加减，输了不变', () => {
    const mult = tacticPrestigeMult({ a: 'deathmatch', b: 'standard' }, ['a', 'b'])
    expect(mult).toBeCloseTo((TACTICS.deathmatch.prestigeMult + 1) / 2)
    const base = { tier: 'daily' as const, blueCount: 2, blueDeaths: 0, blueSurrenders: 0 }
    const win = settleBattle({ ...base, winner: 'blue', rng: new Rng(1) })
    const boosted = settleBattle({
      ...base,
      winner: 'blue',
      rng: new Rng(1),
      tacticPrestigeMult: mult,
    })
    expect(boosted.prestige).toBeGreaterThan(win.prestige)
    expect(boosted.lines.some((l) => l.key === 'tactic')).toBe(true)
    const lose = settleBattle({ ...base, winner: 'red', rng: new Rng(1), tacticPrestigeMult: mult })
    expect(lose.lines.some((l) => l.key === 'tactic')).toBe(false)
  })

  it('看台：死斗热场，稳守冷场', () => {
    expect(tacticCrowdMood({ a: 'deathmatch' }, ['a'])).toBeGreaterThan(0)
    expect(tacticCrowdMood({ a: 'defensive' }, ['a'])).toBeLessThan(0)
    expect(tacticCrowdMood(undefined, ['a'])).toBe(0)
  })

  it('电脑对手的军令按 seed 定死', () => {
    const a = opponentTactics(42, ['x', 'y', 'z'])
    expect(opponentTactics(42, ['x', 'y', 'z'])).toEqual(a)
    const seen = new Set<TacticId>()
    for (let s = 0; s < 200; s++)
      for (const t of Object.values(opponentTactics(s, ['x']))) seen.add(t)
    expect(seen.size).toBe(Object.keys(TACTICS).length)
  })
})

// ---------- 卡死角走位 ----------

function weaponState(name: string) {
  const w = WEAPONS.find((x) => x.name === name)!
  return {
    proficiency: w.proficiency,
    name: w.name,
    type: w.type,
    grip: w.grip,
    rear: w.rear,
    far: w.far,
    toughness: w.toughness,
    damage: w.damage,
    ammo: w.count,
    hp: w.hp,
  }
}

function state(
  id: string,
  side: 'blue' | 'red',
  pos: [number, number],
  move: number,
  tactic?: TacticId,
  weapon = '徒手',
): FighterBattleState {
  return {
    id,
    side,
    pos,
    name: id,
    familyName: '',
    cultureName: '',
    skills: [],
    properties: [10, 10, 10, 10, 10, 20],
    hp: 300,
    maxHp: 300,
    st: 60,
    maxSt: 60,
    movePointsRemaining: move,
    weapon: weaponState(weapon),
    modifiers: [],
    combo: 0,
    stun: false,
    skip: false,
    alive: true,
    surrendered: false,
    tactic,
    usedSkillFlags: {},
  }
}

function decide(self: FighterBattleState, foe: FighterBattleState) {
  const ctx: BattleContext = {
    config: { width: 16, height: 10, roundLimit: 30, seed: 1, walls: [] },
    fighters: [self, foe],
    events: [],
    round: 1,
    turnCount: 1,
    wallSet: new Set(),
  }
  return fallbackDecide(
    { self, allies: [], enemies: [foe], context: ctx, availableActions: [] },
    new Rng(1),
  )
}

describe('卡死角走位', () => {
  it('拳斗士扑向投枪手时贴身（1 格内投枪扔不出去）', () => {
    const boxer = state('b', 'blue', [2, 5], 16)
    const jav = state('r', 'red', [7, 5], 16, undefined, '投枪')
    const d = decide(boxer, jav)
    expect(d.action.type).toBe('move')
    if (d.action.type !== 'move') return
    const [x, y] = d.action.to
    expect(Math.max(Math.abs(x - 7), Math.abs(y - 5))).toBe(1)
  })

  it('长枪对短剑：挑隔两三格、剑够不着的位置', () => {
    const spear = state('b', 'blue', [2, 5], 16, undefined, '长枪')
    const sword = state('r', 'red', [9, 5], 16, undefined, '短剑')
    const d = decide(spear, sword)
    expect(d.action.type).toBe('move')
    if (d.action.type !== 'move') return
    const [x, y] = d.action.to
    expect(Math.max(Math.abs(x - 9), Math.abs(y - 5))).toBeGreaterThanOrEqual(2)
  })

  it('弓手被贴脸、又没副武器可换：退到射得着、对方够不着的地方', () => {
    const archer = state('b', 'blue', [6, 5], 16, undefined, '弓箭')
    const boxer = state('r', 'red', [7, 5], 16)
    const d = decide(archer, boxer)
    expect(d.action.type).toBe('move')
    if (d.action.type !== 'move') return
    const [x, y] = d.action.to
    expect(Math.max(Math.abs(x - 7), Math.abs(y - 5))).toBeGreaterThanOrEqual(3)
  })

  it('稳守：敌人快到跟前就原地等，最多连等两次', () => {
    const me = state('b', 'blue', [4, 5], 16, 'defensive')
    const foe = state('r', 'red', [7, 5], 16)
    expect(decide(me, foe).action.type).toBe('rest')
    expect(decide(me, foe).action.type).toBe('rest')
    expect(decide(me, foe).action.type).toBe('move')
  })
})
