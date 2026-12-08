// 场上正在画的斗士（FighterModel 挂上 / 卸下）。
// 拟声字要躲开所有人的脸、冲击帧要把所有人压成剪影、自动取景要框住所有人 —— 都从这里找人。

import type { Rig } from './fighter/rig'

export const LIVE_RIGS = new Set<Rig>()

// VRM 斗士（不是旧骨架）：拟声字躲开这些头骨（头顶往上 0.13m）；自动取景把这些包围盒也框进去
export const EXTRA_HEADS = new Set<import('three').Object3D>()
export const LIVE_BOXES = new Set<(box: import('three').Box3) => void>()

// 这一帧是不是冲击帧（只剩集中线和墨色剪影：刀光、速度线都藏掉）
export const IMPACT_ON = { value: false }
/**
 * 冲击帧放不放（战斗里只给重击和击杀；工坊默认都放）。
 * 战斗页挂上自己的判断，卸载时还原。
 */
export const IMPACT_GATE: {
  allow: () => boolean
  /** 冲击帧里留哪些斗士的剪影（按 VrmFighter 的 instance）；不给就全留 */
  keep?: (fighterId: string | undefined) => boolean
} = { allow: () => true }

/** 战斗里飞出去的箭 / 投枪由战斗页自己画（飞到目标、落地、插在人身上）；工坊里照旧由特效飞一小段 */
export const MISSILE_GATE = { external: false }

// 自动取景的焦点（工坊里远程出招时用）：出手前框住出手的人，命中时切到目标那边。
// gen 变了 = 硬切，自动取景不做「慢慢缩回来」
export const FRAME_FOCUS = { value: 'all' as 'all' | 'attacker' | 'target', gen: 0 }
