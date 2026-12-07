// 2D 网格工具 — Chebyshev / Bresenham LoS / octile A* pathfinding。
// 详见 docs/02-combat-system.md §1 与 docs/08-llm-agent-system.md §6。

import { GAME_CONSTANTS } from '../../data/constants'
import type { Pos } from '../../models/Battle'
import { TERRAIN } from '../../data/terrain'
import type { FighterBattleState, TerrainSets } from './types'

export function posKey(p: Pos): string {
  return `${p[0]},${p[1]}`
}

export function chebyshev(a: Pos, b: Pos): number {
  return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]))
}

export function inBounds(p: Pos, width: number, height: number): boolean {
  return p[0] >= 0 && p[0] < width && p[1] >= 0 && p[1] < height
}

export function occupiedSet(fighters: readonly FighterBattleState[]): Set<string> {
  const s = new Set<string>()
  for (const f of fighters) if (f.alive && !f.surrendered) s.add(posKey(f.pos))
  return s
}

// Bresenham 视线 — 起点和终点都算"看得到"；途中任意一格在 walls 中即阻挡。
// 起点本身不算阻挡（攻击者的格子）。
// over = 视线能越过几格墙（站在高台上 = 1）。
export function lineOfSight(a: Pos, b: Pos, walls: ReadonlySet<string>, over = 0): boolean {
  let blocked = 0
  let x0 = a[0]
  let y0 = a[1]
  const x1 = b[0]
  const y1 = b[1]
  const dx = Math.abs(x1 - x0)
  const dy = Math.abs(y1 - y0)
  const sx = x0 < x1 ? 1 : -1
  const sy = y0 < y1 ? 1 : -1
  let err = dx - dy

  // 步进，每步先走一格，到达终点前每一格检查 walls
  // 起点不查
  while (!(x0 === x1 && y0 === y1)) {
    const e2 = 2 * err
    if (e2 > -dy) {
      err -= dy
      x0 += sx
    }
    if (e2 < dx) {
      err += dx
      y0 += sy
    }
    if (x0 === x1 && y0 === y1) return true
    if (walls.has(`${x0},${y0}`) && ++blocked > over) return false
  }
  return true
}

// octile 邻居（8 方向）及代价
const NEIGHBORS: readonly { dx: number; dy: number; cost: number }[] = [
  { dx: 1, dy: 0, cost: GAME_CONSTANTS.MOVE_COST_STRAIGHT },
  { dx: -1, dy: 0, cost: GAME_CONSTANTS.MOVE_COST_STRAIGHT },
  { dx: 0, dy: 1, cost: GAME_CONSTANTS.MOVE_COST_STRAIGHT },
  { dx: 0, dy: -1, cost: GAME_CONSTANTS.MOVE_COST_STRAIGHT },
  { dx: 1, dy: 1, cost: GAME_CONSTANTS.MOVE_COST_DIAGONAL },
  { dx: -1, dy: 1, cost: GAME_CONSTANTS.MOVE_COST_DIAGONAL },
  { dx: 1, dy: -1, cost: GAME_CONSTANTS.MOVE_COST_DIAGONAL },
  { dx: -1, dy: -1, cost: GAME_CONSTANTS.MOVE_COST_DIAGONAL },
]

/** 走进 key 这一格的消耗：沙坑按倍率，高台再加几点 */
export function stepCost(base: number, key: string, terrain?: TerrainSets): number {
  if (!terrain) return base
  let c = base
  if (terrain.pit.has(key)) c *= TERRAIN.pit.moveMult
  if (terrain.platform.has(key)) c += TERRAIN.platform.moveBonus
  return c
}

export interface PathResult {
  path: Pos[] // 不含起点；包含终点
  cost: number
}

// 从 from 走到 to 的最短 octile 路径，受 maxCost 限制。
// 终点必须可通行（非墙且非占用）；中间格允许占用？不允许（占位规则）。
// 找不到返回 null。Dijkstra（曼哈顿启发式不安全于 octile，直接 Dijkstra 也 OK）。
export function findPath(
  from: Pos,
  to: Pos,
  width: number,
  height: number,
  walls: ReadonlySet<string>,
  occupied: ReadonlySet<string>,
  maxCost: number,
  terrain?: TerrainSets,
): PathResult | null {
  const fromKey = posKey(from)
  const toKey = posKey(to)
  if (fromKey === toKey) return { path: [], cost: 0 }
  if (walls.has(toKey) || occupied.has(toKey)) return null
  if (!inBounds(to, width, height)) return null

  type Node = { pos: Pos; cost: number }
  const dist = new Map<string, number>()
  const prev = new Map<string, Pos>()
  dist.set(fromKey, 0)

  // 简单优先队列（小型网格 OK，避免引堆库）
  const open: Node[] = [{ pos: from, cost: 0 }]

  while (open.length > 0) {
    // 取最小 cost
    let bestIdx = 0
    for (let i = 1; i < open.length; i++) {
      if (open[i].cost < open[bestIdx].cost) bestIdx = i
    }
    const node = open.splice(bestIdx, 1)[0]
    const k = posKey(node.pos)
    if (k === toKey) break
    if (node.cost > maxCost) continue
    const best = dist.get(k) ?? Infinity
    if (node.cost > best) continue

    for (const n of NEIGHBORS) {
      const np: Pos = [node.pos[0] + n.dx, node.pos[1] + n.dy]
      if (!inBounds(np, width, height)) continue
      const nk = posKey(np)
      if (walls.has(nk)) continue
      // 中间格不能占用，终点格在前面已经检查
      if (occupied.has(nk) && nk !== toKey) continue
      const newCost = node.cost + stepCost(n.cost, nk, terrain)
      if (newCost > maxCost) continue
      const prevCost = dist.get(nk) ?? Infinity
      if (newCost < prevCost) {
        dist.set(nk, newCost)
        prev.set(nk, node.pos)
        open.push({ pos: np, cost: newCost })
      }
    }
  }

  if (!dist.has(toKey)) return null
  const total = dist.get(toKey)
  if (total === undefined) return null

  // 回溯路径
  const path: Pos[] = []
  let cur: Pos | undefined = to
  while (cur && posKey(cur) !== fromKey) {
    path.unshift(cur)
    cur = prev.get(posKey(cur))
  }
  return { path, cost: total }
}

// 列出从 from 出发、成本 ≤ maxCost 的所有可达格子。
export function reachableTiles(
  from: Pos,
  width: number,
  height: number,
  walls: ReadonlySet<string>,
  occupied: ReadonlySet<string>,
  maxCost: number,
  terrain?: TerrainSets,
): { pos: Pos; cost: number }[] {
  const dist = new Map<string, number>()
  const fromKey = posKey(from)
  dist.set(fromKey, 0)
  const queue: { pos: Pos; cost: number }[] = [{ pos: from, cost: 0 }]
  const result: { pos: Pos; cost: number }[] = []
  while (queue.length > 0) {
    let bestIdx = 0
    for (let i = 1; i < queue.length; i++) {
      if (queue[i].cost < queue[bestIdx].cost) bestIdx = i
    }
    const node = queue.splice(bestIdx, 1)[0]
    const k = posKey(node.pos)
    const best = dist.get(k) ?? Infinity
    if (node.cost > best) continue
    if (k !== fromKey) result.push(node)
    for (const n of NEIGHBORS) {
      const np: Pos = [node.pos[0] + n.dx, node.pos[1] + n.dy]
      if (!inBounds(np, width, height)) continue
      const nk = posKey(np)
      if (walls.has(nk)) continue
      if (occupied.has(nk)) continue
      const newCost = node.cost + stepCost(n.cost, nk, terrain)
      if (newCost > maxCost) continue
      const prev = dist.get(nk) ?? Infinity
      if (newCost < prev) {
        dist.set(nk, newCost)
        queue.push({ pos: np, cost: newCost })
      }
    }
  }
  return result
}

// 朝目标方向迈一格 —— 简化版"前进"，给规则型 AI 用。返回相邻 8 格中朝 to 缩短距离最大的合法格。
export function stepToward(
  from: Pos,
  to: Pos,
  width: number,
  height: number,
  walls: ReadonlySet<string>,
  occupied: ReadonlySet<string>,
): Pos | null {
  let best: { pos: Pos; cost: number; dist: number } | null = null
  for (const n of NEIGHBORS) {
    const np: Pos = [from[0] + n.dx, from[1] + n.dy]
    if (!inBounds(np, width, height)) continue
    const nk = posKey(np)
    if (walls.has(nk) || occupied.has(nk)) continue
    const d = chebyshev(np, to)
    if (!best || d < best.dist || (d === best.dist && n.cost < best.cost)) {
      best = { pos: np, cost: n.cost, dist: d }
    }
  }
  return best?.pos ?? null
}

// 远离目标 —— 选距离最大的相邻合法格
export function stepAway(
  from: Pos,
  away: Pos,
  width: number,
  height: number,
  walls: ReadonlySet<string>,
  occupied: ReadonlySet<string>,
): Pos | null {
  let best: { pos: Pos; cost: number; dist: number } | null = null
  for (const n of NEIGHBORS) {
    const np: Pos = [from[0] + n.dx, from[1] + n.dy]
    if (!inBounds(np, width, height)) continue
    const nk = posKey(np)
    if (walls.has(nk) || occupied.has(nk)) continue
    const d = chebyshev(np, away)
    if (!best || d > best.dist || (d === best.dist && n.cost < best.cost)) {
      best = { pos: np, cost: n.cost, dist: d }
    }
  }
  return best?.pos ?? null
}
