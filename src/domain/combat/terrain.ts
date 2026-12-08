// 地形：生成每场的布局 + 查某一格是什么地形。详见 docs/02-combat-system.md §1.5。
//
// 立柱直接并进墙（寻路、视线、移动三处已经认墙）；高台和沙坑是两个集合，
// 由 grid.ts（移动消耗）和 resolver.ts（命中 / 伤害 / 视线）来查。

import { TERRAIN_LAYOUT, type TerrainKind } from '../../data/terrain'
import type { Pos, TerrainCell } from '../../models/Battle'
import { Rng } from '../rng'
import { chebyshev, posKey } from './grid'
import type { TerrainSets } from './types'

export const NO_TERRAIN: TerrainSets = { pit: new Set(), platform: new Set() }

export function terrainSets(cells: readonly TerrainCell[] | undefined): TerrainSets {
  const pit = new Set<string>()
  const platform = new Set<string>()
  for (const c of cells ?? []) {
    if (c.kind === 'pit') pit.add(posKey(c.pos))
    else if (c.kind === 'platform') platform.add(posKey(c.pos))
  }
  return { pit, platform }
}

/** 地形里的立柱（当墙用） */
export function pillarsOf(cells: readonly TerrainCell[] | undefined): Pos[] {
  return (cells ?? []).filter((c) => c.kind === 'pillar').map((c) => c.pos)
}

/**
 * 按 seed 摆一场的地形。用**自己的** Rng（不动战斗那条随机数流），所以同 seed 必复现。
 * 只在左半场挑格子，再镜像到右半场：两队面对的地形完全对称。
 */
export function generateTerrain(
  width: number,
  height: number,
  seed: number,
  walls: ReadonlySet<string>,
): TerrainCell[] {
  const L = TERRAIN_LAYOUT
  if (width < L.minSize[0] || height < L.minSize[1]) return []
  const rng = new Rng((seed ^ 0x7e44a1) >>> 0)
  // 左半场能放的格子：让开出场带、不贴中线（镜像后中间留一条通道）、不贴上下边
  const half = Math.floor(width / 2)
  const free: Pos[] = []
  for (let x = L.edgeCols; x < half - 1; x++)
    for (let y = 1; y < height - 1; y++) if (!walls.has(`${x},${y}`)) free.push([x, y])
  const out: TerrainCell[] = []
  const used = new Set<string>()
  const solid: Pos[] = []
  const put = (pos: Pos, kind: TerrainKind) => {
    used.add(posKey(pos))
    out.push({ pos, kind })
  }
  const pickSolid = (kind: TerrainKind, n: number) => {
    for (let i = 0; i < n; i++) {
      const ok = free.filter(
        (p) => !used.has(posKey(p)) && solid.every((q) => chebyshev(p, q) >= L.spacing),
      )
      if (!ok.length) return
      const p = rng.pick(ok)
      solid.push(p)
      put(p, kind)
    }
  }
  pickSolid('pillar', L.pillars)
  pickSolid('platform', L.platforms)
  for (let i = 0; i < L.pits; i++) {
    // 沙坑：挑一格起头，往相邻的空格长到 pitCells 格
    const ok = free.filter((p) => !used.has(posKey(p)) && solid.every((q) => chebyshev(p, q) >= 2))
    if (!ok.length) break
    const patch: Pos[] = [rng.pick(ok)]
    put(patch[0], 'pit')
    while (patch.length < L.pitCells) {
      const next = free.filter(
        (p) =>
          !used.has(posKey(p)) &&
          solid.every((q) => chebyshev(p, q) >= 2) &&
          patch.some((q) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) === 1),
      )
      if (!next.length) break
      const p = rng.pick(next)
      patch.push(p)
      put(p, 'pit')
    }
  }
  // 镜像到右半场
  const mirrored = out.map((c) => ({ kind: c.kind, pos: [width - 1 - c.pos[0], c.pos[1]] as Pos }))
  return [...out, ...mirrored]
}
