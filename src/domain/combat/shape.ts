// 可站区域：把长方形网格削成贴合底图的那块沙地。
//
// 实现方式是**把沙地之外的格子标成墙**，而不是给引擎加一套"形状"概念 ——
// 墙已经被寻路、视线、移动消耗三处认了（grid.ts），复用它等于零风险接入。
//
// 超椭圆是凸的，所以两个沙地内的格子之间的直线不会穿出沙地：
// 视线不会被"外面的墙"莫名挡住。这一点是选凸形状的原因之一。

import { ARENA_SHAPE } from '../../data/arena'
import type { Pos } from '../../models/Battle'

/** 这个格子在沙地里吗？按格子中心判定。 */
export function insideArena(x: number, y: number, width: number, height: number): boolean {
  const cx = width / 2
  const cy = height / 2
  const rx = cx * ARENA_SHAPE.radiusScale
  const ry = cy * ARENA_SHAPE.radiusScale
  const nx = Math.abs((x + 0.5 - cx) / rx)
  const ny = Math.abs((y + 0.5 - cy) / ry)
  return nx ** ARENA_SHAPE.exponent + ny ** ARENA_SHAPE.exponent <= 1
}

/** 沙地之外的格子 —— 直接当墙传给引擎。 */
export function arenaWalls(width: number, height: number): Pos[] {
  const out: Pos[] = []
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!insideArena(x, y, width, height)) out.push([x, y])
    }
  }
  return out
}

/** 能站人的格子数。布阵与平衡测试用。 */
export function arenaCells(width: number, height: number): number {
  let n = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) if (insideArena(x, y, width, height)) n++
  }
  return n
}
