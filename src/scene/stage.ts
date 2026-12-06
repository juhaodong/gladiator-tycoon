// 场上正在画的斗士（FighterModel 挂上 / 卸下）。
// 拟声字要躲开所有人的脸、冲击帧要把所有人压成剪影、自动取景要框住所有人 —— 都从这里找人。

import type { Rig } from './fighter/rig'

export const LIVE_RIGS = new Set<Rig>()

// VRM 斗士（不是旧骨架）：拟声字躲开这些头骨（头顶往上 0.13m）；自动取景把这些包围盒也框进去
export const EXTRA_HEADS = new Set<import('three').Object3D>()
export const LIVE_BOXES = new Set<(box: import('three').Box3) => void>()
