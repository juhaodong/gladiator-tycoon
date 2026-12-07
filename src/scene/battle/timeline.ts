// 战斗演出的时间表（K0）：把事件流排成「一次只演一件事」的节目单。
//
//   高亮行动者 → 走过去（先转身 0.15 秒，再沿路径一格一格走，约每秒 3 格）
//   → 镜头推近 → 蓄力 / 出手 / 命中（受击、倒下）→ 收招 → 下一个人
//
// 每条事件都有一个「揭晓时刻」：战报、血条、看台跟着它走，所以文字和画面对得上。
// 时间分两种：动作（走路、出招、倒下）按真实时长播，倍速不压缩；
// 间隔（高亮停顿、收招后的停顿、回合切换）才按倍速压缩。
//
// 纯函数、只往后追加：同一串事件前缀排出来的时间表前缀不变——直播（事件还在流进来）
// 和重看完全一样，逐帧截图也稳定。只读事件和招式时长，不碰 three。

import type { BattleEvent, Pos } from '../../models/Battle'
import { VRM_ATTACK, type VrmGear } from '../vrm/pose'

/** 节奏（秒） */
export const PACE = {
  /** 开场全景 */
  opening: 1.4,
  /** 回合切换 */
  round: 0.25,
  /** 轮到谁：光圈亮起、镜头转过去 */
  highlight: 0.45,
  /** 起步前转身 */
  turn: 0.15,
  /** 每秒走几格 */
  cellsPerSec: 3,
  /** 出招前镜头推近 */
  push: 0.35,
  /** 收招后停一下再轮到下一个 */
  recover: 0.35,
  /** 命中后多久开始倒 */
  deathDelay: 0.2,
  /** 倒地整套（屈膝、倒、弹一下） */
  fall: 1.0,
  /** 指示线在出手前多久出现 */
  aim: 0.3,
} as const

export interface TLMove {
  id: string
  /** 开始转身 / 开始走 / 到达 */
  t0: number
  walk: number
  t1: number
  /** 途经的格子（含起点、终点） */
  path: Pos[]
  /** 到每一格累计走过的距离（米） */
  dist: number[]
}

export interface TLAttack {
  id: string
  target: string
  gear: VrmGear
  /** 镜头开始推 */
  push: number
  /** 动作开始 / 出手 / 命中 / 结束 */
  t0: number
  strike: number
  hit: number
  end: number
  ranged: boolean
  /** 结果：命中 / 被挡 / 落空（闪开或没打中） */
  result?: 'hit' | 'block' | 'miss'
}

export interface TLTurn {
  actor: string
  t0: number
  t1: number
}

export interface Timeline {
  /** 已排到第几条事件 */
  count: number
  /** 每条事件的揭晓时刻 */
  reveal: number[]
  /** 可以按倍速压缩的时间段 [起, 止] */
  gaps: [number, number][]
  start: Map<string, Pos>
  moves: Map<string, TLMove[]>
  attacks: TLAttack[]
  hurts: Map<string, { t: number; by: string; block: boolean }[]>
  deaths: Map<string, number>
  hp: Map<string, { t: number; hp: number }[]>
  turns: TLTurn[]
  /** 排到这里为止，画面最晚演到哪 */
  end: number
  /** 下一件事能开始的时刻 */
  cursor: number
  /** 正在结算的这一招（之后的结果类事件都在命中时揭晓） */
  pending?: TLAttack
}

export function emptyTimeline(): Timeline {
  return {
    count: 0,
    reveal: [],
    gaps: [],
    start: new Map(),
    moves: new Map(),
    attacks: [],
    hurts: new Map(),
    deaths: new Map(),
    hp: new Map(),
    turns: [],
    end: 0,
    cursor: 0,
  }
}

/** 从 from 到 to 的格子路径：先斜走、再直走（和引擎算移动消耗的拆法一致） */
export function cellPath(from: Pos, to: Pos): Pos[] {
  const out: Pos[] = [from]
  let [x, y] = from
  while (x !== to[0] || y !== to[1]) {
    x += Math.sign(to[0] - x)
    y += Math.sign(to[1] - y)
    out.push([x, y])
  }
  // 上面同时逼近两个轴 = 先斜后直
  return out
}

function push<K, V>(m: Map<K, V[]>, k: K, v: V) {
  const l = m.get(k)
  if (l) l.push(v)
  else m.set(k, [v])
}

/** 结果类事件：跟着「这一招」在命中时揭晓 */
const RESOLVE = new Set<BattleEvent['type']>([
  'attack-roll',
  'attack-miss',
  'attack-out-of-range',
  'attack-blocked-los',
  'block',
  'dodge',
  'damage-roll',
  'damage',
  'skill-trigger',
  'state-change',
  'stamina-update',
  'weapon-state',
  'weapon-switch',
  'death',
  'surrender',
])

function gap(tl: Timeline, len: number) {
  if (len <= 0) return
  tl.gaps.push([tl.cursor, tl.cursor + len])
  tl.cursor += len
}

/** 上一招收尾：等动作做完，再停一下 */
function settle(tl: Timeline) {
  const p = tl.pending
  if (!p) return
  tl.cursor = Math.max(tl.cursor, p.end)
  tl.pending = undefined
  gap(tl, PACE.recover)
}

/**
 * 把新到的事件排进时间表（就地追加；事件少于已排的数目说明回放被重置，调用方应换一张新表）。
 * gearOf：这个人的流派（决定出招时长）。
 */
export function extendTimeline(
  tl: Timeline,
  events: readonly BattleEvent[],
  gearOf: (id: string) => VrmGear,
) {
  for (let i = tl.count; i < events.length; i++) {
    const e = events[i]
    // 结果类事件挂在当前这一招上
    if (tl.pending && RESOLVE.has(e.type)) {
      const p = tl.pending
      const at = Math.max(tl.reveal[tl.reveal.length - 1] ?? 0, p.hit)
      tl.reveal.push(at)
      if (e.type === 'damage') {
        p.result = 'hit'
        push(tl.hurts, e.targetId, { t: p.hit, by: e.attackerId, block: false })
        push(tl.hp, e.targetId, { t: p.hit, hp: Math.max(0, e.remainingHp) })
      } else if (e.type === 'block') {
        p.result ??= 'block'
        push(tl.hurts, e.targetId, { t: p.hit, by: e.attackerId, block: true })
      } else if (e.type === 'attack-miss' || e.type === 'dodge') {
        p.result ??= 'miss'
      } else if (e.type === 'death') {
        const t = p.hit + PACE.deathDelay
        tl.deaths.set(e.fighterId, t)
        p.end = Math.max(p.end, t + PACE.fall)
      }
      tl.end = Math.max(tl.end, p.end)
      continue
    }
    if (tl.pending) settle(tl)
    switch (e.type) {
      case 'battle-begin': {
        for (const p of [...e.bluePositions, ...e.redPositions]) tl.start.set(p.id, p.pos)
        tl.reveal.push(tl.cursor)
        gap(tl, PACE.opening)
        break
      }
      case 'round-begin':
        tl.reveal.push(tl.cursor)
        gap(tl, PACE.round)
        break
      case 'turn-begin': {
        const last = tl.turns[tl.turns.length - 1]
        if (last && last.t1 > tl.cursor) last.t1 = tl.cursor
        tl.reveal.push(tl.cursor)
        tl.turns.push({ actor: e.fighterId, t0: tl.cursor, t1: Infinity })
        gap(tl, PACE.highlight)
        break
      }
      case 'move': {
        const path = cellPath(e.from, e.to)
        const dist = [0]
        for (let k = 1; k < path.length; k++)
          dist.push(
            dist[k - 1] + Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]),
          )
        const t0 = tl.cursor
        const walk = t0 + PACE.turn
        // 「每秒 3 格」按格数算：斜一格也算一格（路径上看起来匀速稍快一点，节奏统一）
        const t1 = walk + (path.length - 1) / PACE.cellsPerSec
        push(tl.moves, e.fighterId, { id: e.fighterId, t0, walk, t1, path, dist })
        tl.reveal.push(t0)
        tl.cursor = t1
        tl.end = Math.max(tl.end, t1)
        break
      }
      case 'attack-attempt': {
        const gear = gearOf(e.attackerId)
        const spec = VRM_ATTACK[gear]
        const pushAt = tl.cursor
        const t0 = pushAt + PACE.push
        const a: TLAttack = {
          id: e.attackerId,
          target: e.targetId,
          gear,
          push: pushAt,
          t0,
          strike: t0 + spec.strikeFrom * spec.dur,
          hit: t0 + spec.hit * spec.dur,
          end: t0 + spec.dur,
          ranged: spec.kind === 'shoot' || spec.kind === 'throw',
        }
        tl.attacks.push(a)
        tl.pending = a
        tl.reveal.push(pushAt)
        tl.end = Math.max(tl.end, a.end)
        break
      }
      case 'death': {
        // 不在出招里的死亡（流血之类）：原地倒下
        tl.deaths.set(e.fighterId, tl.cursor)
        tl.reveal.push(tl.cursor)
        tl.cursor += PACE.fall
        tl.end = Math.max(tl.end, tl.cursor)
        break
      }
      case 'battle-end': {
        const last = tl.turns[tl.turns.length - 1]
        if (last && last.t1 > tl.cursor) last.t1 = tl.cursor
        tl.reveal.push(tl.cursor)
        break
      }
      default:
        tl.reveal.push(tl.cursor)
    }
    tl.end = Math.max(tl.end, tl.cursor)
  }
  tl.count = events.length
  // 最后一招还没收尾（后面的事件还没流进来）：画面至少演到它做完
  if (tl.pending) tl.end = Math.max(tl.end, tl.pending.end)
  return tl
}

/**
 * 播放时钟：真实时间 dt 推进节目时间。落在间隔里的部分按倍速走，动作按 1 倍走。
 * 不超过 limit（还没排到的事件不演）。
 */
export function advance(tl: Timeline, t: number, dt: number, speed: number, limit: number) {
  let left = dt
  let now = t
  // 一帧里可能跨过几段，逐段走
  for (let guard = 0; left > 1e-6 && now < limit && guard < 64; guard++) {
    const g = tl.gaps.find(([a, b]) => now >= a && now < b)
    if (g) {
      const need = (g[1] - now) / speed
      if (need >= left) return Math.min(limit, now + left * speed)
      now = g[1]
      left -= need
    } else {
      const next = tl.gaps.find(([a]) => a > now)?.[0] ?? Infinity
      const need = next - now
      if (need >= left) return Math.min(limit, now + left)
      now = next
      left -= need
    }
  }
  return Math.min(limit, now)
}

/** 揭晓到第几条（reveal ≤ t 的条数） */
export function revealedAt(tl: Timeline, t: number) {
  let n = 0
  while (n < tl.reveal.length && tl.reveal[n] <= t + 1e-9) n++
  return n
}

/** 第 n 条事件揭晓的时刻（n = 0 是开头；n 超过已排的 = 最后能演到的地方） */
export function timeOfIndex(tl: Timeline, n: number) {
  if (n <= 0) return 0
  if (n >= tl.count) return tl.end
  return tl.reveal[n - 1]
}

/** 在时刻 t，这个人站在哪（格子坐标，可以是小数）、往哪走（走路时） */
export function placeAt(
  tl: Timeline,
  id: string,
  t: number,
): { x: number; y: number; walking: boolean; dir?: [number, number]; walked: number } {
  const s = tl.start.get(id) ?? [0, 0]
  let x = s[0]
  let y = s[1]
  let walked = 0
  const list = tl.moves.get(id) ?? []
  for (const m of list) {
    const total = m.dist[m.dist.length - 1]
    if (t >= m.t1) {
      ;[x, y] = m.path[m.path.length - 1]
      walked += total
      continue
    }
    if (t < m.t0) break
    const first = m.path[1] ?? m.path[0]
    if (t < m.walk) {
      ;[x, y] = m.path[0]
      return { x, y, walking: false, dir: [first[0] - x, first[1] - y], walked }
    }
    // 沿路径一格一格：每格用时相同，格内匀速（起步、落脚的缓动交给步伐动作）
    const cells = m.path.length - 1
    const u = ((t - m.walk) / (m.t1 - m.walk)) * cells
    const k = Math.min(cells - 1, Math.floor(u))
    const f = u - k
    const a = m.path[k]
    const b = m.path[k + 1]
    return {
      x: a[0] + (b[0] - a[0]) * f,
      y: a[1] + (b[1] - a[1]) * f,
      walking: true,
      dir: [b[0] - a[0], b[1] - a[1]],
      walked: walked + m.dist[k] + (m.dist[k + 1] - m.dist[k]) * f,
    }
  }
  return { x, y, walking: false, walked }
}

/** 在时刻 t 的血量（没挨过打 = undefined，用满血） */
export function hpAt(tl: Timeline, id: string, t: number) {
  let hp: number | undefined
  for (const h of tl.hp.get(id) ?? []) if (h.t <= t) hp = h.hp
  return hp
}

/** 在时刻 t 正在演的那一招（含推镜和收招） */
export function attackAt(tl: Timeline, t: number) {
  for (let i = tl.attacks.length - 1; i >= 0; i--) {
    const a = tl.attacks[i]
    if (t >= a.push && t <= a.end + PACE.recover) return a
    if (a.end + PACE.recover < t) break
  }
  return undefined
}

export function turnAt(tl: Timeline, t: number) {
  for (let i = tl.turns.length - 1; i >= 0; i--) {
    const u = tl.turns[i]
    if (t >= u.t0) return t < u.t1 ? u : undefined
  }
  return undefined
}

export function moveAt(tl: Timeline, id: string, t: number) {
  return (tl.moves.get(id) ?? []).find((m) => t >= m.t0 && t < m.t1)
}
