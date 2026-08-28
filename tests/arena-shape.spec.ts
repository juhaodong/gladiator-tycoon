// 沙地形状回归：可站区域贴合底图那块圆角沙地。
// 形状参数在 src/data/arena.ts，改那个数就来跑这一组。

import { describe, expect, it } from 'vitest'

import { GAME_CONSTANTS } from '../src/data/constants'
import { arenaCells, arenaWalls, insideArena, runBattle } from '../src/domain/combat'
import { generateFighter } from '../src/domain/fighter/generate'
import { Rng } from '../src/domain/rng'

const SIZES: readonly (readonly [number, number])[] = [
  GAME_CONSTANTS.GRID_SIZE_SMALL,
  GAME_CONSTANTS.GRID_SIZE_DEFAULT,
  GAME_CONSTANTS.GRID_SIZE_LARGE,
]

describe('沙地形状', () => {
  it('四角被削掉，中心永远在场内', () => {
    for (const [w, h] of SIZES) {
      expect(insideArena(0, 0, w, h)).toBe(false)
      expect(insideArena(w - 1, 0, w, h)).toBe(false)
      expect(insideArena(0, h - 1, w, h)).toBe(false)
      expect(insideArena(w - 1, h - 1, w, h)).toBe(false)
      expect(insideArena(Math.floor(w / 2), Math.floor(h / 2), w, h)).toBe(true)
    }
  })

  it('削掉的是"角"而不是"一大半"：可站格子仍占八成以上', () => {
    for (const [w, h] of SIZES) {
      const ratio = arenaCells(w, h) / (w * h)
      expect(ratio).toBeGreaterThan(0.8)
      expect(ratio).toBeLessThan(1)
    }
  })

  it('左右两端仍留得下人 —— 否则布阵会被挤到中间', () => {
    for (const [w, h] of SIZES) {
      const leftmost = Array.from({ length: h }, (_, r) => insideArena(0, r, w, h))
      const rightmost = Array.from({ length: h }, (_, r) => insideArena(w - 1, r, w, h))
      expect(leftmost.filter(Boolean).length).toBeGreaterThanOrEqual(2)
      expect(rightmost.filter(Boolean).length).toBeGreaterThanOrEqual(2)
    }
  })

  it('墙 = 网格减去沙地，两者不重叠也不漏', () => {
    for (const [w, h] of SIZES) {
      expect(arenaWalls(w, h).length + arenaCells(w, h)).toBe(w * h)
      for (const [x, y] of arenaWalls(w, h)) expect(insideArena(x, y, w, h)).toBe(false)
    }
  })
})

describe('布阵不会把人放进石墙里', () => {
  it('1v1 / 3v3 / 5v5 的出场位置全部在沙地内', async () => {
    for (const size of [1, 3, 5]) {
      for (let seed = 1; seed <= 12; seed++) {
        const rng = new Rng(seed * 31)
        const blue = Array.from({ length: size }, () => generateFighter(rng))
        const red = Array.from({ length: size }, () => generateFighter(rng))
        const [w, h] = GAME_CONSTANTS.GRID_SIZE_DEFAULT
        const { events } = await runBattle({
          blueRoster: blue,
          redRoster: red,
          seed,
          config: { width: w, height: h, roundLimit: 3 },
        })
        const begin = events.find((e) => e.type === 'battle-begin')
        expect(begin?.type).toBe('battle-begin')
        if (begin?.type !== 'battle-begin') continue
        for (const p of [...begin.bluePositions, ...begin.redPositions]) {
          expect(insideArena(p.pos[0], p.pos[1], w, h)).toBe(true)
        }
        // 两队仍然分处两端 —— 圆角不该把双方挤到一起
        const blueX = begin.bluePositions.map((p) => p.pos[0])
        const redX = begin.redPositions.map((p) => p.pos[0])
        expect(Math.min(...redX)).toBeGreaterThan(Math.max(...blueX))
      }
    }
  })

  it('人没有站在同一个格子上', async () => {
    const rng = new Rng(7)
    const blue = Array.from({ length: 5 }, () => generateFighter(rng))
    const red = Array.from({ length: 5 }, () => generateFighter(rng))
    const [w, h] = GAME_CONSTANTS.GRID_SIZE_LARGE
    const { events } = await runBattle({
      blueRoster: blue,
      redRoster: red,
      seed: 99,
      config: { width: w, height: h, roundLimit: 3 },
    })
    const begin = events.find((e) => e.type === 'battle-begin')
    if (begin?.type !== 'battle-begin') throw new Error('没有开场事件')
    const keys = [...begin.bluePositions, ...begin.redPositions].map(
      (p) => `${p.pos[0]},${p.pos[1]}`,
    )
    expect(new Set(keys).size).toBe(keys.length)
  })
})

describe('削角之后战斗仍然打得完', () => {
  it('1v1 二十场都能分出胜负或和局，没有卡死', async () => {
    for (let s = 1; s <= 20; s++) {
      const blue = generateFighter(new Rng(s * 7))
      const red = generateFighter(new Rng(s * 13))
      const { result } = await runBattle({ blueRoster: [blue], redRoster: [red], seed: s })
      expect(['blue', 'red', 'draw']).toContain(result.winner)
      expect(result.totalTurns).toBeLessThan(500)
    }
  })
})
