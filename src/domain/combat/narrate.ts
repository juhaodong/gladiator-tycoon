// 把结构化 BattleEvent 流翻译成可读的战斗纪事。
//
// 为什么在 domain 而不在组件里：这是纯函数、要单测、而且**必须确定性** ——
// 同一场战斗回放一百遍，读到的句子必须字字相同，否则「重看一遍」就成了另一场戏。
// 因此不用 RNG，模板由事件下标哈希选取。
//
// 文案模板在 data/combatNarration.ts；调子见 docs/00-overview.md §风格基调。

import {
  BLOCK_PHRASES,
  BODY_PARTS_BY_TIER,
  DEATH_PHRASES,
  DROP_PHRASES,
  DODGE_PHRASES,
  MISS_PHRASES,
  NEAR_DEATH_PHRASES,
  NO_LOS_PHRASES,
  OUT_OF_RANGE_PHRASES,
  REST_PHRASES,
  STATE_PHRASES,
  SURRENDER_PHRASES,
  SWITCH_PHRASES,
  WEAPON_STRIKES,
  WOUND_PHRASES,
  WOUND_TIER_CUTS,
  type WoundTier,
} from '../../data/combatNarration'
import { GAME_CONSTANTS } from '../../data/constants'
import { WEAPONS, type WeaponType } from '../../data/weapons'
import type { BattleEvent, GameAction, Side } from '../../models/Battle'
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

/** 按下标确定性地从模板表里挑一条。 */
function pick<T>(arr: readonly T[], salt: string): T {
  return arr[hashSeed(salt) % arr.length]
}

// 占位符是中文（{名} {攻} {守} {部位} {兵}），所以不能用 \w —— 它不匹配 CJK。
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

function actionTag(a: GameAction): string {
  switch (a.type) {
    case 'attack':
      return '攻击'
    case 'move':
      return '移动'
    case 'rest':
      return '休息'
    case 'surrender':
      return '投降'
    case 'switch_weapon':
      return '换武器'
    case 'getup':
      return '起身'
    case 'reblance':
      return '稳身'
  }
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
): NarratedLine[] {
  const lines: NarratedLine[] = []
  const weaponInHand = new Map<string, string>()

  const nameOf = (id: string) => actors.get(id)?.name ?? id.slice(0, 6)
  const maxHpOf = (id: string) => actors.get(id)?.maxHp ?? 0

  events.forEach((e, index) => {
    const push = (line: Omit<NarratedLine, 'index'>) => lines.push({ index, ...line })

    switch (e.type) {
      case 'battle-begin':
        push({ kind: 'meta', text: `沙场就位 · ${e.width}×${e.height}`, tone: 'bronze' })
        break

      case 'round-begin':
        push({ kind: 'meta', text: `第 ${e.round} 回合`, tone: 'bronze' })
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
        const tag = actionTag(e.action)
        const detail =
          e.action.type === 'attack'
            ? `${who} 盯上了 ${nameOf(e.action.targetId)}`
            : e.action.type === 'move'
              ? `${who} 挪了位置`
              : `${who} · ${tag}`
        push({ kind: 'intent', text: detail, reasoning: e.reasoning })
        break
      }

      case 'attack-attempt':
        weaponInHand.set(e.attackerId, e.weapon)
        break

      case 'attack-out-of-range':
        push({
          kind: 'prose',
          text: fill(pick(OUT_OF_RANGE_PHRASES, `oor${index}`), {
            攻: nameOf(e.attackerId),
            守: nameOf(e.targetId),
          }),
          tone: 'muted',
        })
        // 距离和射程要落到数值行上。
        //
        // 这条事件是**反击链**打不出来时才发的（灵活反击 / 连击那些），
        // 玩家看到的是「预期的反击没有发生」；只说一句「够不着」他会当成 bug。
        // 把射程区间和实际距离摆出来，才回答得了「为什么没触发」。
        push({
          kind: 'stat',
          text: `射程 [${e.weaponRear}, ${e.weaponFar}]，目标在 ${e.distance} 格外`,
        })
        break

      case 'attack-roll':
        push({
          kind: 'stat',
          text: `命中 ${e.hitProb} vs 闪避 ${e.dodgeProb} → ${e.hit ? '命中' : '失手'}`,
        })
        break

      case 'damage-roll':
        push({
          kind: 'stat',
          text:
            `伤害 = 基础 ${e.baseAttack} + 浮动 ${e.randomPart} + 武器 ${e.weaponPart}` +
            (e.buffMult !== 1 ? ` × buff ${e.buffMult}` : '') +
            ` = ${e.total}`,
        })
        break

      case 'attack-miss':
        push({
          kind: 'prose',
          text: fill(pick(MISS_PHRASES, `miss${index}`), {
            攻: nameOf(e.attackerId),
            守: nameOf(e.targetId),
          }),
          tone: 'muted',
        })
        break

      case 'attack-blocked-los':
        push({ kind: 'prose', text: pick(NO_LOS_PHRASES, `los${index}`), tone: 'muted' })
        break

      case 'dodge':
        push({
          kind: 'prose',
          text: fill(pick(DODGE_PHRASES, `dodge${index}`), { 守: nameOf(e.targetId) }),
          tone: 'dodge',
        })
        break

      case 'block':
        push({
          kind: 'prose',
          text: fill(pick(BLOCK_PHRASES, `block${index}`), { 守: nameOf(e.targetId) }),
          tone: 'bronze',
        })
        break

      case 'damage': {
        const attacker = nameOf(e.attackerId)
        const target = nameOf(e.targetId)
        const maxHp = maxHpOf(e.targetId)
        const type = weaponTypeOf(weaponInHand.get(e.attackerId) ?? '徒手')
        const tier = woundTier(e.amount, maxHp)

        // 部位要按伤势挑 —— 否则会出现「斩在手腕，半边身子都染红了」这种句子
        const strike = fill(pick(WEAPON_STRIKES[type], `strike${index}`), {
          部位: pick(BODY_PARTS_BY_TIER[tier], `part${index}`),
        })
        const wound = pick(WOUND_PHRASES[tier], `wound${index}`)
        push({
          kind: 'prose',
          text: `${attacker} ${strike}，${wound}`,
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
            text: fill(pick(NEAR_DEATH_PHRASES, `near${index}`), { 名: target }),
            tone: 'blood',
          })
        }

        push({
          kind: 'stat',
          text: `−${Math.round(e.amount)} HP → ${target} 剩 ${Math.max(0, Math.round(e.remainingHp))}`,
        })
        break
      }

      case 'skill-trigger':
        push({ kind: 'skill', text: `${e.skillName} —— ${e.text}`, tone: 'bronze' })
        break

      case 'state-change':
        push({
          kind: 'prose',
          text: fill(pick(STATE_PHRASES[e.change], `state${index}`), {
            名: nameOf(e.fighterId),
          }),
          tone: 'muted',
        })
        break

      case 'rest':
        push({
          kind: 'prose',
          text: fill(pick(REST_PHRASES, `rest${index}`), { 名: nameOf(e.fighterId) }),
          tone: 'muted',
        })
        break

      case 'weapon-switch':
        weaponInHand.set(e.fighterId, e.toWeapon)
        push({
          kind: 'prose',
          text: e.dropped
            ? fill(pick(DROP_PHRASES, `drop${index}`), { 名: nameOf(e.fighterId) })
            : fill(pick(SWITCH_PHRASES, `sw${index}`), {
                名: nameOf(e.fighterId),
                兵: e.toWeapon,
              }),
          tone: e.dropped ? 'muted' : undefined,
        })
        break

      case 'stamina-update':
        push({ kind: 'stat', text: `体力 ${Math.round(e.current)} / ${e.max}` })
        break

      case 'weapon-state':
        push({
          kind: 'stat',
          text: [
            e.ammo !== undefined ? `余矢 ${e.ammo}` : null,
            e.shieldHp !== undefined ? `盾余 ${Math.round(e.shieldHp)}` : null,
          ]
            .filter(Boolean)
            .join(' · '),
        })
        break

      case 'death':
        push({
          kind: 'grave',
          text: fill(pick(DEATH_PHRASES, `death${index}`), { 名: nameOf(e.fighterId) }),
          tone: 'blood',
        })
        break

      case 'surrender':
        push({
          kind: 'grave',
          text: fill(pick(SURRENDER_PHRASES, `surr${index}`), { 名: nameOf(e.fighterId) }),
          tone: 'muted',
        })
        break

      case 'battle-end': {
        const verdict =
          e.winner === 'draw' ? '鸣金，和局' : e.winner === 'blue' ? '蓝方得胜' : '红方得胜'
        push({
          kind: 'meta',
          text: e.mvpId ? `${verdict} —— 全场最勇：${nameOf(e.mvpId)}` : verdict,
          tone: 'bronze',
        })
        break
      }
    }
  })

  return lines
}
