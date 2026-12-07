// 地形特征。详见 docs/02-combat-system.md §1.5、docs/08-llm-agent-system.md §6.5。
//
// 三种：立柱（不能站、挡视线）、高台（上去多费移动点，居高打人更准更疼、能越过一格墙看过去）、
// 沙坑（走得慢、站不稳：近战伤害打折、更难闪）。
// 移动消耗的两个数在 constants.ts（MOVE_COST_SAND_MULT / MOVE_COST_ELEVATION_BONUS），这里引用。
//
// 改这里的数会直接改变战术空间，改完要跑 tests/terrain.spec.ts 和整套平衡测试。

import { GAME_CONSTANTS } from './constants'

export type TerrainKind = 'pillar' | 'platform' | 'pit'

export const TERRAIN = {
  pit: {
    /** 走进沙坑那一步的消耗倍率 */
    moveMult: GAME_CONSTANTS.MOVE_COST_SAND_MULT,
    /** 站在沙坑里出近战招式的伤害倍率（站不稳） */
    meleeDamageMult: 0.9,
    /** 站在沙坑里挨打时 dodgeProb 的增减 */
    dodge: -5,
  },
  platform: {
    /** 走上高台那一步多花的移动点 */
    moveBonus: GAME_CONSTANTS.MOVE_COST_ELEVATION_BONUS,
    /** 站在高台上打台下的人：hitProb 的加成 */
    hit: 5,
    /** 站在高台上打台下的人：伤害倍率 */
    damageMult: 1.15,
    /** 站在高台上，视线能越过几格墙 / 立柱 */
    losOverWalls: 1,
  },
} as const

/**
 * 规则型 AI 挑落脚点时怎么看地形（docs/02 §4.1）。两个数都折成「移动点」：
 * 同样能打到人的两个格子，高台值得多走 platformWorth 点去站，沙坑要省下 pitCost 点才肯站。
 */
export const TERRAIN_AI = {
  platformWorth: 4,
  pitCost: 3,
  /** 远程武器（far 大于这个数）已经够得着人、但脚下不是高台：这一步走得到高台就先上去 */
  rangedSeekFar: 3,
} as const

/**
 * 每场的地形怎么摆（玩家自己布置的「地形编辑器」还没做，见 docs/99 §7）。
 * 只生成左半场，再按竖直中线镜像到右半场 —— 两边拿到的地形一模一样，谁也不占便宜。
 */
export const TERRAIN_LAYOUT = {
  /** 场地小于这个尺寸不放地形（太挤） */
  minSize: [16, 10] as const,
  /** 每半场几根立柱 / 几座高台 / 几片沙坑 */
  pillars: 2,
  platforms: 1,
  pits: 2,
  /** 一片沙坑占几格（连成一片） */
  pitCells: 3,
  /** 离左右两端至少几列（让开出场带） */
  edgeCols: 6,
  /** 立柱、高台彼此至少隔几格（Chebyshev），免得堵成一堵墙 */
  spacing: 3,
} as const
