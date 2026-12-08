// 7 件武器，索引与 proficiencies.ts 一一对应。
// 详见 docs/04-weapons-catalogue.md / docs/07-data-tables.md §4。

import type { ProficiencyIndex } from './proficiencies'

export type WeaponType = 'BareHand' | 'Single' | 'Double' | 'Shield' | 'Long' | 'Spire' | 'Arrow'

/**
 * 怎么拿：
 *   one = 单手（短剑、投枪、拳头）—— 另一只手可以拿盾
 *   two = 双手（双手剑、长枪、弓）—— 拿着它时盾只能背在身后，不挡
 *   off = 副手（盾牌）—— 不单独当兵器用，套在左臂上配一件单手兵器
 */
export type Grip = 'one' | 'two' | 'off'

export interface Weapon {
  proficiency: ProficiencyIndex
  grip: Grip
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
  {
    proficiency: 0,
    name: '徒手',
    grip: 'one',
    type: 'BareHand',
    rear: 0,
    far: 1,
    toughness: 0,
    damage: 8,
  },
  {
    proficiency: 1,
    name: '短剑',
    grip: 'one',
    type: 'Single',
    rear: 0,
    far: 1,
    toughness: 8,
    damage: 12,
  },
  {
    proficiency: 2,
    name: '双手剑',
    grip: 'two',
    type: 'Double',
    rear: 0,
    far: 2,
    toughness: 12,
    damage: 16,
  },
  {
    proficiency: 3,
    name: '盾牌',
    grip: 'off',
    type: 'Shield',
    rear: 0,
    far: 1,
    toughness: 16,
    damage: 10,
    hp: 400,
  },
  {
    proficiency: 4,
    name: '长枪',
    grip: 'two',
    type: 'Long',
    rear: 1,
    far: 3,
    toughness: 24,
    damage: 12,
  },
  {
    proficiency: 5,
    name: '投枪',
    grip: 'one',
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
    grip: 'two',
    type: 'Arrow',
    rear: 3,
    far: 25,
    toughness: 24,
    damage: 24,
    count: 15,
  },
]

/**
 * 鱼盔斗士（盾牌掌握最高）右手拿的兵器：短剑。
 * 历史上的 murmillo 就是 gladius + scutum；原型 fight.js:474-495 也是「盾兵出手用副武器的数值」。
 */
export const SHIELD_SIDEARM: ProficiencyIndex = 1

export function getWeaponByProficiency(prof: ProficiencyIndex): Weapon {
  return WEAPONS[prof]
}
