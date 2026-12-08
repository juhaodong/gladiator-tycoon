// 攻击解算。详见 docs/02-combat-system.md §5 / docs/07-data-tables.md §3。

import { GAME_CONSTANTS } from '../../data/constants'
import { getTactic } from '../../data/tactics'
import { TERRAIN } from '../../data/terrain'
import { GUARD } from '../../data/guard'
import { SKILL_TUNING } from '../../data/skills'
import type { BattleEvent } from '../../models/Battle'
import type { Rng } from '../rng'
import { chebyshev, lineOfSight, posKey } from './grid'
import { adjustStamina } from './stamina'
import { attackOf, damageMultOf, propAt } from './stats'
import type { FighterBattleState, BattleContext, TerrainSets } from './types'
import { guardToughness, raisedShieldHp, shieldUp, weaponState } from './loadout'
import { trySkillsAtTiming } from './skills'

// ---------- 公开 ----------

export interface AttackInput {
  attacker: FighterBattleState
  defender: FighterBattleState
  rng: Rng
  ctx: BattleContext
}

export function inRange(attacker: FighterBattleState, defender: FighterBattleState): boolean {
  const d = chebyshev(attacker.pos, defender.pos)
  return d >= attacker.weapon.rear && d <= attacker.weapon.far
}

export function losClear(
  attacker: FighterBattleState,
  defender: FighterBattleState,
  walls: ReadonlySet<string>,
  terrain?: TerrainSets,
): boolean {
  if (attacker.weapon.far <= 1) return true // 近战不查 LoS
  // 站在高台上：视线能越过一格墙 / 立柱
  const over = terrain?.platform.has(posKey(attacker.pos)) ? TERRAIN.platform.losOverWalls : 0
  return lineOfSight(attacker.pos, defender.pos, walls, over)
}

// 入口：一次完整攻击解算（含技能链 + buff 消耗 + 死亡判定）。
export function resolveAttack(input: AttackInput): void {
  const { attacker, defender, rng, ctx } = input
  if (!attacker.alive || attacker.surrendered) return
  if (!defender.alive || defender.surrendered) return

  // 0. 距离检查 —— 防御方反击 / 连击 / 跳跃攻击 也走这里。
  // 远程攻击不应让近战防御方"凭空反击"过去。够不着直接 abort，不浪费技能 trigger。
  if (!inRange(attacker, defender)) {
    const d = chebyshev(attacker.pos, defender.pos)
    ctx.events.push({
      type: 'attack-out-of-range',
      attackerId: attacker.id,
      targetId: defender.id,
      distance: d,
      weaponRear: attacker.weapon.rear,
      weaponFar: attacker.weapon.far,
    })
    return
  }

  // 1. BeforeHit 技能
  trySkillsAtTiming('BeforeHit', {
    self: attacker,
    attacker,
    defender,
    rng,
    events: ctx.events,
    resolveAttack: (a, d) => resolveAttack({ attacker: a, defender: d, rng, ctx }),
  })

  // 2. 弹药 / LoS / 体力
  const w = attacker.weapon
  if (w.ammo !== undefined) {
    if (w.ammo <= 0) {
      autoSwitchToFallback(attacker, ctx.events)
    }
  }
  if (!losClear(attacker, defender, ctx.wallSet, ctx.terrain)) {
    ctx.events.push({ type: 'attack-blocked-los', attackerId: attacker.id, targetId: defender.id })
    return
  }

  ctx.events.push({
    type: 'attack-attempt',
    attackerId: attacker.id,
    targetId: defender.id,
    weapon: attacker.weapon.name,
  })

  adjustStamina(attacker, -GAME_CONSTANTS.STAMINA_COST_ATTACK, ctx.events)
  if (attacker.weapon.ammo !== undefined) {
    attacker.weapon.ammo = Math.max(0, attacker.weapon.ammo - 1)
    ctx.events.push({
      type: 'weapon-state',
      fighterId: attacker.id,
      ammo: attacker.weapon.ammo,
    })
  }

  // 3. 命中判定
  const hitRoll = rollHit(attacker, defender, rng, ctx.terrain)
  ctx.events.push({
    type: 'attack-roll',
    attackerId: attacker.id,
    targetId: defender.id,
    hitProb: round1(hitRoll.hitProb),
    dodgeProb: round1(hitRoll.dodgeProb),
    hit: hitRoll.hit,
  })
  if (!hitRoll.hit) {
    ctx.events.push({ type: 'attack-miss', attackerId: attacker.id, targetId: defender.id })
    attacker.combo = 0
    trySkillsAtTiming('NotHitted', {
      self: attacker,
      attacker,
      defender,
      rng,
      events: ctx.events,
      resolveAttack: (a, d) => resolveAttack({ attacker: a, defender: d, rng, ctx }),
    })
    trySkillsAtTiming('Dogded', {
      self: defender,
      attacker,
      defender,
      rng,
      events: ctx.events,
      resolveAttack: (a, d) => resolveAttack({ attacker: a, defender: d, rng, ctx }),
    })
    return
  }

  // 4. 防御检定
  const damageDetail = computeDamage(attacker, defender, rng, ctx.terrain)
  const hasShield = shieldUp(defender)

  let absorbed = false
  let dodged = false
  let parried = false
  let dodgeChance = 0
  let dodgeRoll = 0
  if (hasShield) {
    // 举盾：独立的挡格概率（docs/02 §5.3）
    absorbed = rng.float(0, 100) < guardChance(defender, GUARD.shield)
  } else {
    const dodgeBoost = consumeDodgeBuff(defender)
    dodgeChance = propAt(defender, 4) * 0.7 + propAt(defender, 3) * 0.7 + dodgeBoost * 100
    dodgeRoll = rng.float(0, 100)
    if (dodgeRoll < dodgeChance) dodged = true
    // 没躲开：近战对近战，还能拿兵器架一下
    else if (canParry(attacker, defender))
      parried = rng.float(0, 100) < guardChance(defender, GUARD.parry)
  }

  if (dodged) {
    ctx.events.push({
      type: 'dodge',
      attackerId: attacker.id,
      targetId: defender.id,
      dodgeChance: round1(dodgeChance),
      roll: round1(dodgeRoll),
    })
    attacker.combo = 0
    trySkillsAtTiming('Dogded', {
      self: defender,
      attacker,
      defender,
      rng,
      events: ctx.events,
      resolveAttack: (a, d) => resolveAttack({ attacker: a, defender: d, rng, ctx }),
    })
    return
  }

  if (parried) {
    ctx.events.push({
      type: 'parry',
      attackerId: attacker.id,
      targetId: defender.id,
      weapon: defender.weapon.name,
    })
    attacker.combo = 0
    adjustStamina(defender, -GUARD.parry.stamina, ctx.events)
    // 架开和盾挡一样算「挡下」：格挡反击 / 力竭一击 都在这时触发
    trySkillsAtTiming('Blocked', {
      self: defender,
      attacker,
      defender,
      rng,
      events: ctx.events,
      resolveAttack: (a, d) => resolveAttack({ attacker: a, defender: d, rng, ctx }),
    })
    trySkillsAtTiming('GetBlocked', {
      self: attacker,
      attacker,
      defender,
      rng,
      events: ctx.events,
      resolveAttack: (a, d) => resolveAttack({ attacker: a, defender: d, rng, ctx }),
    })
    return
  }

  if (absorbed) {
    const shield = defender.offhand!
    shield.hp = Math.max(0, (shield.hp ?? 0) - damageDetail.total)
    ctx.events.push({
      type: 'block',
      attackerId: attacker.id,
      targetId: defender.id,
      shieldHp: shield.hp,
      damage: damageDetail.total,
    })
    ctx.events.push({
      type: 'weapon-state',
      fighterId: defender.id,
      shieldHp: shield.hp,
    })
    attacker.combo += 1
    adjustStamina(defender, -GAME_CONSTANTS.STAMINA_COST_BLOCK, ctx.events)
    // 盾碎了：右手的兵器照拿，只是从此只能靠闪避（weapon-state 的 shieldHp = 0 就是「碎了」）
    trySkillsAtTiming('Blocked', {
      self: defender,
      attacker,
      defender,
      rng,
      events: ctx.events,
      resolveAttack: (a, d) => resolveAttack({ attacker: a, defender: d, rng, ctx }),
    })
    trySkillsAtTiming('GetBlocked', {
      self: attacker,
      attacker,
      defender,
      rng,
      events: ctx.events,
      resolveAttack: (a, d) => resolveAttack({ attacker: a, defender: d, rng, ctx }),
    })
    return
  }

  // 5. 真伤 — 先发 damage-roll（透明 roll 详情），再发 damage（实际扣血）
  ctx.events.push({
    type: 'damage-roll',
    attackerId: attacker.id,
    targetId: defender.id,
    baseAttack: round1(damageDetail.baseAttack),
    randomPart: round1(damageDetail.randomPart),
    weaponPart: round1(damageDetail.weaponPart),
    buffMult: round1(damageDetail.buffMult),
    total: round1(damageDetail.total),
  })
  const dmg = Math.max(1, Math.round(damageDetail.total))
  defender.hp = Math.max(0, defender.hp - dmg)
  attacker.combo += 1
  consumeDamageBuffs(attacker)

  ctx.events.push({
    type: 'damage',
    attackerId: attacker.id,
    targetId: defender.id,
    amount: dmg,
    remainingHp: defender.hp,
  })

  // 6. Hitted 技能（攻击者视角）+ GetHitted（防御者视角）
  trySkillsAtTiming('Hitted', {
    self: attacker,
    attacker,
    defender,
    rng,
    events: ctx.events,
    resolveAttack: (a, d) => resolveAttack({ attacker: a, defender: d, rng, ctx }),
  })
  trySkillsAtTiming('GetHitted', {
    self: defender,
    attacker,
    defender,
    rng,
    events: ctx.events,
    resolveAttack: (a, d) => resolveAttack({ attacker: a, defender: d, rng, ctx }),
  })

  // 7. 濒死 / 死亡
  if (defender.hp <= 0) {
    defender.alive = false
    ctx.events.push({ type: 'death', fighterId: defender.id })
  } else if (defender.hp < defender.maxHp * SKILL_TUNING.lastStandHp) {
    // 濒死类技能（绝境之虎 / 全能之神）的线比纪事里「濒死」那句高：
    // 生命 30% 以下斗士就开始想投降了，线放在 10% 的话这类技能几乎从来等不到。
    trySkillsAtTiming('NearDeath', {
      self: defender,
      attacker,
      defender,
      rng,
      events: ctx.events,
      resolveAttack: (a, d) => resolveAttack({ attacker: a, defender: d, rng, ctx }),
    })
  }
}

// ---------- 命中 / 伤害公式 ----------

interface HitRoll {
  hit: boolean
  hitProb: number
  dodgeProb: number
}

function rollHit(
  attacker: FighterBattleState,
  defender: FighterBattleState,
  rng: Rng,
  terrain?: TerrainSets,
): HitRoll {
  const agiA = propAt(attacker, 1)
  const intA = propAt(attacker, 4)
  const agiD = propAt(defender, 1)
  const intD = propAt(defender, 4)
  const wisD = propAt(defender, 3)

  let hitProb = 5 + agiA * 2 + rng.range(-agiA * 1.5 + intA * 0.2, agiA * 1.5 + intA * 0.2)

  let dodgeProb = agiD + intD * 0.2 + rng.range(-agiD + wisD * 0.1, agiD + wisD * 0.1)

  // 网格修正（docs/02 §5.1）：居高临下更准；站在沙坑里更难躲
  if (highGround(attacker, defender, terrain)) hitProb += TERRAIN.platform.hit
  if (terrain?.pit.has(posKey(defender.pos))) dodgeProb += TERRAIN.pit.dodge
  // 战前军令：稳守 / 游斗更难打中，强攻 / 死斗门户大开（docs/02 §9.1）
  dodgeProb += getTactic(defender.tactic).evade

  return { hit: hitProb > dodgeProb, hitProb, dodgeProb }
}

/** 攻方在高台上、守方不在 */
function highGround(
  attacker: FighterBattleState,
  defender: FighterBattleState,
  terrain?: TerrainSets,
): boolean {
  return (
    !!terrain &&
    terrain.platform.has(posKey(attacker.pos)) &&
    !terrain.platform.has(posKey(defender.pos))
  )
}

interface DamageRoll {
  total: number
  baseAttack: number
  randomPart: number
  weaponPart: number
  buffMult: number
}

function computeDamage(
  attacker: FighterBattleState,
  defender: FighterBattleState,
  rng: Rng,
  terrain?: TerrainSets,
): DamageRoll {
  const con = propAt(attacker, 0)
  const wis = propAt(attacker, 3)
  const ba = attackOf(attacker)
  const armourDiff = attacker.weapon.toughness - guardToughness(defender)
  const weaponPart = attacker.weapon.damage * (1 + armourDiff * 0.01)

  const randomPart = rng.range(-con + wis * 0.1, con + wis * 0.4)
  let total = ba + randomPart + weaponPart

  if (attacker.weapon.far > 3) {
    const d = chebyshev(attacker.pos, defender.pos)
    const drop = Math.floor(d / 5)
    total *= Math.pow(0.95, drop)
  }

  const buffMult = damageMultOf(attacker)
  total *= buffMult

  // 地形（docs/02 §5.2）：高台向下打更疼；站在沙坑里出近战招式使不上劲
  if (highGround(attacker, defender, terrain)) total *= TERRAIN.platform.damageMult
  if (attacker.weapon.far <= 1 && terrain?.pit.has(posKey(attacker.pos)))
    total *= TERRAIN.pit.meleeDamageMult

  return {
    total: Math.max(1, total),
    baseAttack: ba,
    randomPart,
    weaponPart,
    buffMult,
  }
}

/** 挡格概率（百分点）：基础 + 敏捷、感知各给一点，封顶 */
function guardChance(
  f: FighterBattleState,
  g: { base: number; perAgi: number; perWis: number; max: number },
): number {
  return Math.min(g.max, g.base + propAt(f, 1) * g.perAgi + propAt(f, 3) * g.perWis)
}

/** 拿兵器架：两边都得是近战兵器，拳头架不住刀，弓和投枪也不是拿来架的 */
const NO_PARRY = new Set(['BareHand', 'Arrow', 'Spire'])
function canParry(attacker: FighterBattleState, defender: FighterBattleState): boolean {
  return !NO_PARRY.has(defender.weapon.type) && !NO_PARRY.has(attacker.weapon.type)
}

function round1(n: number): number {
  return Math.round(n * 10) / 10
}

// ---------- 工具 ----------

/**
 * 取走所有**一次性**的伤害增减，返回它们的乘积。
 *
 * 按名字取会出事 —— 之前是写死 'DoubleDamage' / 'BuffDamageUp' 这些内部代号，
 * 技能改个来源名就静默失效了。现在按「带 damageMult 且有时限」这个**性质**取。
 */
function consumeDamageBuffs(f: FighterBattleState): number {
  let mult = 1
  f.modifiers = f.modifiers.filter((m) => {
    if (m.damageMult === undefined || m.roundsLeft === undefined) return true
    mult *= m.damageMult
    return false
  })
  return mult
}

/**
 * 同上，取走一次性的闪避加成。规则和伤害倍率一样：
 * 有 roundsLeft 的是一次性（快速回避 / 灵活脚步），用掉就没；没有的是整场（迅捷）。
 */
function consumeDodgeBuff(f: FighterBattleState): number {
  let boost = 0
  f.modifiers = f.modifiers.filter((m) => {
    if (m.dodge === undefined) return true
    boost += m.dodge
    return m.roundsLeft === undefined
  })
  return boost
}

function autoSwitchToFallback(f: FighterBattleState, events: BattleEvent[]): void {
  if (f.secondWeapon) {
    const tmp = f.weapon
    f.weapon = f.secondWeapon
    f.secondWeapon = tmp
  } else {
    f.weapon = weaponState(0)
  }
  events.push({
    type: 'weapon-switch',
    fighterId: f.id,
    toWeapon: f.weapon.name,
    ammo: f.weapon.ammo,
    shieldHp: raisedShieldHp(f),
  })
}

// 与意志相关的投降检定（rule-based）—— 见 docs/02 §9。
export function shouldSurrender(f: FighterBattleState, rng: Rng): boolean {
  const order = getTactic(f.tactic)
  // 死斗：不许投降 —— 连骰子都不掷
  if (order.surrender === 'never') return false
  // 照常的门槛仍读 GAME_CONSTANTS（docs/07 §3 那一行）；别的令用自己的
  const threshold =
    f.tactic && f.tactic !== 'standard' ? order.surrenderHp : GAME_CONSTANTS.SURRENDER_HP_THRESHOLD
  if (f.hp >= f.maxHp * threshold) return false
  // 原型: Random(0, 50) > 意志 × 2；见好就收的人更容易松口
  return rng.float(0, 50) + order.surrenderEase > propAt(f, 5) * 2
}

/** 这道令许不许投降 —— 引擎拿它驳回 LLM 的投降 */
export function maySurrender(f: FighterBattleState): boolean {
  return getTactic(f.tactic).surrender !== 'never'
}
