// 地形回归：立柱 / 高台 / 沙坑。数字在 src/data/terrain.ts，规则见 docs/02 §1.5。

import { describe, expect, it } from 'vitest'

import { GAME_CONSTANTS } from '../src/data/constants'
import { TERRAIN, TERRAIN_LAYOUT } from '../src/data/terrain'
import { arenaWalls, runBattle } from '../src/domain/combat'
import { findPath, lineOfSight, posKey, reachableTiles } from '../src/domain/combat/grid'
import { generateTerrain, terrainSets } from '../src/domain/combat/terrain'
import { generateFighter } from '../src/domain/fighter/generate'
import { Rng } from '../src/domain/rng'

const [W, H] = GAME_CONSTANTS.GRID_SIZE_DEFAULT
const WALLS = new Set(arenaWalls(W, H).map((p) => posKey(p)))
const NONE = new Set<string>()

describe('地形布局', () => {
  it('同 seed 必复现', () => {
    expect(generateTerrain(W, H, 42, WALLS)).toEqual(generateTerrain(W, H, 42, WALLS))
  })

  it('左右镜像对称：两队面对的地形一样', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const cells = generateTerrain(W, H, seed, WALLS)
      const keys = new Set(cells.map((c) => `${c.kind}:${c.pos[0]},${c.pos[1]}`))
      for (const c of cells)
        expect(keys.has(`${c.kind}:${W - 1 - c.pos[0]},${c.pos[1]}`)).toBe(true)
    }
  })

  it('数量按表来，让开出场带，不压在墙上也不互相重叠', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const cells = generateTerrain(W, H, seed, WALLS)
      const count = (k: string) => cells.filter((c) => c.kind === k).length
      expect(count('pillar')).toBe(TERRAIN_LAYOUT.pillars * 2)
      expect(count('platform')).toBe(TERRAIN_LAYOUT.platforms * 2)
      expect(count('pit')).toBe(TERRAIN_LAYOUT.pits * TERRAIN_LAYOUT.pitCells * 2)
      const seen = new Set<string>()
      for (const c of cells) {
        const k = posKey(c.pos)
        expect(seen.has(k)).toBe(false)
        seen.add(k)
        expect(WALLS.has(k)).toBe(false)
        expect(c.pos[0]).toBeGreaterThanOrEqual(TERRAIN_LAYOUT.edgeCols)
        expect(c.pos[0]).toBeLessThanOrEqual(W - 1 - TERRAIN_LAYOUT.edgeCols)
      }
    }
  })

  it('小场地不放地形', () => {
    const [w, h] = GAME_CONSTANTS.GRID_SIZE_SMALL
    expect(generateTerrain(w, h, 7, NONE)).toEqual([])
  })
})

describe('地形规则', () => {
  it('走进沙坑按倍率、走上高台多花几点', () => {
    const t = terrainSets([
      { pos: [1, 0], kind: 'pit' },
      { pos: [3, 0], kind: 'platform' },
    ])
    const straight = GAME_CONSTANTS.MOVE_COST_STRAIGHT
    const pit = findPath([0, 0], [1, 0], 5, 1, NONE, NONE, 99, t)
    expect(pit?.cost).toBe(straight * TERRAIN.pit.moveMult)
    const up = findPath([2, 0], [3, 0], 5, 1, NONE, NONE, 99, t)
    expect(up?.cost).toBe(straight + TERRAIN.platform.moveBonus)
    // 不给地形 = 原来的消耗
    expect(findPath([0, 0], [1, 0], 5, 1, NONE, NONE, 99)?.cost).toBe(straight)
  })

  it('移动点不够就上不了高台', () => {
    const t = terrainSets([{ pos: [1, 0], kind: 'platform' }])
    const tiles = reachableTiles([0, 0], 3, 1, NONE, NONE, GAME_CONSTANTS.MOVE_COST_STRAIGHT, t)
    expect(tiles).toEqual([])
  })

  it('立柱挡视线；站在高台上能越过一格', () => {
    const wall = new Set(['2,0'])
    expect(lineOfSight([0, 0], [4, 0], wall)).toBe(false)
    expect(lineOfSight([0, 0], [4, 0], wall, TERRAIN.platform.losOverWalls)).toBe(true)
    // 两格墙越不过去
    expect(lineOfSight([0, 0], [4, 0], new Set(['1,0', '2,0']), 1)).toBe(false)
  })
})

describe('带地形的整场战斗', () => {
  const squad = (seed: number, n: number) => {
    const rng = new Rng(seed)
    return Array.from({ length: n }, (_, i) => generateFighter(rng, { id: `f${seed}-${i}` }))
  }

  it('开场事件带着地形；没人站进立柱；走位路线不穿立柱', async () => {
    for (let seed = 1; seed <= 8; seed++) {
      const out = await runBattle({
        blueRoster: squad(seed, 3),
        redRoster: squad(seed + 100, 3),
        seed,
      })
      const begin = out.events[0]
      if (begin.type !== 'battle-begin') throw new Error('第一条不是 battle-begin')
      expect(begin.terrain?.length).toBeGreaterThan(0)
      const pillars = new Set(
        (begin.terrain ?? []).filter((c) => c.kind === 'pillar').map((c) => posKey(c.pos)),
      )
      for (const p of [...begin.bluePositions, ...begin.redPositions])
        expect(pillars.has(posKey(p.pos))).toBe(false)
      for (const e of out.events) {
        if (e.type !== 'move') continue
        expect(pillars.has(posKey(e.to))).toBe(false)
        for (const p of e.path ?? []) expect(pillars.has(posKey(p))).toBe(false)
      }
    }
  })

  it('规则型 AI 会占高台、少站沙坑', async () => {
    let onPlatform = 0
    let inPit = 0
    let moves = 0
    for (let seed = 1; seed <= 24; seed++) {
      const out = await runBattle({
        blueRoster: squad(seed, 3),
        redRoster: squad(seed + 100, 3),
        seed,
      })
      const begin = out.events[0]
      if (begin.type !== 'battle-begin') throw new Error('第一条不是 battle-begin')
      const of = (kind: string) =>
        new Set((begin.terrain ?? []).filter((c) => c.kind === kind).map((c) => posKey(c.pos)))
      const platform = of('platform')
      const pit = of('pit')
      for (const e of out.events) {
        if (e.type !== 'move') continue
        moves++
        if (platform.has(posKey(e.to))) onPlatform++
        if (pit.has(posKey(e.to))) inPit++
      }
    }
    // 场上高台只有 2 格、沙坑 12 格：不挑的话落在沙坑的次数会是高台的好几倍
    expect(onPlatform).toBeGreaterThan(inPit)
  })

  it('同 seed 两次跑出一模一样的事件流', async () => {
    const run = () => runBattle({ blueRoster: squad(5, 3), redRoster: squad(105, 3), seed: 5 })
    expect((await run()).events).toEqual((await run()).events)
  })

  it('传 terrain: [] 就是光秃秃的沙地', async () => {
    const out = await runBattle({
      blueRoster: squad(3, 2),
      redRoster: squad(103, 2),
      seed: 3,
      config: { terrain: [] },
    })
    const begin = out.events[0]
    expect(begin.type === 'battle-begin' && begin.terrain).toBeFalsy()
  })
})
