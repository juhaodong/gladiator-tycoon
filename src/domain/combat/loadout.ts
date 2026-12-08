// 斗士上场带什么：右手主兵器、腰间副兵器、左臂的盾。
//
// 盾是**副手**装备（data/weapons.ts 的 grip: 'off'），不再是一件拿来砍人的「主武器」：
//   · 盾牌掌握最高的人（鱼盔斗士）= 短剑 + 大盾，两样同时在手。出手用短剑，挨打由盾来挡。
//   · 盾牌掌握排第二的人也带盾：主兵器是单手的（短剑、投枪），一开场就左盾右兵；
//     主兵器是双手的（双手剑、长枪、弓），盾背在身后、腰间配短剑，换过去就是一套短剑 + 盾。
//   · 盾只配单手兵器（短剑、投枪、拳头）。拿着双手兵器时盾背在身后，不挡；换回单手的再举起。
//
// 纯函数，引擎和战斗页（画开场的小人）共用，两边才不会对不上。

import type { ProficiencyIndex } from '../../data/proficiencies'
import { PROF } from '../../data/proficiencies'
import { SHIELD_SIDEARM, WEAPONS, type WeaponType } from '../../data/weapons'
import type { FighterBattleState, WeaponState } from './types'

export interface Loadout {
  main: ProficiencyIndex
  /** 腰间的副兵器；没有 = 只有一件 */
  second?: ProficiencyIndex
  /** 左臂的盾 */
  offhand?: ProficiencyIndex
}

export function loadoutOf(proficiencies: readonly number[], preferred: ProficiencyIndex): Loadout {
  // 盾牌掌握是最强或第二强的一项 → 带盾
  const shieldRank = proficiencies.filter(
    (v, i) => i !== PROF.SHIELD && v > proficiencies[PROF.SHIELD],
  ).length
  const carriesShield = shieldRank <= 1
  const main = preferred === PROF.SHIELD ? SHIELD_SIDEARM : preferred
  const offhand = carriesShield ? PROF.SHIELD : undefined

  // 主兵器是双手的、盾排第二：副兵器就是那把短剑 —— 换过去的同时把盾举起来
  if (carriesShield && WEAPONS[main].grip === 'two' && main !== SHIELD_SIDEARM)
    return { main, second: SHIELD_SIDEARM, offhand }

  // 其余：副兵器 = 剩下的里熟练度最高的；盾和已经在手里的不算
  let second: ProficiencyIndex | undefined
  let best = -1
  for (let i = 0; i < proficiencies.length; i++) {
    if (i === main || i === PROF.SHIELD) continue
    if (proficiencies[i] > best) {
      best = proficiencies[i]
      second = i as ProficiencyIndex
    }
  }
  return { main, second, offhand }
}

export function weaponState(idx: ProficiencyIndex): WeaponState {
  const w = WEAPONS[idx]
  return {
    proficiency: w.proficiency,
    name: w.name,
    type: w.type,
    grip: w.grip,
    rear: w.rear,
    far: w.far,
    toughness: w.toughness,
    damage: w.damage,
    ammo: w.count,
    hp: w.hp,
  }
}

/** 盾现在能不能挡：有盾、没碎、右手拿的不是双手兵器 */
export function shieldUp(f: FighterBattleState): boolean {
  return !!f.offhand && (f.offhand.hp ?? 0) > 0 && f.weapon.grip !== 'two'
}

/** 挡格时算韧性用的「护甲」：举着盾就按盾，否则按手里的兵器 */
export function guardToughness(f: FighterBattleState): number {
  return shieldUp(f) ? Math.max(f.weapon.toughness, f.offhand!.toughness) : f.weapon.toughness
}

/** weapon-switch 事件里带的盾耐久：举着才带，背在身后 / 没盾就不带 */
export function raisedShieldHp(f: FighterBattleState): number | undefined {
  return shieldUp(f) ? f.offhand!.hp : undefined
}

/**
 * 画面上按哪个流派的行头画这个人（3D 小人、头像）。
 *
 * 举着盾、右手是短剑 = 鱼盔斗士那一套（大盾 + 短剑）。其余按手里那件兵器。
 * 老回放里主武器直接叫「盾牌」，照样落到 Shield。
 */
export function lookOf(weaponName: string, raisedShield: number | undefined): WeaponType {
  const type = WEAPONS.find((w) => w.name === weaponName)?.type ?? 'BareHand'
  if (type === 'Single' && (raisedShield ?? 0) > 0) return 'Shield'
  return type
}
