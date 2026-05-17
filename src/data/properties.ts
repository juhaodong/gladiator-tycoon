// 6 项属性：索引顺序固定，详见 docs/01-fighter-system.md §2。

export const PROPERTY_NAMES = ['体质', '敏捷', '魅力', '智慧', '直觉', '意志'] as const

export const PROP = {
  CON: 0, // 体质 constitution
  AGI: 1, // 敏捷 agility
  CHA: 2, // 魅力 charisma
  WIS: 3, // 战斗智慧 wisdom
  INT: 4, // 直觉 intuition
  WIL: 5, // 意志 willpower
} as const

export type PropertyIndex = 0 | 1 | 2 | 3 | 4 | 5

export type PropertyVector = readonly [number, number, number, number, number, number]
