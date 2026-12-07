// 稀有度在界面上的样子（抽卡游戏那套：越稀有越亮、越金）。
// 普通 = 钢灰；优秀 = 钴蓝；天才 = 金；众神化身 = 朱红到金的渐变。

import type { RareType } from '../../data/rares'

interface RarityStyle {
  /** 斜角小标签 */
  badge: string
  /** 卡片外框（inset 描边 + 底色倾向） */
  frame: string
  /** 立绘后面的光 */
  glow: string
  /** 星数：1~4 */
  stars: number
}

export const RARITY: Record<RareType, RarityStyle> = {
  普通: {
    badge: 'bg-[#3a4670] text-[#dde6ff]',
    frame: 'shadow-[inset_0_0_0_1px_rgba(127,166,255,.35)]',
    glow: 'rgba(127,166,255,.25)',
    stars: 1,
  },
  优秀: {
    badge: 'bg-cobalt-500 text-white',
    frame: 'shadow-[inset_0_0_0_1px_rgba(91,140,255,.8)]',
    glow: 'rgba(47,107,255,.55)',
    stars: 2,
  },
  天才: {
    badge: 'bg-gradient-to-r from-[#ffd45a] to-[#f59e0b] text-[#3b2300]',
    frame: 'shadow-[inset_0_0_0_2px_rgba(245,184,46,.85)]',
    glow: 'rgba(245,184,46,.5)',
    stars: 3,
  },
  众神化身: {
    badge: 'bg-gradient-to-r from-verm-500 via-[#ff8a3d] to-gold-400 text-white',
    frame: 'shadow-[inset_0_0_0_2px_rgba(255,138,61,.95)]',
    glow: 'rgba(255,110,70,.6)',
    stars: 4,
  },
}

export function rarityStyle(type: RareType): RarityStyle {
  return RARITY[type]
}
