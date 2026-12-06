// 14 个出身文化。详见 docs/01-fighter-system.md §4 / docs/07-data-tables.md §5。

import type { PropertyVector } from './properties'

export interface Culture {
  name: string
  bonus: PropertyVector // [体, 敏, 魅, 智, 直, 意]
  giftedSkills: readonly string[] // 文化赠送技能，不占技能槽
  flavor: string // 文化的简短人设标签（给 LLM system prompt 和 UI 用）
}

export const CULTURES: readonly Culture[] = [
  { name: '罗马', bonus: [2, 2, 0, 0, 0, 2], giftedSkills: [], flavor: '纪律、阵列、荣耀' },
  { name: '高卢', bonus: [0, 3, 0, 0, 3, 0], giftedSkills: [], flavor: '骁勇、奔袭、酒火' },
  { name: '不列颠', bonus: [0, 0, 0, 0, 0, 0], giftedSkills: ['偏斜'], flavor: '冷面、闪避、林雾' },
  { name: '蛮族', bonus: [3, 3, 0, 0, 0, 0], giftedSkills: [], flavor: '怒吼、硬冲、不退' },
  { name: '东方', bonus: [0, 0, 0, 8, 0, 0], giftedSkills: [], flavor: '深谋、引诱、不动' },
  { name: '埃及', bonus: [0, 0, 8, 0, 0, 0], giftedSkills: [], flavor: '神秘、仪式、目光如刀' },
  {
    name: '希腊',
    bonus: [0, 0, 0, 0, 0, 0],
    giftedSkills: ['灵活反击'],
    flavor: '善辩、灵巧、以静制动',
  },
  {
    name: '波斯',
    bonus: [0, 0, 0, 0, 0, 0],
    giftedSkills: ['致残攻击'],
    flavor: '阴狠、奇兵、不留余地',
  },
  {
    name: '斯拉夫',
    bonus: [0, 0, 0, 0, 0, 0],
    giftedSkills: ['嗜血渴望'],
    flavor: '寒冷、持久、嗜血',
  },
  { name: '哥特', bonus: [0, 0, 0, 0, 0, 0], giftedSkills: ['绝境之虎'], flavor: '阴郁、绝境逆袭' },
  { name: '耶阿特', bonus: [3, 3, 0, 0, 0, 0], giftedSkills: ['连击'], flavor: '海狼、连击、悍勇' },
  {
    name: '北非',
    bonus: [3, 1, 1, 1, 1, 1],
    giftedSkills: ['快速回避'],
    flavor: '沙漠、敏捷、智巧',
  },
  { name: '汉', bonus: [3, 3, 1, 1, 1, 1], giftedSkills: [], flavor: '远来、沉稳、无短板' },
  {
    name: '日本',
    bonus: [0, 0, 0, 0, 0, 0],
    giftedSkills: ['绝境之虎', '致残攻击'],
    flavor: '岛夷、技双、寡言',
  },
]

export function getCulture(name: string): Culture {
  const c = CULTURES.find((x) => x.name === name)
  if (!c) throw new Error(`Unknown culture: ${name}`)
  return c
}
