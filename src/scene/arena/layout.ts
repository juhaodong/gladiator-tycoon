// 竞技场的尺度约定：一个战斗格子 = 1 米，场地中心在原点；阵营色。

import { ARENA_SHAPE } from '../../data/arena'
import { GAME_CONSTANTS } from '../../data/constants'

export const TEAM_BLUE = '#2F6BFF'
export const TEAM_RED = '#E8343A'

const [GW, GH] = GAME_CONSTANTS.GRID_SIZE_DEFAULT

/** 格子 (x, y) 的中心 → 世界坐标 */
export function cellToWorld(x: number, y: number): [number, number, number] {
  return [x + 0.5 - GW / 2, 0, y + 0.5 - GH / 2]
}

/** 看台最外圈离沙地边多远（米）：墙内退 0.5 + 墙厚 0.6 + 三层看台各 2（和 Arena.tsx 一致） */
export const ARENA_OUTER = 7.1

/**
 * 镜头放在这里，看场内会不会被建筑挡：在看台外圈以内、而且高过后墙上的桅杆（遮阳布会自己让开）；
 * 或者就在沙地上空的开口里。
 */
export function clearShot(p: { x: number; y: number; z: number }): boolean {
  const { radiusScale, exponent } = ARENA_SHAPE
  const k = (off: number) =>
    Math.pow(Math.abs(p.x) / ((GW / 2) * radiusScale + off), exponent) +
    Math.pow(Math.abs(p.z) / ((GH / 2) * radiusScale + off), exponent)
  if (k(0.9) < 1) return true
  return k(ARENA_OUTER) < 1 && p.y > 10.6
}
