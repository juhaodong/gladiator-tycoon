// 兵器架开 / 盾挡 / 灵活脚步（docs/02 §5.3、docs/03 §12、docs/99 §7.34）

import { describe, expect, it } from 'vitest'

import { runBattle } from '../src/domain/combat'
import { generateFighter } from '../src/domain/fighter/generate'
import { Rng } from '../src/domain/rng'
import { PROF } from '../src/data/proficiencies'
import { WEAPONS } from '../src/data/weapons'
import type { BattleEvent } from '../src/models/Battle'
import type { Fighter } from '../src/models/Fighter'

/** 主武器 60，其余 10，盾压到 5（不挎盾）；shield = true 时盾排第二 */
function armed(
  f: Fighter,
  main: number,
  id: string,
  skills: string[] = [],
  shield = false,
): Fighter {
  const p = [10, 10, 10, 5, 10, 10, 10]
  p[main] = 60
  if (shield) p[PROF.SHIELD] = 50
  return {
    ...f,
    id,
    skills,
    proficiencies: p as unknown as Fighter['proficiencies'],
    preferredWeapon: main as Fighter['preferredWeapon'],
  }
}

async function fights(
  n: number,
  a: (f: Fighter, i: number) => Fighter,
  b: (f: Fighter, i: number) => Fighter,
) {
  const all: BattleEvent[][] = []
  for (let i = 0; i < n; i++) {
    const base = generateFighter(new Rng(300 + i))
    const { events } = await runBattle({
      blueRoster: [a(base, i)],
      redRoster: [b(base, i)],
      seed: i + 1,
    })
    all.push(events)
  }
  return all
}

describe('兵器架开', () => {
  it('近战对近战会架开；架开不掉血，触发格挡类技能的时机', async () => {
    const runs = await fights(
      20,
      (f, i) => armed(f, PROF.DOUBLE, 'a' + i, ['格挡反击']),
      (f, i) => armed(f, PROF.SINGLE, 'b' + i),
    )
    let parries = 0
    for (const ev of runs)
      ev.forEach((e, k) => {
        if (e.type !== 'parry') return
        parries++
        // 架开之后紧跟着的不是这一下的伤害
        const next = ev.slice(k + 1).find((x) => x.type === 'damage' || x.type === 'attack-attempt')
        if (next?.type === 'damage') expect(next.targetId).not.toBe(e.targetId)
      })
    expect(parries).toBeGreaterThan(10)
  })

  it('拳头、弓、投枪不架，也架不住箭', async () => {
    const runs = await fights(
      20,
      (f, i) => armed(f, PROF.BARE, 'a' + i),
      (f, i) => armed(f, 6, 'b' + i),
    )
    for (const ev of runs) expect(ev.some((e) => e.type === 'parry')).toBe(false)
  })
})

describe('盾挡', () => {
  it('举盾的人一场能挡下几次（以前几乎为零）', async () => {
    const runs = await fights(
      20,
      (f, i) => armed(f, PROF.SINGLE, 'a' + i, [], true),
      (f, i) => armed(f, PROF.DOUBLE, 'b' + i),
    )
    const blocks = runs.flat().filter((e) => e.type === 'block').length
    expect(blocks / runs.length).toBeGreaterThan(0.8)
  })
})

describe('灵活脚步', () => {
  it('同一回合先走后打', async () => {
    const runs = await fights(
      20,
      (f, i) => armed(f, PROF.SINGLE, 'a' + i, ['灵活脚步']),
      (f, i) => armed(f, PROF.SINGLE, 'b' + i),
    )
    let both = 0
    for (const ev of runs) {
      let mover: string | null = null
      for (const e of ev) {
        if (e.type === 'turn-begin') mover = null
        else if (e.type === 'move') mover = e.fighterId
        else if (e.type === 'attack-attempt' && mover === e.attackerId) {
          both++
          expect(e.attackerId.startsWith('a')).toBe(true)
        }
      }
    }
    expect(both).toBeGreaterThan(2)
  })

  it('弓手打完往后撤（风筝），但被近战贴着时不能先撤再射', async () => {
    const bow = WEAPONS.find((w) => w.type === 'Arrow')!
    const runs = await fights(
      20,
      (f, i) => armed(f, bow.proficiency, 'a' + i, ['灵活脚步']),
      (f, i) => armed(f, PROF.DOUBLE, 'b' + i),
    )
    let kites = 0
    for (const ev of runs) {
      let attacked = false
      let engagedAtStart = false
      let moved = false
      const pos = new Map<string, readonly [number, number]>()
      for (const e of ev) {
        if (e.type === 'battle-begin') {
          for (const p of [...e.bluePositions, ...e.redPositions]) pos.set(p.id, p.pos)
        } else if (e.type === 'turn-begin') {
          attacked = false
          moved = false
          const me = pos.get(e.fighterId)
          const foe = [...pos.entries()].find(([id]) => id !== e.fighterId)?.[1]
          engagedAtStart =
            e.fighterId.startsWith('a') &&
            !!me &&
            !!foe &&
            Math.max(Math.abs(me[0] - foe[0]), Math.abs(me[1] - foe[1])) <= 2
        } else if (e.type === 'move') {
          pos.set(e.fighterId, e.to)
          if (attacked && e.fighterId.startsWith('a')) kites++
          moved = true
        } else if (e.type === 'attack-attempt' && e.attackerId.startsWith('a')) {
          // 被双手剑（够 2 格）贴着开局：不能撤一步再射
          if (engagedAtStart) expect(moved).toBe(false)
          attacked = true
        }
      }
    }
    expect(kites).toBeGreaterThan(5)
  })
})
