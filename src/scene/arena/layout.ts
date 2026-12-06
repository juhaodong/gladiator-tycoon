// 竞技场的尺度约定：一个战斗格子 = 1 米，场地中心在原点；阵营色。

import { GAME_CONSTANTS } from '../../data/constants'

export const TEAM_BLUE = '#2F6BFF'
export const TEAM_RED = '#E8343A'

const [GW, GH] = GAME_CONSTANTS.GRID_SIZE_DEFAULT

/** 格子 (x, y) 的中心 → 世界坐标 */
export function cellToWorld(x: number, y: number): [number, number, number] {
  return [x + 0.5 - GW / 2, 0, y + 0.5 - GH / 2]
}
