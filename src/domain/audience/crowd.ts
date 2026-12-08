// 看台情绪引擎：把一串 BattleEvent 变成"观众怎么反应"。
// 纯函数 + seed 决定随机台词 —— 直播时算一遍、回放时再算一遍，结果完全一致。
// 详见 docs/05-arena-management.md §2.4 / docs/07-data-tables.md §14。

import { CROWD_MOOD, MOOD_DELTA, REACTION_LINES, type ReactionKind } from '../../data/audience'
import type { BattleEvent } from '../../models/Battle'
import type { Fighter } from '../../models/Fighter'
import { deriveVitals } from '../combat'
import { Rng } from '../rng'

export interface CrowdReaction {
  /** 触发它的事件在 events[] 中的下标 */
  index: number
  kind: ReactionKind
  text: string
  /** 台词在 REACTION_LINES[kind] 里的下标（多语言显示用） */
  line: number
  /** 台词里 {name} 指的那个斗士；没有则用代词 */
  fighterId?: string
  /** 反应发生后的看台情绪 0-100 */
  mood: number
  delta: number
}

export interface CrowdSummary {
  reactions: readonly CrowdReaction[]
  /** moodAt[i] = 处理完 events[i] 之后的情绪；moodAt.length === events.length */
  moodAt: readonly number[]
  mood: number
  peakMood: number
  /** 本场演出精彩度 0-100 */
  excitement: number
}

export interface RunCrowdInput {
  events: readonly BattleEvent[]
  /** 双方全部出场斗士 —— 取名字和 maxHp */
  roster: readonly Fighter[]
  seed: number
  /** 入场情绪（票价、口碑会给偏置） */
  startMood?: number
}

interface Trigger {
  delta: number
  kind?: ReactionKind
  /** 一定要出台词（死亡、投降这类大事件） */
  force?: boolean
  fighterId?: string
}

const clamp = (v: number) => Math.max(CROWD_MOOD.MIN, Math.min(CROWD_MOOD.MAX, v))

export function runCrowd(input: RunCrowdInput): CrowdSummary {
  const rng = new Rng((input.seed ^ 0x2545f491) >>> 0)
  const maxHpById = new Map<string, number>()
  const nameById = new Map<string, string>()
  for (const f of input.roster) {
    maxHpById.set(f.id, deriveVitals(f).maxHp)
    nameById.set(f.id, f.name)
  }

  let mood = clamp(input.startMood ?? CROWD_MOOD.START)
  let peak = mood
  let moveStreak = 0
  let sinceLastLine = 99

  const moodAt: number[] = []
  const reactions: CrowdReaction[] = []
  let moodSum = 0

  for (let i = 0; i < input.events.length; i++) {
    const e = input.events[i]
    const t = triggerOf(e, maxHpById)

    if (e.type === 'move') moveStreak += 1
    else if (e.type !== 'turn-begin' && e.type !== 'round-begin') moveStreak = 0

    let delta = t?.delta ?? 0
    // 连着挪步不接战 —— 观众开始不耐烦
    if (e.type === 'move' && moveStreak >= CROWD_MOOD.BORING_MOVE_STREAK) {
      delta += MOOD_DELTA.BORING_MOVE
    }

    mood = clamp(mood + delta)
    peak = Math.max(peak, mood)
    moodAt.push(mood)
    moodSum += mood
    sinceLastLine += 1

    if (t) {
      const kind = t.kind ?? kindFor(delta, mood)
      if (shouldSpeak(t, delta, mood, sinceLastLine, rng)) {
        const said = lineFor(kind, t.fighterId, nameById, rng)
        reactions.push({
          index: i,
          kind,
          text: said.text,
          line: said.line,
          fighterId: said.fighterId,
          mood,
          delta,
        })
        sinceLastLine = 0
      }
    }
  }

  const avg = input.events.length > 0 ? moodSum / input.events.length : mood
  // 精彩度 = 平均气氛 6 : 峰值 4 —— 一场"全程温吞但有个高光"的比赛也算好看
  const excitement = Math.round(Math.max(0, Math.min(100, avg * 0.6 + peak * 0.4)))

  return { reactions, moodAt, mood, peakMood: Math.round(peak), excitement }
}

function triggerOf(e: BattleEvent, maxHpById: Map<string, number>): Trigger | null {
  switch (e.type) {
    case 'damage': {
      const maxHp = maxHpById.get(e.targetId) ?? 250
      const ratio = maxHp > 0 ? e.amount / maxHp : 0
      let delta = MOOD_DELTA.DAMAGE_BASE + ratio * MOOD_DELTA.DAMAGE_PER_HP_RATIO
      const heavy = ratio >= 0.25
      if (heavy) delta += MOOD_DELTA.HEAVY_HIT_BONUS
      const nearDeath = e.remainingHp > 0 && e.remainingHp < maxHp * 0.1
      if (nearDeath) delta += MOOD_DELTA.NEAR_DEATH
      return {
        delta,
        fighterId: heavy || nearDeath ? e.attackerId : undefined,
        kind: nearDeath ? 'mercy' : undefined,
        force: heavy || nearDeath,
      }
    }
    case 'death':
      return { delta: MOOD_DELTA.DEATH, kind: 'roar', force: true, fighterId: e.fighterId }
    case 'surrender':
      return { delta: MOOD_DELTA.SURRENDER, kind: 'boo', force: true, fighterId: e.fighterId }
    case 'skill-trigger':
      return { delta: MOOD_DELTA.SKILL, kind: 'cheer', fighterId: e.fighterId }
    case 'dodge':
      return { delta: MOOD_DELTA.DODGE, fighterId: e.targetId }
    case 'block':
      return { delta: MOOD_DELTA.BLOCK, fighterId: e.targetId }
    case 'parry':
      return { delta: MOOD_DELTA.PARRY, fighterId: e.targetId }
    case 'attack-miss':
      return { delta: MOOD_DELTA.MISS, fighterId: e.attackerId }
    case 'attack-blocked-los':
      return { delta: MOOD_DELTA.BLOCKED_LOS }
    case 'attack-out-of-range':
      return { delta: MOOD_DELTA.OUT_OF_RANGE, fighterId: e.attackerId }
    case 'rest':
      return { delta: MOOD_DELTA.REST, fighterId: e.fighterId }
    case 'state-change':
      return e.change === 'stun'
        ? { delta: MOOD_DELTA.STUN, kind: 'gasp', fighterId: e.fighterId }
        : null
    case 'move':
      return { delta: 0 }
    case 'turn-begin':
      return { delta: CROWD_MOOD.DRIFT_PER_TURN }
    case 'battle-end':
      return e.winner === 'draw'
        ? { delta: MOOD_DELTA.DRAW_END, kind: 'boo', force: true }
        : { delta: MOOD_DELTA.DECISIVE_END, kind: 'chant', force: true }
    default:
      return null
  }
}

function kindFor(delta: number, mood: number): ReactionKind {
  if (delta <= -2) return mood < 35 ? 'hush' : 'boo'
  if (delta >= 8) return mood >= 75 ? 'roar' : 'gasp'
  if (delta >= 3) return mood >= 85 ? 'chant' : 'cheer'
  return mood < 25 ? 'hush' : 'cheer'
}

/** 不是每个事件都要有人喊 —— 大事件必喊，小事件按情绪概率喊，且有冷却。 */
function shouldSpeak(
  t: Trigger,
  delta: number,
  mood: number,
  sinceLastLine: number,
  rng: Rng,
): boolean {
  if (t.force) return true
  if (sinceLastLine < 3) return false
  const magnitude = Math.min(1, Math.abs(delta) / 8)
  // 越热的看台越吵；冷场时只有零星抱怨
  const heat = 0.25 + (mood / 100) * 0.45
  return rng.next() < magnitude * heat
}

function lineFor(
  kind: ReactionKind,
  fighterId: string | undefined,
  nameById: Map<string, string>,
  rng: Rng,
): { text: string; line: number; fighterId?: string } {
  const pool = REACTION_LINES[kind]
  const line = rng.int(0, pool.length - 1)
  const raw = pool[line]
  const known = fighterId && nameById.has(fighterId) ? fighterId : undefined
  const name = (fighterId && nameById.get(fighterId)) || '他'
  return { text: raw.replace(/\{name\}/g, name), line, fighterId: known }
}
