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

import { SKILLS } from '../../data/skills'
import { WEAPONS } from '../../data/weapons'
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
  /** 中途换上的投枪 / 箭在空中飞的时间 */
  proxyFlight: 0.4,
  /** 弓手 / 投枪手自己的箭和投枪：离手后多飞这么久才到（看得见它飞） */
  rangedFlight: 0.3,
  /** 跳跃攻击：走位的最后这么久是腾空的 */
  leap: 0.55,
  /** 不在出招里的招式（震慑、绝境之虎…）：亮招式名时停这么久 */
  skill: 0.6,
  /** 被打翻的人爬起来 */
  getup: 0.5,
  /** 出招前镜头推近 */
  push: 0.35,
  /** 收招后停一下再轮到下一个 */
  recover: 0.35,
  /** 命中后多久开始倒 */
  deathDelay: 0.2,
  /** 倒地整套（屈膝、倒、弹一下） */
  fall: 1.15,
  /** 指示线在出手前多久出现 */
  aim: 0.3,
  /** 击杀慢动作：命中前 0.12 秒到命中后 0.6 秒，放慢到 0.3 倍 */
  slowFrom: 0.12,
  slowTo: 0.6,
  slowRate: 0.3,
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
  /** 跳跃攻击：从这一刻起腾空，t1 落地 */
  leap?: number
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
  /** 远程：箭 / 投枪离手的时刻 */
  release?: number
  ranged: boolean
  /** 结果：命中 / 被挡 / 落空（闪开或没打中） */
  result?: 'hit' | 'block' | 'miss'
  /** 这一下打死了人（整屏特写 + 慢动作） */
  kill?: boolean
  /**
   * 中途换了远程武器（投枪 / 弓箭），身上还是原流派的装备和动作：
   * 照原动作出手，另外飞一支投枪 / 箭过去（Battle3D 的 Projectile 画）
   */
  proxy?: 'javelin' | 'arrow'
  /** 重击：一下掉了目标 HEAVY_SHARE 以上的血（和击杀一起才给冲击帧） */
  heavy?: boolean
  /** 这一招带出的特殊招式（出手的人自己的技能）：换专属动作、亮招式名 */
  skill?: string
}

/** 一次亮出来的招式名 */
export interface TLSkill {
  t: number
  id: string
  name: string
}

/** 命中时带出的重招：换重击动作、给冲击帧 */
export const HEAVY_SKILLS = new Set([
  '沉重打击',
  '眩晕重击',
  '力大无穷',
  '致命攻击',
  '恩赐解脱',
  '致残攻击',
  '碎盾攻击',
  '缴械',
  '擒抱',
])
/** 触发后紧跟着再出一招的：招式名和专属动作给下一招 */
export const FOLLOW_SKILLS = new Set(['连击', '幽灵连击', '灵活反击', '格挡反击', '力竭一击'])
/** 走位时带出的腾跃：刚走的那一段，最后几格改成跃过去，落地扬一圈沙 */
export const LEAP_SKILLS = new Set(['跳跃攻击'])
/** 每次走位都会触发的小被动：不亮招式名，不然一场下来全是它 */
const QUIET_SKILLS = new Set(['灵活脚步'])
const SKILL_TIMING = new Map(SKILLS.map((k) => [k.name, k.timing]))
/** 招式名在画面上停多久 */
export const SKILL_SHOW = 1.1

/** 一下打掉目标满血的这么多算重击（战斗规则里没有暴击，按伤害占比认） */
export const HEAVY_SHARE = 0.25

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
  /** 慢动作段 [起, 止]：真实时间里放慢到 SLOW_RATE（击杀那一下） */
  slow: [number, number][]
  start: Map<string, Pos>
  moves: Map<string, TLMove[]>
  attacks: TLAttack[]
  hurts: Map<string, { t: number; by: string; block: boolean }[]>
  /** 闪开 / 对方打空：目标在这一刻（本该命中的时刻）侧身让开 */
  dodges: Map<string, { t: number; by: string }[]>
  /** 挡下：举盾（shield）或拿兵器架开（parry）。目标在命中时刻摆出格挡架势，刃口 / 盾面迸火花 */
  guards: Map<string, { t: number; by: string; kind: 'parry' | 'shield' }[]>
  /** 被打翻在地的时段（引擎的 stun）：从挨打那一下到下一回合爬起来 */
  downs: Map<string, { from: number; to: number }[]>
  /** 体力：每次变化后的值 */
  st: Map<string, { t: number; st: number; max: number }[]>
  /** 亮过的招式名（按时间排） */
  skills: TLSkill[]
  /** 谁的下一招是哪个招式带出来的（连击、反击） */
  nextSkill: Map<string, string>
  deaths: Map<string, number>
  hp: Map<string, { t: number; hp: number }[]>
  turns: TLTurn[]
  /** 排到这里为止，画面最晚演到哪 */
  end: number
  /** 下一件事能开始的时刻 */
  cursor: number
  /** 正在结算的这一招（之后的结果类事件都在命中时揭晓） */
  pending?: TLAttack
  /** 按事件推到现在：每人站在哪个格子、谁已经倒了（排路径时绕开） */
  at: Map<string, Pos>
  gone: Set<string>
}

export function emptyTimeline(): Timeline {
  return {
    count: 0,
    reveal: [],
    gaps: [],
    slow: [],
    start: new Map(),
    moves: new Map(),
    attacks: [],
    hurts: new Map(),
    dodges: new Map(),
    guards: new Map(),
    st: new Map(),
    downs: new Map(),
    skills: [],
    nextSkill: new Map(),
    deaths: new Map(),
    hp: new Map(),
    turns: [],
    end: 0,
    cursor: 0,
    at: new Map(),
    gone: new Set(),
  }
}

/**
 * 绕开别人的格子路径（8 邻接，广度优先，斜走不切墙角）。找不到就退回直走。
 * 别人站着的格子不能穿过；倒下的人尽量绕开（实在没路才踩过去）。
 */
export function routePath(
  from: Pos,
  to: Pos,
  blocked: (x: number, y: number) => boolean,
  soft: (x: number, y: number) => boolean,
): Pos[] {
  const key = (x: number, y: number) => x * 1000 + y
  const tryWith = (avoidSoft: boolean) => {
    const prev = new Map<number, number>()
    const start = key(from[0], from[1])
    const goal = key(to[0], to[1])
    prev.set(start, -1)
    let frontier: Pos[] = [from]
    const bad = (x: number, y: number) =>
      key(x, y) !== goal && (blocked(x, y) || (avoidSoft && soft(x, y)))
    for (let step = 0; step < 40 && frontier.length && !prev.has(goal); step++) {
      const next: Pos[] = []
      for (const [x, y] of frontier)
        for (let dx = -1; dx <= 1; dx++)
          for (let dy = -1; dy <= 1; dy++) {
            if (!dx && !dy) continue
            const nx = x + dx
            const ny = y + dy
            const k = key(nx, ny)
            if (prev.has(k) || bad(nx, ny)) continue
            // 斜走：两边都被挡就不能挤过去
            if (dx && dy && bad(x + dx, y) && bad(x, y + dy)) continue
            prev.set(k, key(x, y))
            next.push([nx, ny])
          }
      // 同一层里先走直的再走斜的，路线更像人走的
      frontier = next
    }
    if (!prev.has(goal)) return null
    const out: Pos[] = []
    for (let k = goal; k !== -1; k = prev.get(k)!) out.push([Math.floor(k / 1000), k % 1000])
    return out.reverse()
  }
  return tryWith(true) ?? tryWith(false) ?? cellPath(from, to)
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
  'parry',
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
  inside: (x: number, y: number) => boolean = () => true,
  maxHpOf: (id: string) => number | undefined = () => undefined,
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
        const max = maxHpOf(e.targetId)
        if (max && e.amount >= max * HEAVY_SHARE) p.heavy = true
        push(tl.hurts, e.targetId, { t: p.hit, by: e.attackerId, block: false })
        push(tl.hp, e.targetId, { t: p.hit, hp: Math.max(0, e.remainingHp) })
      } else if (e.type === 'block' || e.type === 'parry') {
        p.result ??= 'block'
        push(tl.guards, e.targetId, {
          t: p.hit,
          by: e.attackerId,
          kind: e.type === 'parry' ? 'parry' : 'shield',
        })
      } else if (e.type === 'attack-miss' || e.type === 'dodge') {
        if (!p.result) push(tl.dodges, p.target, { t: p.hit, by: p.id })
        p.result ??= 'miss'
      } else if (e.type === 'state-change') {
        // 被打翻：从命中那一下起躺着，直到他下一回合挣扎起身
        if (e.change === 'stun') push(tl.downs, e.fighterId, { from: p.hit, to: Infinity })
      } else if (e.type === 'stamina-update') {
        push(tl.st, e.fighterId, { t: at, st: e.current, max: e.max })
      } else if (e.type === 'skill-trigger') {
        if (FOLLOW_SKILLS.has(e.skillName)) tl.nextSkill.set(e.fighterId, e.skillName)
        else if (e.fighterId === p.id && !p.skill && SKILL_TIMING.get(e.skillName) === 'Hitted') {
          // 出手的人自己的招式：这一招整个换成专属演出，招式名在起手时就亮
          p.skill = e.skillName
          tl.skills.push({ t: p.t0, id: p.id, name: e.skillName })
          if (HEAVY_SKILLS.has(e.skillName)) p.heavy = true
        } else tl.skills.push({ t: at, id: e.fighterId, name: e.skillName })
        tl.skills.sort((x, y) => x.t - y.t)
      } else if (e.type === 'death') {
        tl.gone.add(e.fighterId)
        const t = p.hit + PACE.deathDelay
        tl.deaths.set(e.fighterId, t)
        if (!p.kill) {
          p.kill = true
          tl.slow.push([p.hit - PACE.slowFrom, p.hit + PACE.slowTo])
        }
        p.end = Math.max(p.end, t + PACE.fall)
      }
      tl.end = Math.max(tl.end, p.end)
      continue
    }
    if (tl.pending) settle(tl)
    switch (e.type) {
      case 'battle-begin': {
        for (const p of [...e.bluePositions, ...e.redPositions]) {
          tl.start.set(p.id, p.pos)
          tl.at.set(p.id, p.pos)
        }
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
        const occupied = (gone: boolean) => (x: number, y: number) => {
          for (const [id, q] of tl.at)
            if (id !== e.fighterId && tl.gone.has(id) === gone && q[0] === x && q[1] === y)
              return true
          return false
        }
        const alive = occupied(false)
        // 引擎给了实际路线（有地形的场地）就照着走；没有就自己找一条
        const path = e.path?.length
          ? [e.from, ...e.path]
          : routePath(e.from, e.to, (x, y) => !inside(x, y) || alive(x, y), occupied(true))
        tl.at.set(e.fighterId, e.to)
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
        const specRanged = spec.kind === 'shoot' || spec.kind === 'throw'
        // 这一下实际用的武器（可能是中途换上的）
        const wt = WEAPONS.find((w) => w.name === e.weapon)?.type
        const proxy =
          !specRanged && (wt === 'Spire' || wt === 'Arrow')
            ? wt === 'Spire'
              ? ('javelin' as const)
              : ('arrow' as const)
            : undefined
        const flight = proxy ? PACE.proxyFlight : specRanged ? PACE.rangedFlight : 0
        const pushAt = tl.cursor
        const t0 = pushAt + PACE.push
        const a: TLAttack = {
          id: e.attackerId,
          target: e.targetId,
          gear,
          push: pushAt,
          t0,
          strike: t0 + spec.strikeFrom * spec.dur,
          // 换上的投枪 / 箭要飞一会儿：命中往后挪 PACE.proxyFlight
          hit: t0 + spec.hit * spec.dur + flight,
          end: t0 + spec.dur + flight,
          ranged: specRanged || !!proxy,
          release: proxy
            ? t0 + spec.strikeFrom * spec.dur
            : specRanged
              ? t0 + (spec.release ?? spec.strikeFrom) * spec.dur
              : undefined,
          proxy,
        }
        const led = tl.nextSkill.get(e.attackerId)
        if (led) {
          tl.nextSkill.delete(e.attackerId)
          a.skill = led
          tl.skills.push({ t: pushAt, id: a.id, name: led })
        }
        tl.attacks.push(a)
        tl.pending = a
        tl.reveal.push(pushAt)
        tl.end = Math.max(tl.end, a.end)
        break
      }
      case 'death': {
        // 不在出招里的死亡（流血之类）：原地倒下
        tl.gone.add(e.fighterId)
        tl.deaths.set(e.fighterId, tl.cursor)
        tl.reveal.push(tl.cursor)
        tl.cursor += PACE.fall
        tl.end = Math.max(tl.end, tl.cursor)
        break
      }
      case 'state-change': {
        tl.reveal.push(tl.cursor)
        if (e.change === 'unstun') {
          const d = tl.downs.get(e.fighterId)
          const last = d?.[d.length - 1]
          if (last && last.to === Infinity) {
            last.to = tl.cursor
            // 爬起来要一点时间
            gap(tl, PACE.getup)
          }
        }
        break
      }
      case 'stamina-update':
        push(tl.st, e.fighterId, { t: tl.cursor, st: e.current, max: e.max })
        tl.reveal.push(tl.cursor)
        break
      case 'skill-trigger': {
        tl.reveal.push(tl.cursor)
        if (FOLLOW_SKILLS.has(e.skillName)) {
          tl.nextSkill.set(e.fighterId, e.skillName)
          break
        }
        if (LEAP_SKILLS.has(e.skillName)) {
          // 事件紧跟在 move 后面：把刚排好的那一段走位改成跃进，招式名在起步时就亮
          const mv = tl.moves.get(e.fighterId)?.at(-1)
          if (mv && mv.t1 === tl.cursor) {
            mv.leap = Math.max(mv.walk, mv.t1 - PACE.leap)
            tl.skills.push({ t: mv.t0, id: e.fighterId, name: e.skillName })
            tl.skills.sort((x, y) => x.t - y.t)
            break
          }
        }
        // 开场就挂上的被动（迅捷之类）不停下来演；其余的亮一下招式名，停半拍
        if (SKILL_TIMING.get(e.skillName) === 'Initial' || QUIET_SKILLS.has(e.skillName)) break
        // 震慑这类一次压全场的，每个被压的人各有一条事件：只亮一次
        const prev = events[i - 1]
        if (prev?.type === 'skill-trigger' && prev.skillName === e.skillName) break
        tl.skills.push({ t: tl.cursor, id: e.fighterId, name: e.skillName })
        gap(tl, PACE.skill)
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
      const sl = tl.slow.find(([a, b]) => now >= a && now < b)
      if (sl) {
        // 慢动作：真实时间 left 只推进 left × slowRate
        const need = (sl[1] - now) / PACE.slowRate
        if (need >= left) return Math.min(limit, now + left * PACE.slowRate)
        now = sl[1]
        left -= need
        continue
      }
      const next = Math.min(
        tl.gaps.find(([a]) => a > now)?.[0] ?? Infinity,
        tl.slow.find(([a]) => a > now)?.[0] ?? Infinity,
      )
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

/** 在时刻 t 这个人是不是被打翻在地：是的话返回倒下的时刻 */
export function downAt(tl: Timeline, id: string, t: number) {
  for (const d of tl.downs.get(id) ?? []) if (t >= d.from && t < d.to) return d.from
  return undefined
}

/** 在时刻 t 的体力占比 0..1（还没变过 = 满） */
export function staminaAt(tl: Timeline, id: string, t: number) {
  let v = 1
  for (const h of tl.st.get(id) ?? []) {
    if (h.t > t) break
    v = h.max > 0 ? Math.max(0, Math.min(1, h.st / h.max)) : 0
  }
  return v
}

/** 在时刻 t 正亮着的招式名（最近的一个） */
export function skillAt(tl: Timeline, t: number) {
  for (let i = tl.skills.length - 1; i >= 0; i--) {
    const k = tl.skills[i]
    if (k.t <= t) return t - k.t < SKILL_SHOW ? k : undefined
  }
  return undefined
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
