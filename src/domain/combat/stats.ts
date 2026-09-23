// 属性的唯一读法。
//
// 为什么要有这一层：技能原本**直接改 properties**，而 baseAttack / movePointsMax
// 是入场时按属性算好、存下来的快照。于是「+2 全属性」只影响命中与闪避
// （那两个读实时属性），伤害一点没变 —— 玩家看得见技能触发，看不见效果。
//
// 现在改成：
//   properties  = 底子，整场不变
//   modifiers   = 一条条**有来源、有时限**的增减
//   实际属性     = 底子 + 所有生效的 modifier，**算出来的，不存**
//
// 算出来就不会漂。加新技能时只要 push 一条 modifier，
// 不用记得同步任何派生值 —— 那正是上一版最容易漏的地方。

import type { FighterBattleState, Modifier } from './types'

/** 六维里的某一项，含所有增减。永远不会低于 0。 */
export function propAt(f: FighterBattleState, i: number): number {
  let v = f.properties[i] ?? 0
  for (const m of f.modifiers) v += m.props ?? 0
  return Math.max(0, v)
}

/** 六维全量。 */
export function propsOf(f: FighterBattleState): number[] {
  return [0, 1, 2, 3, 4, 5].map((i) => propAt(f, i))
}

/** 攻击力 = 体质 ×2 + 敏捷 ×0.5。docs/02 §4。 */
export function attackOf(f: FighterBattleState): number {
  return propAt(f, 0) * 2 + propAt(f, 1) * 0.5
}

/** 每回合的移动点上限 = 6 + 敏捷，再加上 modifier 的直接增减。 */
export function moveMaxOf(f: FighterBattleState): number {
  let v = 6 + propAt(f, 1)
  for (const m of f.modifiers) v += m.move ?? 0
  return Math.max(0, v)
}

/** 伤害倍率。多条相乘 —— 两个「双倍伤害」应该是四倍，不是三倍。 */
export function damageMultOf(f: FighterBattleState): number {
  let mult = 1
  for (const m of f.modifiers) mult *= m.damageMult ?? 1
  return mult
}

/** 加一条增减。同名来源默认叠加 —— 嗜血渴望每次休息都该再涨一点。 */
export function addModifier(f: FighterBattleState, m: Modifier): void {
  f.modifiers.push(m)
}

/**
 * 回合末给所有限时增减减一，归零的清掉。
 *
 * 不填 roundsLeft 的是整场有效（绝境之虎那种「爆发」就该留到打完）。
 */
export function tickModifiers(f: FighterBattleState): void {
  if (f.modifiers.length === 0) return
  f.modifiers = f.modifiers.filter((m) => {
    if (m.roundsLeft === undefined) return true
    m.roundsLeft -= 1
    return m.roundsLeft > 0
  })
}

/** 现在身上挂着哪些增减 —— UI 要能回答「他攻击力为什么这么高」。 */
export function activeModifiers(f: FighterBattleState): readonly Modifier[] {
  return f.modifiers
}
