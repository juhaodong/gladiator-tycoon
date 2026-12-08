// 把结构化 BattleEvent 流翻译成可读的战斗纪事。
//
// 为什么在 domain 而不在组件里：这是纯函数、要单测、而且**必须确定性** ——
// 同一场战斗回放一百遍，读到的句子必须字字相同，否则「重看一遍」就成了另一场戏。
// 因此不用 RNG，模板由事件下标哈希选取。
//
// 文案模板在 data/combatNarration.ts；调子见 docs/00-overview.md §风格基调。

import {
  WOUND_TIER_CUTS,
  ZH_NARRATION_LINES,
  ZH_NARRATION_PHRASES,
  type NarrationLines,
  type NarrationPhrases,
  type WoundTier,
} from '../../data/combatNarration'
import { GAME_CONSTANTS } from '../../data/constants'
import { WEAPONS, type WeaponType } from '../../data/weapons'
import type { BattleEvent, Side } from '../../models/Battle'
import { hashSeed } from '../rng'

/** 叙事需要知道的选手静态信息。 */
export interface NarrationActor {
  name: string
  side: Side
  maxHp: number
}

/** 一行纪事。UI 只管按 kind/tone 上色，不再自己拼句子。 */
export interface NarratedLine {
  /** 对应的事件下标 —— React key 与「数值派」折叠都用它 */
  index: number
  kind:
    | 'meta' // 战场展开 / 回合分隔 / 战斗结束
    | 'turn' // 轮到谁
    | 'intent' // 出招意图（含 LLM 心声）
    | 'prose' // 正文纪事
    | 'skill' // 技能触发
    | 'grave' // 死亡 / 投降
    | 'stat' // 骰子与数值明细（数值派才看）
  text: string
  tone?: 'blood' | 'bronze' | 'blue' | 'muted' | 'dodge'
  /** LLM / 规则型给出的推理原文，UI 用引号单独排 */
  reasoning?: string
}

type SkillTriggerEvent = Extract<BattleEvent, { type: 'skill-trigger' }>

/**
 * 一种语言的纪事「词典」。默认是中文（data/combatNarration.ts）；
 * 界面切到其他语言时由 i18n 层传入同形的表 —— domain 自己不认识任何语言包。
 *
 * 各模板表与中文**条数一致**，所以同一场战斗在任何语言下挑中的都是「同一句」。
 */
export interface NarrationBook {
  phrases: NarrationPhrases
  lines: NarrationLines
  /** 武器名（data/weapons 的中文名）→ 显示名 */
  weapon(name: string): string
  /** 技能触发那一行 */
  skillLine(e: SkillTriggerEvent, nameOf: (id: string) => string): string
  /** 规则型的固定心声 → 显示文本；LLM 自由文本原样返回 */
  reasoning(text: string): string
}

export const ZH_NARRATION_BOOK: NarrationBook = {
  phrases: ZH_NARRATION_PHRASES,
  lines: ZH_NARRATION_LINES,
  weapon: (name) => name,
  skillLine: (e) => `${e.skillName} —— ${e.text}`,
  reasoning: (text) => text,
}

/** 按下标确定性地从模板表里挑一条。 */
function pick<T>(arr: readonly T[], salt: string): T {
  return arr[hashSeed(salt) % arr.length]
}

// 中文模板的占位符是中文（{名} {攻} {守} {部位} {兵}），所以不能用 \w —— 它不匹配 CJK。
// 其他语言的模板用英文名（{name} {a} {d} {part} {weapon}），两套一起填。
function fill(tpl: string, vars: Record<string, string>): string {
  return tpl.replace(/\{([^{}]+)\}/g, (m, k: string) => vars[k] ?? m)
}

function woundTier(amount: number, maxHp: number): WoundTier {
  const ratio = maxHp > 0 ? amount / maxHp : 0
  for (const cut of WOUND_TIER_CUTS) {
    if (ratio < cut.maxRatio) return cut.tier
  }
  return 'savage'
}

function weaponTypeOf(weaponName: string): WeaponType {
  return WEAPONS.find((w) => w.name === weaponName)?.type ?? 'BareHand'
}

/**
 * 走一遍事件流，产出纪事行。
 *
 * 有状态的地方只有一处：`weaponInHand` —— 因为「用什么砍的」决定了动作短语，
 * 而这个信息只在 `attack-attempt` 上带着，得记到随后的 `damage` 事件用。
 */
export function narrateBattle(
  events: readonly BattleEvent[],
  actors: ReadonlyMap<string, NarrationActor>,
  book: NarrationBook = ZH_NARRATION_BOOK,
): NarratedLine[] {
  const lines: NarratedLine[] = []
  const P = book.phrases
  const L = book.lines
  const weaponInHand = new Map<string, string>()

  const nameOf = (id: string) => actors.get(id)?.name ?? id.slice(0, 6)
  const maxHpOf = (id: string) => actors.get(id)?.maxHp ?? 0

  events.forEach((e, index) => {
    const push = (line: Omit<NarratedLine, 'index'>) => lines.push({ index, ...line })

    switch (e.type) {
      case 'battle-begin':
        push({
          kind: 'meta',
          text: fill(L.battleBegin, { w: `${e.width}`, h: `${e.height}` }),
          tone: 'bronze',
        })
        // 宣读军令：只念不是「照常」的人（docs/02 §9.1）
        for (const [id, tactic] of Object.entries(e.tactics ?? {})) {
          const tpl = L.tactic[tactic]
          if (!tpl) continue
          const name = nameOf(id)
          push({
            kind: 'meta',
            text: fill(tpl, { name, 名: name }),
            tone: actors.get(id)?.side === 'blue' ? 'blue' : 'blood',
          })
        }
        break

      case 'round-begin':
        push({ kind: 'meta', text: fill(L.round, { n: `${e.round}` }), tone: 'bronze' })
        break

      case 'turn-begin':
        push({
          kind: 'turn',
          text: `${nameOf(e.fighterId)}`,
          tone: e.side === 'blue' ? 'blue' : 'blood',
        })
        break

      case 'action-announce': {
        const who = nameOf(e.fighterId)
        const tag = L.actionTag[e.action.type]
        const detail =
          e.action.type === 'attack'
            ? fill(L.intentAttack, { who, target: nameOf(e.action.targetId) })
            : e.action.type === 'move'
              ? fill(L.intentMove, { who })
              : fill(L.intentOther, { who, tag })
        push({
          kind: 'intent',
          text: detail,
          reasoning: e.reasoning === undefined ? undefined : book.reasoning(e.reasoning),
        })
        break
      }

      case 'attack-attempt':
        weaponInHand.set(e.attackerId, e.weapon)
        break

      case 'attack-out-of-range': {
        const a = nameOf(e.attackerId)
        const d = nameOf(e.targetId)
        push({
          kind: 'prose',
          text: fill(pick(P.outOfRange, `oor${index}`), { 攻: a, 守: d, a, d }),
          tone: 'muted',
        })
        // 距离和射程要落到数值行上。
        //
        // 这条事件是**反击链**打不出来时才发的（灵活反击 / 连击那些），
        // 玩家看到的是「预期的反击没有发生」；只说一句「够不着」他会当成 bug。
        // 把射程区间和实际距离摆出来，才回答得了「为什么没触发」。
        push({
          kind: 'stat',
          text: fill(L.outOfRangeStat, {
            rear: `${e.weaponRear}`,
            far: `${e.weaponFar}`,
            dist: `${e.distance}`,
          }),
        })
        break
      }

      case 'attack-roll':
        push({
          kind: 'stat',
          text: fill(L.rollStat, {
            hit: `${e.hitProb}`,
            dodge: `${e.dodgeProb}`,
            result: e.hit ? L.rollHit : L.rollMiss,
          }),
        })
        break

      case 'damage-roll':
        push({
          kind: 'stat',
          text: fill(L.damageStat, {
            base: `${e.baseAttack}`,
            rand: `${e.randomPart}`,
            weapon: `${e.weaponPart}`,
            buff: e.buffMult !== 1 ? fill(L.damageBuff, { mult: `${e.buffMult}` }) : '',
            total: `${e.total}`,
          }),
        })
        break

      case 'attack-miss': {
        const a = nameOf(e.attackerId)
        const d = nameOf(e.targetId)
        push({
          kind: 'prose',
          text: fill(pick(P.miss, `miss${index}`), { 攻: a, 守: d, a, d }),
          tone: 'muted',
        })
        break
      }

      case 'attack-blocked-los':
        push({ kind: 'prose', text: pick(P.noLos, `los${index}`), tone: 'muted' })
        break

      case 'dodge': {
        const d = nameOf(e.targetId)
        push({
          kind: 'prose',
          text: fill(pick(P.dodge, `dodge${index}`), { 守: d, d, a: nameOf(e.attackerId) }),
          tone: 'dodge',
        })
        break
      }

      case 'parry': {
        const d = nameOf(e.targetId)
        const w = book.weapon(e.weapon)
        push({
          kind: 'prose',
          text: fill(pick(P.parry, `parry${index}`), {
            守: d,
            d,
            a: nameOf(e.attackerId),
            兵: w,
            w,
          }),
          tone: 'bronze',
        })
        break
      }

      case 'block': {
        const d = nameOf(e.targetId)
        push({
          kind: 'prose',
          text: fill(pick(P.block, `block${index}`), { 守: d, d, a: nameOf(e.attackerId) }),
          tone: 'bronze',
        })
        break
      }

      case 'damage': {
        const attacker = nameOf(e.attackerId)
        const target = nameOf(e.targetId)
        const maxHp = maxHpOf(e.targetId)
        const type = weaponTypeOf(weaponInHand.get(e.attackerId) ?? '徒手')
        const tier = woundTier(e.amount, maxHp)

        // 部位要按伤势挑 —— 否则会出现「斩在手腕，半边身子都染红了」这种句子
        const part = pick(P.bodyParts[tier], `part${index}`)
        const strike = fill(pick(P.strikes[type], `strike${index}`), {
          部位: part,
          part,
          d: target,
        })
        const wound = fill(pick(P.wounds[tier], `wound${index}`), { d: target })
        push({
          kind: 'prose',
          text: fill(L.hit, { a: attacker, d: target, strike, wound }),
          tone: tier === 'graze' ? 'muted' : 'blood',
        })

        // 濒死单独补一句，让「快不行了」这件事在日志里看得见
        const wasAbove =
          maxHp > 0 && e.remainingHp + e.amount > maxHp * GAME_CONSTANTS.NEAR_DEATH_HP_THRESHOLD
        const nowBelow =
          maxHp > 0 && e.remainingHp <= maxHp * GAME_CONSTANTS.NEAR_DEATH_HP_THRESHOLD
        if (wasAbove && nowBelow && e.remainingHp > 0) {
          push({
            kind: 'prose',
            text: fill(pick(P.nearDeath, `near${index}`), { 名: target, name: target }),
            tone: 'blood',
          })
        }

        push({
          kind: 'stat',
          text: fill(L.hpStat, {
            n: `${Math.round(e.amount)}`,
            name: target,
            hp: `${Math.max(0, Math.round(e.remainingHp))}`,
          }),
        })
        break
      }

      case 'skill-trigger':
        push({ kind: 'skill', text: book.skillLine(e, nameOf), tone: 'bronze' })
        break

      case 'state-change': {
        const name = nameOf(e.fighterId)
        push({
          kind: 'prose',
          text: fill(pick(P.state[e.change], `state${index}`), { 名: name, name }),
          tone: 'muted',
        })
        break
      }

      case 'rest': {
        const name = nameOf(e.fighterId)
        push({
          kind: 'prose',
          text: fill(pick(P.rest, `rest${index}`), { 名: name, name }),
          tone: 'muted',
        })
        break
      }

      case 'weapon-switch': {
        weaponInHand.set(e.fighterId, e.toWeapon)
        const name = nameOf(e.fighterId)
        const weapon = book.weapon(e.toWeapon)
        push({
          kind: 'prose',
          text: e.dropped
            ? fill(pick(P.drop, `drop${index}`), { 名: name, name })
            : fill(pick(P.switchWeapon, `sw${index}`), { 名: name, name, 兵: weapon, weapon }),
          tone: e.dropped ? 'muted' : undefined,
        })
        break
      }

      case 'stamina-update':
        push({
          kind: 'stat',
          text: fill(L.staminaStat, { cur: `${Math.round(e.current)}`, max: `${e.max}` }),
        })
        break

      case 'weapon-state':
        push({
          kind: 'stat',
          text: [
            e.ammo !== undefined ? fill(L.ammoStat, { n: `${e.ammo}` }) : null,
            e.shieldHp !== undefined
              ? fill(L.shieldStat, { n: `${Math.round(e.shieldHp)}` })
              : null,
          ]
            .filter(Boolean)
            .join(L.statSep),
        })
        if (e.shieldHp === 0)
          push({
            kind: 'prose',
            text: fill(L.shieldBroken, { name: nameOf(e.fighterId) }),
            tone: 'blood',
          })
        break

      case 'death': {
        const name = nameOf(e.fighterId)
        push({
          kind: 'grave',
          text: fill(pick(P.death, `death${index}`), { 名: name, name }),
          tone: 'blood',
        })
        break
      }

      case 'surrender': {
        const name = nameOf(e.fighterId)
        push({
          kind: 'grave',
          text: fill(pick(P.surrender, `surr${index}`), { 名: name, name }),
          tone: 'muted',
        })
        break
      }

      case 'battle-end': {
        const verdict = e.winner === 'draw' ? L.draw : e.winner === 'blue' ? L.blueWins : L.redWins
        push({
          kind: 'meta',
          text: e.mvpId ? fill(L.withMvp, { verdict, name: nameOf(e.mvpId) }) : verdict,
          tone: 'bronze',
        })
        break
      }
    }
  })

  return lines
}
