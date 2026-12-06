// 场上正在画的斗士（FighterModel 挂上 / 卸下）。
// 拟声字要躲开所有人的脸、冲击帧要把所有人压成剪影、自动取景要框住所有人 —— 都从这里找人。

import type { Rig } from './fighter/rig'

export const LIVE_RIGS = new Set<Rig>()
