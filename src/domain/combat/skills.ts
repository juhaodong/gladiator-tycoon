// 技能 effect 注册表。详见 docs/03-skills-catalogue.md。
// MVP 实现了对战斗体验最重要的若干 effect；其余仅产出 skill-trigger 日志事件（仍按 chance 滚检定）。
// 缺失的 effect 在 TODO 中标注，Phase 2.5+ 补全。

import { addModifier, attackOf } from './stats'
import type { SkillTiming } from '../../data/skills'
import { getSkill } from '../../data/skills'
import { WEAPONS, type WeaponType } from '../../data/weapons'
import type { BattleEvent, SkillTextParams } from '../../models/Battle'
import type { FighterBattleState, Modifier } from './types'
import type { Rng } from '../rng'
import { adjustStamina } from './stamina'

export interface SkillContext {
  self: FighterBattleState // 技能持有者
  attacker?: FighterBattleState // 攻击方（视 timing 而异）
  defender?: FighterBattleState // 防御方
  rng: Rng
  events: BattleEvent[]
  // 提供给"连击/灵活反击"等再触发一次攻击的回调，避免 skills.ts 直接 import resolver
  resolveAttack?: (attacker: FighterBattleState, defender: FighterBattleState) => void
}

type SkillFn = (ctx: SkillContext) => void

/**
 * text 是规范的中文日志（也喂给 LLM）；params 是同一句话的结构化版本，
 * 非中文界面靠它按 i18n/glossary/battle.ts 的模板重新拼句子。
 */
function emit(
  ctx: SkillContext,
  fighterId: string,
  skillName: string,
  text: string,
  params: SkillTextParams = {},
) {
  ctx.events.push({ type: 'skill-trigger', fighterId, skillName, text, params })
}

/**
 * 挂一条属性增减，**并把它写进事件流**。
 *
 * 两件事必须一起做：事件流是回放的唯一真相，
 * 只改状态不发事件的话，UI 永远算不出「他身上现在有什么」。
 */
function buff(
  ctx: SkillContext,
  target: FighterBattleState,
  skillName: string,
  m: Omit<Modifier, 'source'>,
  text: string,
  params: SkillTextParams = {},
) {
  addModifier(target, { source: skillName, ...m })
  ctx.events.push({
    type: 'skill-trigger',
    fighterId: ctx.self.id,
    skillName,
    text,
    params,
    modifier: { target: target.id, source: skillName, ...m },
  })
}

/** 远程武器 —— 投射类，够不到就摔不了人。 */
function isRanged(t: WeaponType): boolean {
  return t === 'Arrow' || t === 'Spire'
}

/**
 * 丢掉手里的主武器，改用拳头。副武器还在腰上，之后可以花一个回合抽出来。
 *
 * 发 weapon-switch 事件（带 dropped 标记）—— 沙场上的小人和战斗纪事
 * 都靠这个事件更新，不发的话画面上他还举着一把已经掉了的剑。
 */
function dropWeapon(ctx: SkillContext, f: FighterBattleState, text: string, v: string): void {
  if (f.weapon.type === 'BareHand') return
  const bare = WEAPONS[0]
  f.weapon = {
    proficiency: bare.proficiency,
    name: bare.name,
    type: bare.type,
    rear: bare.rear,
    far: bare.far,
    toughness: bare.toughness,
    damage: bare.damage,
  }
  ctx.events.push({
    type: 'weapon-switch',
    fighterId: f.id,
    toWeapon: bare.name,
    dropped: true,
  })
  ctx.events.push({
    type: 'skill-trigger',
    fighterId: f.id,
    skillName: '脱手',
    text,
    params: { s: f.id, v },
  })
}

// ============ 具体 effect ============

const heavyStrike: SkillFn = (ctx) => {
  const { defender, attacker, self } = ctx
  if (!defender) return
  defender.stun = true
  emit(ctx, self.id, '沉重打击', `${defender.name} 被击倒在地。`, { d: defender.id })
  ctx.events.push({ type: 'state-change', fighterId: defender.id, change: 'stun' })
  if (attacker) attacker.combo += 0 // 沉重打击不直接给 combo，但攻击方得"再行动"待 engine 处理
}

/**
 * 擒抱：扑上去把人按倒。
 *
 * 两条限制：
 * 1. **手里拿着远程武器就扑不了。**timing 是 Hitted，弓箭手在十格外命中
 *    同样会触发 —— 隔着半个场子把人摔倒显然说不通。
 * 2. **扑上去就得撒手。**两只手都在按人，握不住兵器。
 *    这让擒抱变成一个真正的取舍：换来一次击倒，代价是自己空着手，
 *    要么改用拳头，要么花一个回合抽副武器。
 */
const grapple: SkillFn = (ctx) => {
  const { defender, attacker, self } = ctx
  if (!defender || !attacker) return
  if (defender.stun) return
  if (isRanged(attacker.weapon.type)) return

  defender.stun = true
  emit(ctx, self.id, '擒抱', `${attacker.name} 将 ${defender.name} 按倒在地。`, {
    a: attacker.id,
    d: defender.id,
  })
  ctx.events.push({ type: 'state-change', fighterId: defender.id, change: 'stun' })
  dropWeapon(ctx, attacker, `${attacker.name} 双手按住对手，兵器脱手落地。`, 'grapple')
}

const quickPunch: SkillFn = (ctx) => {
  const { defender, attacker, self } = ctx
  if (!defender || !attacker) return
  const con = attacker.properties[0]
  defender.hp = Math.max(0, defender.hp - con)
  defender.properties[1] = Math.max(0, defender.properties[1] - 1)
  emit(
    ctx,
    self.id,
    '快速拳击',
    `${attacker.name} 一记冷拳让 ${defender.name} 步伐凌乱（-${con} HP）。`,
    { a: attacker.id, d: defender.id, n: con },
  )
}

const shieldBreak: SkillFn = (ctx) => {
  const { defender, attacker } = ctx
  if (!defender || !attacker) return
  if (defender.weapon.type !== 'Shield') return
  buff(
    ctx,
    attacker,
    '碎盾攻击',
    { damageMult: 1.4, roundsLeft: 1 },
    `盾面出现裂痕，${attacker.name} 的下一击势如破竹。`,
    { a: attacker.id, d: defender.id },
  )
}

const fatalStrike: SkillFn = (ctx) => {
  const { defender, attacker, self } = ctx
  if (!defender || !attacker) return
  const extra = Math.round(attackOf(attacker))
  defender.hp = Math.max(0, defender.hp - extra)
  emit(ctx, self.id, '致命攻击', `致命一击！${defender.name} 再失 ${extra} HP。`, {
    a: attacker.id,
    d: defender.id,
    n: extra,
  })
  ctx.events.push({
    type: 'damage',
    attackerId: attacker.id,
    targetId: defender.id,
    amount: extra,
    remainingHp: defender.hp,
  })
}

const ghostCombo: SkillFn = (ctx) => {
  const { attacker } = ctx
  if (!attacker) return
  if (attacker.combo < 7) return
  buff(
    ctx,
    attacker,
    '幽灵连击',
    { damageMult: 2, roundsLeft: 1 },
    `连击进入幽灵之境，${attacker.name} 下一击翻倍。`,
    { a: attacker.id },
  )
}

const mercifulEnd: SkillFn = (ctx) => {
  const { defender, attacker, self } = ctx
  if (!defender || !attacker) return
  if (!defender.stun) return
  defender.hp = 0
  emit(ctx, self.id, '恩赐解脱', `「你已超脱苦海。」`, { a: attacker.id, d: defender.id })
  ctx.events.push({
    type: 'damage',
    attackerId: attacker.id,
    targetId: defender.id,
    amount: 10000,
    remainingHp: 0,
  })
}

const mightyForce: SkillFn = (ctx) => {
  const { defender, self } = ctx
  if (!defender) return
  adjustStamina(defender, -40, ctx.events)
  emit(ctx, self.id, '力大无穷', `${defender.name} 一时喘不过气。`, { d: defender.id })
}

const followUp: SkillFn = (ctx) => {
  const { attacker, defender, resolveAttack, self } = ctx
  if (!attacker || !defender || !resolveAttack) return
  if (ctx.self.usedSkillFlags['连击-thisAttack']) return // 防止 attack 触发 attack 再触发的无限链
  ctx.self.usedSkillFlags['连击-thisAttack'] = true
  emit(ctx, self.id, '连击', `${attacker.name} 又是一击！`, { a: attacker.id, d: defender.id })
  resolveAttack(attacker, defender)
  ctx.self.usedSkillFlags['连击-thisAttack'] = false
}

const stunningStrike: SkillFn = (ctx) => {
  const { defender } = ctx
  if (!defender) return
  buff(ctx, defender, '眩晕重击', { props: -1 }, `${defender.name} 头晕目眩，状态下降。`, {
    d: defender.id,
  })
}

const disarm: SkillFn = (ctx) => {
  const { defender, self } = ctx
  if (!defender) return
  if (defender.weapon.type === 'BareHand') return

  // 没有副武器就是真的空手了。
  // 原来这里直接 return —— 而「对手没有备用兵器」恰恰是缴械最该生效的时候。
  if (!defender.secondWeapon) {
    emit(ctx, self.id, '缴械', `${defender.name} 的兵器被打飞，两手空空。`, {
      d: defender.id,
      v: 'bare',
    })
    dropWeapon(ctx, defender, `${defender.name} 空着两手，只剩拳头。`, 'bare')
    return
  }

  const tmp = defender.weapon
  defender.weapon = defender.secondWeapon
  defender.secondWeapon = tmp
  emit(ctx, self.id, '缴械', `${defender.name} 的兵器被打飞，临时换用 ${defender.weapon.name}。`, {
    d: defender.id,
    w: defender.weapon.name,
  })
  ctx.events.push({
    type: 'weapon-switch',
    fighterId: defender.id,
    toWeapon: defender.weapon.name,
    ammo: defender.weapon.ammo,
    shieldHp: defender.weapon.hp,
  })
}

const crippleStrike: SkillFn = (ctx) => {
  const { defender, self } = ctx
  if (!defender) return
  defender.properties[1] = Math.max(0, defender.properties[1] - 3)
  emit(ctx, self.id, '致残攻击', `${defender.name} 腿脚变得迟缓。`, { d: defender.id })
}

const swift: SkillFn = (ctx) => {
  ctx.self.movePointsRemaining += 4
  buff(ctx, ctx.self, '迅捷', { move: 4 }, `${ctx.self.name} 步伐如风。`, { s: ctx.self.id })
}

const cornered: SkillFn = (ctx) => {
  const f = ctx.self
  f.hp = Math.min(f.maxHp, f.hp + 50)
  buff(ctx, f, '绝境之虎', { props: 2 }, `${f.name} 困兽之斗，力量爆发！`, { s: f.id })
}

const omnipotent: SkillFn = (ctx) => {
  const f = ctx.self
  f.hp = Math.min(f.maxHp, f.hp + 50)
  buff(ctx, f, '全能之神', { props: 3 }, `神明垂青，${f.name} 状态全面跃升！`, { s: f.id })
}

const bloodthirst: SkillFn = (ctx) => {
  const f = ctx.self
  const bonus = Math.floor((f.maxHp - f.hp) / 30)
  if (bonus <= 0) return
  buff(ctx, f, '嗜血渴望', { props: bonus }, `失血让 ${f.name} 越战越凶（+${bonus} 全属性）。`, {
    s: f.id,
    n: bonus,
  })
}

const intimidate: SkillFn = (ctx) => {
  // 此 effect 需要"对手列表"，由 engine 在 timing=Rest 触发时把每个敌人当 defender 传入
  const enemy = ctx.defender
  if (!enemy) return
  buff(ctx, enemy, '震慑', { props: -3 }, `${enemy.name} 被气势压住，状态下滑。`, {
    s: ctx.self.id,
    d: enemy.id,
    v: 'cowed',
  })
  emit(ctx, ctx.self.id, '震慑', `${ctx.self.name} 一声怒吼，全场为之一颤。`, { s: ctx.self.id })
}

const blockCounter: SkillFn = (ctx) => {
  const { attacker, defender, self, resolveAttack } = ctx
  if (!attacker || !defender || !resolveAttack) return
  adjustStamina(defender, -10, ctx.events)
  emit(ctx, self.id, '格挡反击', `${defender.name} 顺势反击！`, { a: attacker.id, d: defender.id })
  resolveAttack(defender, attacker)
}

const desperateHit: SkillFn = (ctx) => {
  const { attacker, defender, self, resolveAttack } = ctx
  if (!attacker || !defender || !resolveAttack) return
  adjustStamina(attacker, -20, ctx.events)
  emit(ctx, self.id, '力竭一击', `${attacker.name} 咬牙再次扑上。`, {
    a: attacker.id,
    d: defender.id,
  })
  resolveAttack(attacker, defender)
}

const dodgeCounter: SkillFn = (ctx) => {
  const { attacker, defender, self, resolveAttack } = ctx
  if (!attacker || !defender || !resolveAttack) return
  if (defender.usedSkillFlags['灵活反击-fight']) return
  defender.usedSkillFlags['灵活反击-fight'] = true
  emit(ctx, self.id, '灵活反击', `${defender.name} 闪过后反手一击！`, {
    a: attacker.id,
    d: defender.id,
  })
  resolveAttack(defender, attacker)
}

const evasion: SkillFn = (ctx) => {
  // MVP: 闪避后下一次 dodge 检定 +20pp，记一个临时 buff
  addModifier(ctx.self, { source: '快速回避', dodge: 0.2, roundsLeft: 1 })
  emit(ctx, ctx.self.id, '快速回避', `${ctx.self.name} 步法连绵不断。`, { s: ctx.self.id })
}

const deflect: SkillFn = (ctx) => {
  const { attacker } = ctx
  if (!attacker) return
  attacker.skip = true
  emit(ctx, ctx.self.id, '偏斜', `${attacker.name} 攻势被引偏，下回合失衡。`, {
    a: attacker.id,
    s: ctx.self.id,
  })
  ctx.events.push({ type: 'state-change', fighterId: attacker.id, change: 'skip' })
}

const jumpAttack: SkillFn = (ctx) => {
  if (ctx.self.usedSkillFlags['跳跃攻击']) return
  ctx.self.usedSkillFlags['跳跃攻击'] = true
  // 选最近的敌人作为目标 — 简化版（engine 已传入 defender 为当前 turn 的目标）
  emit(ctx, ctx.self.id, '跳跃攻击', `${ctx.self.name} 跃身突进！`, { s: ctx.self.id })
  const { attacker, defender, resolveAttack } = ctx
  if (attacker && defender && resolveAttack) resolveAttack(attacker, defender)
}

const nimbleSteps: SkillFn = (ctx) => {
  // 仅作为 AI 决策旗标（"距离 < far 时风筝"），由 RuleBasedStrategist 通过技能列表识别
  emit(ctx, ctx.self.id, '灵活脚步', `${ctx.self.name} 以灵活脚步保持距离。`, { s: ctx.self.id })
}

const drainAvatar: SkillFn = (ctx) => {
  const { attacker, defender } = ctx
  if (!attacker || !defender) return
  const heal = Math.floor(attackOf(attacker) * 2 * 0.1)
  attacker.hp = Math.min(attacker.maxHp, attacker.hp + heal)
  buff(
    ctx,
    attacker,
    '毁灭化身',
    { damageMult: 2, roundsLeft: 1 },
    `${attacker.name} 吸取鲜血并陷入狂暴。`,
    { a: attacker.id, d: defender.id },
  )
}

// 默认仅日志
const justLog =
  (name: string): SkillFn =>
  (ctx) => {
    emit(ctx, ctx.self.id, name, `触发 ${name}（视觉效果）。`, { s: ctx.self.id, v: 'log' })
  }

const REGISTRY: Record<string, SkillFn> = {
  沉重打击: heavyStrike,
  擒抱: grapple,
  快速拳击: quickPunch,
  碎盾攻击: shieldBreak,
  致命攻击: fatalStrike,
  幽灵连击: ghostCombo,
  恩赐解脱: mercifulEnd,
  力大无穷: mightyForce,
  连击: followUp,
  眩晕重击: stunningStrike,
  缴械: disarm,
  灵活脚步: nimbleSteps,
  跳跃攻击: jumpAttack,
  偏斜: deflect,
  迅捷: swift,
  快速回避: evasion,
  灵活反击: dodgeCounter,
  致残攻击: crippleStrike,
  格挡反击: blockCounter,
  力竭一击: desperateHit,
  绝境之虎: cornered,
  嗜血渴望: bloodthirst,
  震慑: intimidate,
  全能之神: omnipotent,
  毁灭化身: drainAvatar,
}

// 解析当前 fighter 在指定 timing 上的技能触发列表（按 chance 滚检定）。
// engine 调用方式：对每个 fighter、对每个 timing 调一次 trySkillsAtTiming。
export function trySkillsAtTiming(timing: SkillTiming, ctx: SkillContext): void {
  for (const skillName of ctx.self.skills) {
    const def = getSkill(skillName)
    if (def.timing !== timing) continue
    // 条件类：幽灵连击 combo>=7 / 恩赐解脱 defender.stun 由具体 effect 内部把关
    if (ctx.rng.int(1, 100) > def.chance) continue
    const fn = REGISTRY[skillName] ?? justLog(skillName)
    fn(ctx)
  }
}

export function hasSkill(f: FighterBattleState, name: string): boolean {
  return f.skills.includes(name)
}
