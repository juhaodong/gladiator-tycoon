// 7 件武器，索引与 proficiencies.ts 一一对应。
// 详见 docs/04-weapons-catalogue.md / docs/07-data-tables.md §4。

import type { ProficiencyIndex } from './proficiencies'

export type WeaponType =
  | 'BareHand'
  | 'Single'
  | 'Double'
  | 'Shield'
  | 'Long'
  | 'Spire'
  | 'Arrow'

export interface Weapon {
  proficiency: ProficiencyIndex
  name: string
  type: WeaponType
  rear: number // 最近攻击距离（格）
  far: number // 最远攻击距离（格）
  toughness: number // 韧性，参与护甲差伤害修正
  damage: number // 基础伤害项
  count?: number // 弹药（远程）
  hp?: number // 耐久（盾）
}

export const WEAPONS: readonly Weapon[] = [
  { proficiency: 0, name: '徒手', type: 'BareHand', rear: 0, far: 1, toughness: 0, damage: 8 },
  { proficiency: 1, name: '短剑', type: 'Single', rear: 0, far: 1, toughness: 8, damage: 12 },
  { proficiency: 2, name: '双手剑', type: 'Double', rear: 0, far: 2, toughness: 12, damage: 16 },
  {
    proficiency: 3,
    name: '盾牌',
    type: 'Shield',
    rear: 0,
    far: 1,
    toughness: 16,
    damage: 10,
    hp: 400,
  },
  { proficiency: 4, name: '长枪', type: 'Long', rear: 1, far: 3, toughness: 24, damage: 12 },
  {
    proficiency: 5,
    name: '投枪',
    type: 'Spire',
    rear: 2,
    far: 12,
    toughness: 18,
    damage: 36,
    count: 2,
  },
  {
    proficiency: 6,
    name: '弓箭',
    type: 'Arrow',
    rear: 3,
    far: 25,
    toughness: 24,
    damage: 24,
    count: 15,
  },
]

export function getWeaponByProficiency(prof: ProficiencyIndex): Weapon {
  return WEAPONS[prof]
}
