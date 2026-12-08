// 沙场。战斗页的主体 —— 地面、网格、小人，全画在一张 canvas 上。
//
// 动画**不需要任何动画帧**：一张站姿图 + canvas 变换就够了。
//   移动   位置补间（ease-out）。瞬移的话你根本看不清是谁动了
//   朝向   水平翻转。素材都是面朝右画的，往左走就镜像
//   呼吸   原地极轻微起伏，让站着不动的人看起来还活着
//   突刺   出手时朝目标推出去再弹回来
//   受击   被打时向后一顿 + 一下泛红
//   倒下   侧倒 + 淡出，留在沙上
//
// 为什么是翻转不是旋转：生成出来的小人是**高视角 3/4**，不是正俯视。
// 正俯视的人只剩一个头顶加两个肩膀，七种武器会长得一模一样，小尺寸下根本认不出。
// 3/4 剪影可读性好得多，代价就是不能 360° 转 —— 转了会头朝下。
//
// 这些状态是纯表现，不进 store、不进 domain，只活在这个组件的 ref 里。

import { lookOf } from '../domain/combat/loadout'
import { useEffect, useMemo, useRef } from 'react'

import { ARENA_SHAPE } from '../data/arena'
import { WEAPONS, type WeaponType } from '../data/weapons'
import type { BattleEvent, TerrainCell } from '../models/Battle'
import type { FighterMark } from '../hooks/useCombatSession'
import { useI18n } from '../hooks/useI18n'

const TOKEN_ART: Record<WeaponType, string> = {
  BareHand: '/art/tok-bare.png',
  Single: '/art/tok-single.png',
  Double: '/art/tok-double.png',
  Shield: '/art/tok-shield.png',
  Long: '/art/tok-long.png',
  Spire: '/art/tok-spire.png',
  Arrow: '/art/tok-arrow.png',
}

const SIDE_COLOR = { blue: '#5b7fbf', red: '#a13a30' } as const

/** 动画时长，毫秒。压得比较短 —— 回放本身已经有节奏了。 */
const T = {
  move: 300,
  /** 近战出手：蓄力 + 突进 + 收势，比对称的推拉长一点才有分量 */
  strike: 420,
  /** 远程放箭：只有后坐，很快 */
  shoot: 260,
  recoil: 300,
  death: 700,
  bobPeriod: 2400,
} as const

interface Anim {
  /** 当前显示位置（格坐标，可为小数） */
  x: number
  y: number
  /** 补间起点 */
  fromX: number
  fromY: number
  moveAt: number
  /** 上一次看到的目标格 —— 用来判断「位置变了没」 */
  lastX: number
  lastY: number
  /** 面朝：1 = 右，-1 = 左。补间用 face → faceTarget */
  face: number
  faceTarget: number
  lungeAt: number
  lungeDx: number
  lungeDy: number
  /** 远程放箭走另一条曲线，也不挥砍 */
  ranged: boolean
  /** 挥击方向：+1 / -1，让连续两下不总往同一边抡 */
  swingDir: number
  recoilAt: number
  recoilDx: number
  recoilDy: number
  deathAt: number
  /**
   * 击倒 / 失衡的**持续**表现量，0~1 之间缓动。
   *
   * 一次性的文字标签不够 —— 这两个状态会跨回合存在，
   * 玩家需要扫一眼就知道谁还趴着、谁站不稳。
   */
  down: number
  unsteady: number
  /** 呼吸相位，免得所有人同步起伏 */
  phase: number
}

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)

/**
 * 近战出手的位移曲线。返回 -0.2 ~ 1 之间的「推进量」。
 *
 * 对称的 sin() 推拉看着很呆 —— 出去和回来一样快，像个活塞。
 * 真正的一击是三段：**先微微后坐蓄力，然后爆发前冲，最后慢慢收势**。
 *   0 ~ 22%   往回拉到 -0.2（蓄力）
 *   22 ~ 40%  猛冲到 1（这一段最短，所以最快）
 *   40 ~ 100% 缓缓收回 0
 */
function strikeCurve(t: number): number {
  if (t < 0 || t > 1) return 0
  if (t < 0.22) return -0.2 * easeOut(t / 0.22)
  if (t < 0.4) {
    const k = (t - 0.22) / 0.18
    return -0.2 + 1.2 * (k * k) // 二次加速 —— 越到接触点越快
  }
  const k = (t - 0.4) / 0.6
  return 1 - easeOut(k)
}

/** 放箭：没有前冲，只有一下向后的后坐。 */
function shootCurve(t: number): number {
  if (t < 0 || t > 1) return 0
  if (t < 0.15) return -easeOut(t / 0.15)
  return -(1 - easeOut((t - 0.15) / 0.85))
}

/** 受击：一顿，然后慢慢站回来。 */
function recoilCurve(t: number): number {
  if (t < 0 || t > 1) return 0
  if (t < 0.12) return easeOut(t / 0.12)
  return 1 - easeOut((t - 0.12) / 0.88)
}

/** 挥击时身体的转动。跟着位移走，接触瞬间转到最大。 */
function swingCurve(t: number): number {
  if (t < 0 || t > 1) return 0
  if (t < 0.22) return -0.35 * easeOut(t / 0.22) // 反向蓄力
  if (t < 0.4) return -0.35 + 1.35 * ((t - 0.22) / 0.18) ** 2
  return 1 - easeOut((t - 0.4) / 0.6)
}

function weaponTypeOf(name: string): WeaponType {
  return WEAPONS.find((w) => w.name === name)?.type ?? 'BareHand'
}

/** 抠好底、裁好边、并且知道「脚」在哪的一张小人。 */
interface Token {
  canvas: HTMLCanvasElement
  /** 锚点在裁剪后图里的归一化坐标。画的时候让它落在格子的地面点上。 */
  anchorX: number
  anchorY: number
}

/**
 * 抠掉纯黑底、裁到内容外接框、并**算出人站在哪**。
 *
 * 裁剪是必须的：七张小人分别生成，主体大小与位置各不相同。
 *
 * 但只裁不够 —— 外接框会被**伸出去的兵器**撑大。双手剑往右上挑一大截，
 * 长枪更夸张，于是「框的中心」离人差着半个身子，小人就会飘在血环上方。
 * 所以锚点这样求：
 *   横向  取 alpha 加权重心 —— 躯干像素密集，细长的剑刃权重很小
 *   纵向  在重心那一列附近往下找最后一个不透明像素，那就是脚
 */
function keyAndCrop(img: HTMLImageElement): Token {
  const w = img.naturalWidth
  const h = img.naturalHeight
  const src = document.createElement('canvas')
  src.width = w
  src.height = h
  const sg = src.getContext('2d')!
  sg.drawImage(img, 0, 0)

  const data = sg.getImageData(0, 0, w, h)
  const px = data.data
  const CUT = 16
  const FADE = 52
  let minX = w
  let minY = h
  let maxX = -1
  let maxY = -1
  let sumW = 0
  let sumXW = 0

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]
      if (lum <= CUT) {
        px[i + 3] = 0
        continue
      }
      if (lum < FADE) px[i + 3] = Math.round(((lum - CUT) / (FADE - CUT)) * 255)
      const a = px[i + 3]
      if (a > 40) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
        sumW += a
        sumXW += x * a
      }
    }
  }
  sg.putImageData(data, 0, 0)

  const blank: Token = { canvas: src, anchorX: 0.5, anchorY: 0.5 }
  if (maxX < 0 || sumW === 0) return blank

  const pad = Math.round(Math.max(maxX - minX, maxY - minY) * 0.04)
  const cx0 = Math.max(0, minX - pad)
  const cy0 = Math.max(0, minY - pad)
  const cw = Math.min(w - cx0, maxX - minX + 1 + pad * 2)
  const ch = Math.min(h - cy0, maxY - minY + 1 + pad * 2)

  // 横向：alpha 加权重心 —— 躯干压得过剑刃
  const centroidX = sumXW / sumW

  // 纵向：重心那一列附近最靠下的不透明像素 = 脚
  const band = Math.max(2, Math.round((maxX - minX) * 0.12))
  const lo = Math.max(0, Math.round(centroidX) - band)
  const hi = Math.min(w - 1, Math.round(centroidX) + band)
  let feetY = maxY
  for (let y = h - 1; y >= 0; y--) {
    let hit = false
    for (let x = lo; x <= hi; x++) {
      if (px[(y * w + x) * 4 + 3] > 40) {
        hit = true
        break
      }
    }
    if (hit) {
      feetY = y
      break
    }
  }

  const out = document.createElement('canvas')
  out.width = cw
  out.height = ch
  out.getContext('2d')!.drawImage(src, cx0, cy0, cw, ch, 0, 0, cw, ch)

  return {
    canvas: out,
    anchorX: Math.min(1, Math.max(0, (centroidX - cx0) / cw)),
    anchorY: Math.min(1, Math.max(0, (feetY - cy0) / ch)),
  }
}

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const i = new Image()
    i.onload = () => res(i)
    i.onerror = () => rej(new Error(src))
    i.src = src
  })
}

/**
 * 一次性特效。
 *
 * 这是攻击动画真正好看的地方 —— **不是靠动小人**。
 * 素材是一张静态站姿图，胳膊不会动；光靠平移旋转身体，看着像人在翻倒，
 * 不像在挥剑。2D 游戏卖「打中了」这件事，靠的是刀光、命中爆点、屏幕震动，
 * 身体只需要一点点位移做配合。
 */
type Fx =
  | {
      kind: 'slash'
      born: number
      ttl: number
      x: number
      y: number
      angle: number
      dir: number
      reach: number
    }
  | {
      kind: 'shot'
      born: number
      ttl: number
      x0: number
      y0: number
      x1: number
      y1: number
      heavy: boolean
    }
  | {
      kind: 'impact'
      born: number
      ttl: number
      x: number
      y: number
      power: number
      angle: number
    }
  | { kind: 'dust'; born: number; ttl: number; x: number; y: number }
  /** 浮动伤害数字。power 决定字号与颜色。 */
  | { kind: 'dmg'; born: number; ttl: number; x: number; y: number; amount: number; power: number }
  /** 失手 / 闪开 / 盾挡 这类短标签 */
  | { kind: 'text'; born: number; ttl: number; x: number; y: number; text: string; tone: string }
  /** 技能触发：名字浮起 + 一圈扩散的青铜环 */
  | { kind: 'skill'; born: number; ttl: number; x: number; y: number; name: string }

interface Props {
  fighters: readonly FighterMark[]
  /** 已播到的事件 —— 用来触发突刺 / 受击 / 倒下 */
  events: readonly BattleEvent[]
  width: number
  height: number
  /** 正在行动的人，脚下加一圈光 */
  activeId?: string
  /** 到场观众数 —— 决定栅栏外坐了多少排人 */
  attendance?: number
  /** 看台情绪 0-100 —— 决定多少人站起来挥手、看台有多亮 */
  mood?: number
  /** 观众爆发的计数：每加一次就从场边推一道人浪出去 */
  cheerKey?: number
}

export function BattleArena({
  fighters,
  events,
  width,
  height,
  activeId,
  attendance = 0,
  mood = 45,
  cheerKey = 0,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const artRef = useRef<Map<string, HTMLImageElement>>(new Map())
  const tokRef = useRef<Map<string, Token>>(new Map())
  const animRef = useRef<Map<string, Anim>>(new Map())
  const seenRef = useRef(0)
  const fxRef = useRef<Fx[]>([])
  /** 重击时整块沙场抖一下 */
  const shakeRef = useRef({ at: -1e9, amp: 0 })
  /** 看台状态：人数、情绪、最近一次爆发的时刻 */
  const crowdRef = useRef({ attendance: 0, mood: 45, waveAt: -1e9 })
  // 绘制循环跑在 rAF 里，读的必须是「最新」的 props —— 所以镜到 ref。
  // 写 ref 要放在 effect 里，渲染期写是非法的。
  const fightersRef = useRef(fighters)
  const activeRef = useRef(activeId)
  // 画布上的字（名字、飘字、技能名）跟随界面语言；同样镜到 ref 给 rAF 用
  const i18n = useI18n()
  const i18nRef = useRef(i18n)
  useEffect(() => {
    i18nRef.current = i18n
  }, [i18n])
  useEffect(() => {
    fightersRef.current = fighters
  }, [fighters])
  useEffect(() => {
    activeRef.current = activeId
  }, [activeId])
  // 这一场的地形：开场事件里带着（见 docs/02 §1.5）
  const terrainRef = useRef<readonly TerrainCell[]>([])
  useEffect(() => {
    const begin = events[0]
    terrainRef.current = begin?.type === 'battle-begin' ? (begin.terrain ?? []) : []
  }, [events])

  useEffect(() => {
    let alive = true
    void load('/art/arena-l1.png').then((img) => {
      if (alive) artRef.current.set('floor', img)
    })
    for (const [type, src] of Object.entries(TOKEN_ART)) {
      void load(src)
        .then((img) => {
          if (alive) tokRef.current.set(type, keyAndCrop(img))
        })
        // 某个小人还没生成不该让整场战斗黑屏 —— 退化成圆点
        .catch(() => {})
    }
    return () => {
      alive = false
    }
  }, [])

  const animOf = useMemo(
    () =>
      (f: FighterMark): Anim => {
        let a = animRef.current.get(f.id)
        if (!a) {
          let h = 0
          for (let i = 0; i < f.id.length; i++) h = (h * 31 + f.id.charCodeAt(i)) >>> 0
          const face = f.side === 'blue' ? 1 : -1
          a = {
            x: f.pos[0],
            y: f.pos[1],
            fromX: f.pos[0],
            fromY: f.pos[1],
            moveAt: -1e9,
            lastX: f.pos[0],
            lastY: f.pos[1],
            face,
            faceTarget: face,
            lungeAt: -1e9,
            lungeDx: 0,
            lungeDy: 0,
            ranged: false,
            swingDir: 1,
            recoilAt: -1e9,
            recoilDx: 0,
            recoilDy: 0,
            deathAt: -1e9,
            down: 0,
            unsteady: 0,
            phase: (h % 1000) / 1000,
          }
          animRef.current.set(f.id, a)
        }
        return a
      },
    [],
  )

  // 位置变了 → 起一次补间。从「当前显示位置」起补，连着走两步才不会跳。
  useEffect(() => {
    const now = performance.now()
    for (const f of fighters) {
      const a = animOf(f)
      if (a.lastX === f.pos[0] && a.lastY === f.pos[1]) continue
      const dx = f.pos[0] - a.x
      a.fromX = a.x
      a.fromY = a.y
      a.moveAt = now
      a.lastX = f.pos[0]
      a.lastY = f.pos[1]
      if (Math.abs(dx) > 0.01) a.faceTarget = dx > 0 ? 1 : -1
    }
  }, [fighters, animOf])

  // 看台状态同步给绘制循环
  useEffect(() => {
    crowdRef.current.attendance = attendance
    crowdRef.current.mood = mood
  }, [attendance, mood])

  // 观众爆发 → 从场边推一道人浪
  useEffect(() => {
    if (cheerKey > 0) crowdRef.current.waveAt = performance.now()
  }, [cheerKey])

  // 新事件 → 一次性动作
  useEffect(() => {
    // 回放被重置（事件变少）→ 动画状态一起清掉
    if (events.length < seenRef.current) {
      seenRef.current = 0
      animRef.current.clear()
      fxRef.current = []
      return
    }
    const now = performance.now()
    const posOf = (id: string) => fightersRef.current.find((f) => f.id === id)?.pos

    for (let i = seenRef.current; i < events.length; i++) {
      const e = events[i]

      if (e.type === 'attack-attempt') {
        const from = posOf(e.attackerId)
        const to = posOf(e.targetId)
        const f = fightersRef.current.find((x) => x.id === e.attackerId)
        if (!from || !to || !f) continue
        const a = animOf(f)
        const dx = to[0] - from[0]
        const dy = to[1] - from[1]
        const len = Math.hypot(dx, dy) || 1
        a.lungeAt = now
        a.lungeDx = dx / len
        a.lungeDy = dy / len
        // 弓箭手隔着十格还朝目标猛扑，看着很蠢 —— 远程只后坐，不前冲
        const wt = weaponTypeOf(e.weapon)
        a.ranged = wt === 'Arrow' || wt === 'Spire'
        a.swingDir = -a.swingDir
        if (Math.abs(dx) > 0.01) a.faceTarget = dx > 0 ? 1 : -1

        const angle = Math.atan2(dy, dx)
        if (a.ranged) {
          // 远程：让弹丸真的飞过去。之前远程攻击画面上什么都不发生。
          fxRef.current.push({
            kind: 'shot',
            born: now + 90, // 等拉弓的后坐做完再放
            ttl: 60 + len * 26,
            x0: from[0] + 0.5,
            y0: from[1] + 0.2,
            x1: to[0] + 0.5,
            y1: to[1] + 0.2,
            heavy: wt === 'Spire',
          })
        } else {
          // 近战：一道刀光扫过去。接触点对齐突进最快的那一刻。
          fxRef.current.push({
            kind: 'slash',
            born: now + T.strike * 0.24,
            ttl: 200,
            x: from[0] + 0.5,
            y: from[1] + 0.2,
            angle,
            dir: a.swingDir,
            reach: Math.min(len, 1.5),
          })
          fxRef.current.push({
            kind: 'dust',
            born: now + T.strike * 0.24,
            ttl: 320,
            x: from[0] + 0.5,
            y: from[1] + 0.5,
          })
        }
      } else if (e.type === 'damage') {
        const from = posOf(e.attackerId)
        const to = posOf(e.targetId)
        const f = fightersRef.current.find((x) => x.id === e.targetId)
        if (!from || !to || !f) continue
        const a = animOf(f)
        const dx = to[0] - from[0]
        const dy = to[1] - from[1]
        const len = Math.hypot(dx, dy) || 1
        a.recoilAt = now
        a.recoilDx = dx / len
        a.recoilDy = dy / len

        const hurt = fightersRef.current.find((x) => x.id === e.targetId)
        const power = hurt && hurt.maxHp > 0 ? Math.min(1, e.amount / (hurt.maxHp * 0.22)) : 0.5
        fxRef.current.push({
          kind: 'impact',
          born: now,
          ttl: 260,
          x: to[0] + 0.5,
          y: to[1] + 0.15,
          power,
          angle: Math.atan2(dy, dx),
        })
        fxRef.current.push({
          kind: 'dmg',
          born: now,
          ttl: 950,
          x: to[0] + 0.5,
          y: to[1],
          amount: Math.round(e.amount),
          power,
        })
        // 打得越狠抖得越厉害；小刮蹭不抖
        if (power > 0.35) shakeRef.current = { at: now, amp: 2 + power * 5 }
      } else if (
        e.type === 'attack-miss' ||
        e.type === 'dodge' ||
        e.type === 'block' ||
        e.type === 'parry'
      ) {
        const at = posOf(e.targetId)
        if (!at) continue
        const tr = i18nRef.current
        const label =
          e.type === 'attack-miss'
            ? tr.t('battle.fx.miss')
            : e.type === 'dodge'
              ? tr.t('battle.fx.dodge')
              : e.type === 'parry'
                ? tr.t('battle.fx.parry')
                : tr.t('battle.fx.block')
        const tone =
          e.type === 'attack-miss'
            ? '#a89070'
            : e.type === 'dodge'
              ? '#a9b6e8'
              : e.type === 'parry'
                ? '#e8d9a9'
                : '#c08a3e'
        fxRef.current.push({
          kind: 'text',
          born: now,
          ttl: 760,
          x: at[0] + 0.5,
          y: at[1],
          text: label,
          tone,
        })
      } else if (e.type === 'state-change') {
        const at = posOf(e.fighterId)
        if (!at) continue
        const label = i18nRef.current.t(`battle.fx.${e.change}`)
        const tone = e.change === 'stun' || e.change === 'skip' ? '#c4574a' : '#a9c3ee'
        fxRef.current.push({
          kind: 'text',
          born: now,
          ttl: 820,
          x: at[0] + 0.5,
          y: at[1],
          text: label,
          tone,
        })
      } else if (e.type === 'skill-trigger') {
        const at = posOf(e.fighterId)
        if (!at) continue
        fxRef.current.push({
          kind: 'skill',
          born: now,
          ttl: 1100,
          x: at[0] + 0.5,
          y: at[1],
          name: i18nRef.current.skill(e.skillName),
        })
      } else if (e.type === 'death') {
        const f = fightersRef.current.find((x) => x.id === e.fighterId)
        if (f) animOf(f).deathAt = now
      }
    }
    seenRef.current = events.length
  }, [events, animOf])

  // 绘制循环
  useEffect(() => {
    let raf = 0

    const draw = () => {
      raf = requestAnimationFrame(draw)
      const cv = canvasRef.current
      const wrap = wrapRef.current
      if (!cv || !wrap) return
      const W = wrap.clientWidth
      const H = wrap.clientHeight
      if (!W || !H) return

      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
        cv.width = Math.round(W * dpr)
        cv.height = Math.round(H * dpr)
      }
      const g = cv.getContext('2d')!
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.clearRect(0, 0, W, H)

      // 重击时整块沙场抖一下 —— 冲击感有一半来自这个
      const shake = shakeRef.current
      const sAge = (performance.now() - shake.at) / 180
      if (sAge >= 0 && sAge < 1) {
        const damp = (1 - sAge) ** 2
        g.translate(
          Math.sin(sAge * 47) * shake.amp * damp,
          Math.cos(sAge * 61) * shake.amp * damp * 0.6,
        )
      }

      // 格子保持正方形、整块居中，并给外圈的栅栏留出余地
      const cell = Math.min((W * 0.88) / width, (H * 0.88) / height)
      const gw = cell * width
      const gh = cell * height
      const ox = (W - gw) / 2
      const oy = (H - gh) / 2

      // 地面。
      //
      // 沙场素材**自带一圈画出来的木栅栏**，栅栏内侧才是能站人的沙地。
      // 直接把图铺满格子区的话，最外圈的格子会压在栅栏上甚至栅栏外 ——
      // 人就"出界"了。所以把图往外放大一圈，让栅栏落到格子区之外，
      // 内侧的沙地正好盖住整个棋盘。
      const floor = artRef.current.get('floor')
      const FENCE = 0.17 // 素材四边栅栏各占约这么多
      if (floor) {
        const bleedW = gw * FENCE
        const bleedH = gh * FENCE
        const fx0 = ox - bleedW
        const fy0 = oy - bleedH
        const fw = gw + bleedW * 2
        const fh = gh + bleedH * 2
        const s = Math.max(fw / floor.naturalWidth, fh / floor.naturalHeight)
        const dw = floor.naturalWidth * s
        const dh = floor.naturalHeight * s
        g.drawImage(floor, fx0 + (fw - dw) / 2, fy0 + (fh - dh) / 2, dw, dh)
      } else {
        g.fillStyle = '#4d3a23'
        g.fillRect(ox, oy, gw, gh)
      }

      // 网格 —— 只画在沙地里。
      // 可站区域是贴着底图削出来的圆角形状（domain/combat/shape.ts），
      // 网格画成满格长方形的话，四角会画到石墙上，看着像能站其实站不了。
      g.save()
      arenaPath(g, ox, oy, gw, gh)
      g.clip()
      g.strokeStyle = 'rgba(0,0,0,.13)'
      g.lineWidth = 1
      for (let c = 1; c < width; c++) {
        g.beginPath()
        g.moveTo(Math.round(ox + c * cell) + 0.5, oy)
        g.lineTo(Math.round(ox + c * cell) + 0.5, oy + gh)
        g.stroke()
      }
      for (let r = 1; r < height; r++) {
        g.beginPath()
        g.moveTo(ox, Math.round(oy + r * cell) + 0.5)
        g.lineTo(ox + gw, Math.round(oy + r * cell) + 0.5)
        g.stroke()
      }
      g.restore()

      // 地形：沙坑（深色一片）、高台（木台面）、立柱（俯视的石柱顶）
      for (const t of terrainRef.current) {
        const x = ox + t.pos[0] * cell
        const y = oy + t.pos[1] * cell
        if (t.kind === 'pit') {
          g.fillStyle = 'rgba(70,46,24,.42)'
          g.fillRect(x + 1, y + 1, cell - 2, cell - 2)
        } else if (t.kind === 'platform') {
          g.fillStyle = '#9a6b3c'
          g.fillRect(x + cell * 0.06, y + cell * 0.06, cell * 0.88, cell * 0.88)
          g.strokeStyle = 'rgba(60,36,16,.8)'
          g.lineWidth = Math.max(1, cell * 0.04)
          g.strokeRect(x + cell * 0.06, y + cell * 0.06, cell * 0.88, cell * 0.88)
          // 木板缝
          g.beginPath()
          for (const k of [0.34, 0.66]) {
            g.moveTo(x + cell * 0.06, y + cell * k)
            g.lineTo(x + cell * 0.94, y + cell * k)
          }
          g.stroke()
        } else {
          // 柱子的影子 + 柱顶
          g.fillStyle = 'rgba(0,0,0,.28)'
          g.beginPath()
          g.ellipse(x + cell * 0.58, y + cell * 0.6, cell * 0.4, cell * 0.34, 0, 0, Math.PI * 2)
          g.fill()
          g.fillStyle = '#cfc2ad'
          g.strokeStyle = 'rgba(70,56,44,.9)'
          g.lineWidth = Math.max(1, cell * 0.05)
          g.beginPath()
          g.arc(x + cell * 0.5, y + cell * 0.5, cell * 0.36, 0, Math.PI * 2)
          g.fill()
          g.stroke()
          g.fillStyle = '#e9dfcc'
          g.beginPath()
          g.arc(x + cell * 0.5, y + cell * 0.5, cell * 0.22, 0, Math.PI * 2)
          g.fill()
        }
      }

      // 沙地边界
      g.strokeStyle = 'rgba(192,138,62,.42)'
      g.lineWidth = 2
      arenaPath(g, ox, oy, gw, gh)
      g.stroke()

      // 看台：坐在沙地边缘石墙上的那一圈人。
      // 必须画在地面之后 —— 沙场素材是出血铺满画布的，画在它之前会被整个盖住。
      drawCrowd(g, {
        ox,
        oy,
        gw,
        gh,
        cell,
        viewW: W,
        viewH: H,
        now: performance.now(),
        attendance: crowdRef.current.attendance,
        mood: crowdRef.current.mood,
        waveAt: crowdRef.current.waveAt,
      })

      const now = performance.now()
      // 死人先画，活人压在上面；同为活人时靠下的后画
      const order = [...fightersRef.current].sort(
        (a, b) => Number(a.alive) - Number(b.alive) || a.pos[1] - b.pos[1],
      )

      for (const f of order) {
        const a = animOf(f)

        // 位置
        const mt = (now - a.moveAt) / T.move
        if (mt < 1) {
          const k = easeOut(Math.max(0, mt))
          a.x = a.fromX + (f.pos[0] - a.fromX) * k
          a.y = a.fromY + (f.pos[1] - a.fromY) * k
        } else {
          a.x = f.pos[0]
          a.y = f.pos[1]
        }

        // 没在出手时，朝向最近的活敌人。
        // 否则朝向会停在上一次出手的方向 —— 对手绕到背后了，人还傻站着朝外看。
        const striking = now - a.lungeAt < (a.ranged ? T.shoot : T.strike)
        if (!striking && f.alive) {
          let near: FighterMark | undefined
          let best = Infinity
          for (const o of fightersRef.current) {
            if (o.side === f.side || !o.alive || o.surrendered) continue
            const d = Math.hypot(o.pos[0] - f.pos[0], o.pos[1] - f.pos[1])
            if (d < best) {
              best = d
              near = o
            }
          }
          if (near) {
            const dx = near.pos[0] - f.pos[0]
            if (Math.abs(dx) > 0.01) a.faceTarget = dx > 0 ? 1 : -1
          }
        }
        // 朝向：往目标方向缓慢逼近，翻转不生硬
        a.face += (a.faceTarget - a.face) * 0.18

        // 击倒 / 失衡缓动，别硬切
        a.down += ((f.stun && f.alive ? 1 : 0) - a.down) * 0.14
        a.unsteady += ((f.skip && f.alive ? 1 : 0) - a.unsteady) * 0.14

        // 呼吸；失衡时换成更快更大的晃动 —— 站不稳的人不会稳稳地喘气
        const bob = !f.alive
          ? 0
          : Math.sin((now / T.bobPeriod + a.phase) * Math.PI * 2) * 0.035 +
            Math.sin((now / 320 + a.phase) * Math.PI * 2) * 0.05 * a.unsteady

        const atkT = (now - a.lungeAt) / (a.ranged ? T.shoot : T.strike)
        const lu = a.ranged ? shootCurve(atkT) : strikeCurve(atkT)
        const swing = a.ranged ? 0 : swingCurve(atkT) * a.swingDir * 0.3
        const re = recoilCurve((now - a.recoilAt) / T.recoil)

        const reach = a.ranged ? 0.16 : 0.42
        const cx = ox + (a.x + 0.5 + a.lungeDx * lu * reach + a.recoilDx * re * 0.2) * cell
        const cy = oy + (a.y + 0.5 + a.lungeDy * lu * reach + a.recoilDy * re * 0.2 + bob) * cell

        const dt = a.deathAt > -1e8 ? Math.min(1, (now - a.deathAt) / T.death) : 0
        const dead = !f.alive
        const alpha = dead ? 0.4 + (1 - dt) * 0.6 : 1
        // 死了整个躺平；被击倒是躺一半，还会起来
        const tilt = dead
          ? easeOut(dt) * 1.15
          : a.down * 0.75 + Math.sin(now / 240 + a.phase * 7) * 0.05 * a.unsteady
        const scale = dead ? 1 - easeOut(dt) * 0.14 : 1 - a.down * 0.06

        const r = cell * 0.34
        // 地面点 —— 血环、影子、脚都锚在这里
        const groundY = cy + r * 0.72

        // 影子
        g.globalAlpha = alpha * 0.42
        g.fillStyle = '#000'
        g.beginPath()
        g.ellipse(cx, groundY, r * 1.0, r * 0.4, 0, 0, Math.PI * 2)
        g.fill()
        g.globalAlpha = 1

        // 行动中的人加一圈光（画在脚下，别盖住小人）
        if (f.id === activeRef.current && f.alive) {
          const gl = g.createRadialGradient(cx, groundY, r * 0.2, cx, groundY, r * 2.1)
          gl.addColorStop(0, 'rgba(192,138,62,.34)')
          gl.addColorStop(1, 'rgba(192,138,62,0)')
          g.fillStyle = gl
          g.beginPath()
          g.arc(cx, groundY, r * 2.1, 0, Math.PI * 2)
          g.fill()
        }

        // 血环，画在脚下的地上
        if (f.alive) {
          const ratio = f.maxHp > 0 ? Math.max(0, Math.min(1, f.hp / f.maxHp)) : 0
          g.lineWidth = Math.max(2, r * 0.22)
          g.strokeStyle = 'rgba(0,0,0,.5)'
          g.beginPath()
          g.ellipse(cx, groundY, r * 1.02, r * 0.42, 0, 0, Math.PI * 2)
          g.stroke()
          g.strokeStyle = SIDE_COLOR[f.side]
          g.beginPath()
          g.ellipse(
            cx,
            groundY,
            r * 1.02,
            r * 0.42,
            0,
            -Math.PI / 2,
            -Math.PI / 2 + Math.PI * 2 * ratio,
          )
          g.stroke()
        }

        // 小人。锚点是脚，落在血环所在的地面点上；素材面朝右，往左就镜像。
        // 镜像时锚点自动保持 —— 缩放是绕着 translate 后的原点做的。
        const tok = tokRef.current.get(lookOf(f.weaponName, f.mainWeaponShieldHp))
        g.save()
        g.globalAlpha = alpha
        g.translate(cx, groundY)
        // 死亡侧倒；挥击时身体跟着转，光靠平移看着像个活塞
        if (tilt || swing) g.rotate(tilt + swing * (a.face < 0 ? -1 : 1))
        // 突进的一瞬间稍微拉长，收势时略压 —— 一点点挤压拉伸就够
        const sx = 1 + Math.max(0, lu) * 0.06
        const sy = 1 - Math.max(0, lu) * 0.04
        g.scale((a.face < 0 ? -1 : 1) * scale * sx, scale * sy)
        if (tok) {
          // 按高度定尺寸并保持宽高比，但**宽度也要封顶** ——
          // 弓箭手和长枪手横向比拳斗士宽得多，只卡高度的话人会伸到场外去。
          let th = cell * 1.5
          let tw = th * (tok.canvas.width / tok.canvas.height)
          const maxW = cell * 1.9
          if (tw > maxW) {
            th *= maxW / tw
            tw = maxW
          }
          g.drawImage(tok.canvas, -tok.anchorX * tw, -tok.anchorY * th, tw, th)
        } else {
          g.fillStyle = SIDE_COLOR[f.side]
          g.beginPath()
          g.arc(0, 0, r, 0, Math.PI * 2)
          g.fill()
        }
        g.restore()
        g.globalAlpha = 1

        // 挨打：一下泛红 + 一圈迅速扩散的冲击环
        if (re > 0.02 && f.alive) {
          g.globalAlpha = re * 0.5
          g.fillStyle = '#c4574a'
          g.beginPath()
          g.ellipse(cx, groundY - r * 0.85, r * 0.95, r * 1.15, 0, 0, Math.PI * 2)
          g.fill()
          g.globalAlpha = 1

          const shock = 1 - re // re 从 1 掉到 0，所以 shock 从 0 涨到 1
          g.globalAlpha = re * 0.55
          g.strokeStyle = '#e8b9ac'
          g.lineWidth = Math.max(1, r * 0.14 * re)
          g.beginPath()
          g.arc(cx, groundY - r * 0.7, r * (0.5 + shock * 1.3), 0, Math.PI * 2)
          g.stroke()
          g.globalAlpha = 1
        }

        // 名字压在脚下
        if (f.alive) {
          const tr = i18nRef.current
          const label = tr.givenName(f.name)
          const fs = Math.max(9, cell * 0.19)
          g.font = `${fs}px "Noto Serif SC", serif`
          g.textAlign = 'center'
          g.fillStyle = 'rgba(0,0,0,.9)'
          g.fillText(label, cx + 1, groundY + r * 1.15 + 1)
          g.fillStyle = f.side === 'blue' ? '#a9c3ee' : '#e8a79d'
          g.fillText(label, cx, groundY + r * 1.15)

          // 持续状态在名字下面挂一行 —— 跨回合的东西不能只靠一闪而过的标签
          const tag = f.stun
            ? tr.t('battle.fx.down')
            : f.skip
              ? tr.t('battle.fx.offBalance')
              : f.surrendered
                ? tr.t('battle.fx.yielded')
                : ''
          if (tag) {
            g.font = `${Math.max(8, cell * 0.155)}px "Noto Serif SC", serif`
            g.fillStyle = 'rgba(0,0,0,.9)'
            g.fillText(tag, cx + 1, groundY + r * 1.15 + fs * 1.05 + 1)
            g.fillStyle = '#c4574a'
            g.fillText(tag, cx, groundY + r * 1.15 + fs * 1.05)
          }
        }
      }

      // ── 特效层 ──────────────────────────────────────
      const px = (gx: number) => ox + gx * cell
      const py = (gy: number) => oy + gy * cell
      fxRef.current = fxRef.current.filter((fx) => now - fx.born < fx.ttl)

      for (const fx of fxRef.current) {
        const t = (now - fx.born) / fx.ttl
        if (t < 0) continue // 还没到出场时间

        if (fx.kind === 'slash') {
          // 一道扫过去的月牙。前半程画出来，后半程淡掉。
          const sweep = Math.PI * 0.95
          const start = fx.angle - (sweep / 2) * fx.dir
          const grow = easeOut(Math.min(1, t / 0.45))
          const fade = t < 0.45 ? 1 : 1 - (t - 0.45) / 0.55
          const rad = cell * (0.55 + fx.reach * 0.42)

          g.save()
          g.globalCompositeOperation = 'lighter'
          for (let layer = 0; layer < 2; layer++) {
            g.strokeStyle = layer === 0 ? 'rgba(255,246,225,.85)' : 'rgba(226,166,80,.5)'
            g.lineWidth = cell * (layer === 0 ? 0.07 : 0.17)
            g.lineCap = 'round'
            g.globalAlpha = fade * (layer === 0 ? 1 : 0.7)
            g.beginPath()
            g.arc(px(fx.x), py(fx.y), rad, start, start + sweep * grow * fx.dir, fx.dir < 0)
            g.stroke()
          }
          g.restore()
        } else if (fx.kind === 'shot') {
          // 弹丸真的飞过去，后面拖一条淡尾
          const k = easeOut(t)
          const x = px(fx.x0 + (fx.x1 - fx.x0) * k)
          const y = py(fx.y0 + (fx.y1 - fx.y0) * k)
          const tailK = Math.max(0, k - 0.12)
          const tx = px(fx.x0 + (fx.x1 - fx.x0) * tailK)
          const ty = py(fx.y0 + (fx.y1 - fx.y0) * tailK)
          g.save()
          g.globalAlpha = 1 - t * 0.3
          g.strokeStyle = fx.heavy ? '#c9a06a' : '#e6d59a'
          g.lineWidth = cell * (fx.heavy ? 0.09 : 0.055)
          g.lineCap = 'round'
          g.beginPath()
          g.moveTo(tx, ty)
          g.lineTo(x, y)
          g.stroke()
          g.restore()
        } else if (fx.kind === 'impact') {
          // 命中爆点：一圈亮核 + 几道放射线，很快消失
          const k = easeOut(t)
          const fade = 1 - t
          const x = px(fx.x)
          const y = py(fx.y)
          g.save()
          g.globalCompositeOperation = 'lighter'
          g.globalAlpha = fade * 0.9
          const core = g.createRadialGradient(x, y, 0, x, y, cell * (0.15 + k * 0.5) * fx.power)
          core.addColorStop(0, 'rgba(255,238,206,.95)')
          core.addColorStop(0.5, 'rgba(226,140,90,.45)')
          core.addColorStop(1, 'rgba(226,140,90,0)')
          g.fillStyle = core
          g.beginPath()
          g.arc(x, y, cell * (0.15 + k * 0.5) * fx.power, 0, Math.PI * 2)
          g.fill()

          const spikes = 5 + Math.round(fx.power * 4)
          g.strokeStyle = 'rgba(255,226,190,.9)'
          g.lineWidth = Math.max(1, cell * 0.035)
          g.lineCap = 'round'
          g.globalAlpha = fade * 0.85
          for (let i = 0; i < spikes; i++) {
            const ang = fx.angle + (i / spikes) * Math.PI * 2 + i * 0.7
            const r0 = cell * 0.1 + k * cell * 0.18 * fx.power
            const r1 = r0 + cell * (0.18 + fx.power * 0.34) * (1 - t * 0.5)
            g.beginPath()
            g.moveTo(x + Math.cos(ang) * r0, y + Math.sin(ang) * r0)
            g.lineTo(x + Math.cos(ang) * r1, y + Math.sin(ang) * r1)
            g.stroke()
          }
          g.restore()
        } else if (fx.kind === 'dmg') {
          // 浮起来的伤害数字。打得越重字越大、越红、弹得越高。
          const rise = easeOut(Math.min(1, t / 0.55))
          const fade = t < 0.55 ? 1 : 1 - (t - 0.55) / 0.45
          // 出场瞬间一个小回弹，读起来才有「砸上去」的劲
          const pop = t < 0.12 ? 1.35 - (t / 0.12) * 0.35 : 1
          const size = cell * (0.26 + fx.power * 0.24) * pop
          const x = px(fx.x)
          const y = py(fx.y) - cell * (0.35 + rise * 0.85)

          g.save()
          g.globalAlpha = fade
          g.font = `700 ${size}px "Noto Serif SC", serif`
          g.textAlign = 'center'
          const label = String(fx.amount)
          g.lineWidth = Math.max(2, size * 0.18)
          g.strokeStyle = 'rgba(0,0,0,.92)'
          g.strokeText(label, x, y)
          g.fillStyle = fx.power > 0.75 ? '#ffe9c8' : fx.power > 0.4 ? '#f0b48c' : '#e2c9a8'
          g.fillText(label, x, y)
          g.restore()
        } else if (fx.kind === 'text') {
          const rise = easeOut(Math.min(1, t / 0.6))
          const fade = t < 0.5 ? 1 : 1 - (t - 0.5) / 0.5
          g.save()
          g.globalAlpha = fade
          g.font = `600 ${cell * 0.24}px "Noto Serif SC", serif`
          g.textAlign = 'center'
          const x = px(fx.x)
          const y = py(fx.y) - cell * (0.3 + rise * 0.6)
          g.lineWidth = Math.max(2, cell * 0.05)
          g.strokeStyle = 'rgba(0,0,0,.9)'
          g.strokeText(fx.text, x, y)
          g.fillStyle = fx.tone
          g.fillText(fx.text, x, y)
          g.restore()
        } else if (fx.kind === 'skill') {
          // 技能：一圈扩散的青铜环 + 名字浮起。要和伤害数字明显不同。
          const x = px(fx.x)
          const y = py(fx.y) + cell * 0.2
          const ringT = Math.min(1, t / 0.45)
          const fade = 1 - t

          g.save()
          g.globalCompositeOperation = 'lighter'
          g.globalAlpha = (1 - ringT) * 0.8
          g.strokeStyle = '#e2c07a'
          g.lineWidth = Math.max(1.5, cell * 0.07 * (1 - ringT))
          g.beginPath()
          g.ellipse(
            x,
            y,
            cell * (0.3 + ringT * 1.1),
            cell * (0.12 + ringT * 0.45),
            0,
            0,
            Math.PI * 2,
          )
          g.stroke()
          g.restore()

          const rise = easeOut(Math.min(1, t / 0.5))
          g.save()
          g.globalAlpha = fade < 0.35 ? fade / 0.35 : 1
          g.font = `700 ${cell * 0.25}px "Noto Serif SC", serif`
          g.textAlign = 'center'
          const ty = py(fx.y) - cell * (0.95 + rise * 0.5)
          g.lineWidth = Math.max(2, cell * 0.055)
          g.strokeStyle = 'rgba(0,0,0,.95)'
          g.strokeText(fx.name, x, ty)
          g.fillStyle = '#e2c07a'
          g.fillText(fx.name, x, ty)
          g.restore()
        } else if (fx.kind === 'dust') {
          // 蹬地扬起的一点沙
          const k = easeOut(t)
          g.save()
          g.globalAlpha = (1 - t) * 0.28
          g.fillStyle = '#c9ab7d'
          for (let i = 0; i < 4; i++) {
            const ang = Math.PI + i * 0.5 - 0.75
            const d = cell * (0.1 + k * 0.4)
            g.beginPath()
            g.arc(
              px(fx.x) + Math.cos(ang) * d,
              py(fx.y) + Math.sin(ang) * d * 0.35,
              cell * 0.06 * (1 - t),
              0,
              Math.PI * 2,
            )
            g.fill()
          }
          g.restore()
        }
      }
    }

    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [width, height, animOf])

  return (
    <div ref={wrapRef} className="absolute inset-0">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  )
}

/**
 * 沙地轮廓（超椭圆）。参数与 `domain/combat/shape.ts` 判定可站格子用的是同一份，
 * 所以"画出来的边"和"走得到的边"永远一致 —— 改 data/arena.ts 两边一起变。
 */
function arenaPath(
  g: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  gw: number,
  gh: number,
): void {
  const n = ARENA_SHAPE.exponent
  const rx = (gw / 2) * ARENA_SHAPE.radiusScale
  const ry = (gh / 2) * ARENA_SHAPE.radiusScale
  const cx = ox + gw / 2
  const cy = oy + gh / 2
  const p = 2 / n
  const STEPS = 128
  g.beginPath()
  for (let i = 0; i <= STEPS; i++) {
    const t = (i / STEPS) * Math.PI * 2
    const ct = Math.cos(t)
    const st = Math.sin(t)
    const x = cx + Math.sign(ct) * Math.abs(ct) ** p * rx
    const y = cy + Math.sign(st) * Math.abs(st) ** p * ry
    if (i === 0) g.moveTo(x, y)
    else g.lineTo(x, y)
  }
  g.closePath()
}

// ============ 看台 ============

/**
 * 栅栏外面那一圈人。
 *
 * 为什么画进 canvas 而不是做成 HUD 面板：观众是这场演出的一部分，
 * 不是仪表盘上的一个读数。他们该和沙场处在同一个画面、同一种光里 ——
 * 火把照到的是暖边，背光的是黑影。
 *
 * 三件事跟着数值走：
 *   人数     到场观众决定坐了几排、每排多密
 *   情绪     气氛越热，站起来挥手的人越多，暖边也越亮
 *   爆发     观众吼一嗓子时，从场边推一道人浪绕场一周
 */
function drawCrowd(
  g: CanvasRenderingContext2D,
  o: {
    ox: number
    oy: number
    gw: number
    gh: number
    cell: number
    viewW: number
    viewH: number
    now: number
    attendance: number
    mood: number
    waveAt: number
  },
): void {
  if (o.attendance <= 0) return

  // 人坐在**沙地边缘的石墙上**，不是更外面 ——
  // 沙场素材是出血铺满画布的，栅栏早在可视区之外；画到那儿等于没画。
  const left = o.ox
  const top = o.oy
  const right = o.ox + o.gw
  const bottom = o.oy + o.gh

  const mood = Math.max(0, Math.min(100, o.mood)) / 100
  // 人数决定排数与密度：200 人稀稀拉拉两排，2000 人挤满四排
  const rows = o.attendance < 150 ? 2 : o.attendance < 600 ? 3 : 4
  const density = Math.min(1, 0.35 + o.attendance / 1200)
  const head = Math.max(2.4, o.cell * 0.15)
  const rowGap = head * 2.1

  // 人浪：从右上角起绕场一周，900ms 跑完
  const waveAge = (o.now - o.waveAt) / 900
  const waving = waveAge >= 0 && waveAge < 1

  for (let row = 0; row < rows; row++) {
    const pad = rowGap * (row + 0.55)
    const l = left - pad
    const t = top - pad
    const r = right + pad
    const b = bottom + pad
    const perim = 2 * (r - l) + 2 * (b - t)
    // 越往后排越小、越暗（简单的近大远小）
    const depth = 1 - row * 0.16
    const hr = head * depth
    const step = hr * (3.4 - density * 1.5)
    const count = Math.max(8, Math.floor(perim / step))

    for (let i = 0; i < count; i++) {
      const u = (i + ((row * 7) % 5) * 0.13) / count // 排与排之间错开，别对齐成栅格
      const [x, y] = perimeterPoint(l, t, r, b, u)
      // 每个人固定的性格：抖动、相位、是不是爱起哄
      const h = hash01(row * 977 + i * 31)
      const h2 = hash01(row * 131 + i * 617)
      const jitter = (h - 0.5) * hr * 0.9
      const phase = h2 * Math.PI * 2

      // 站起来的判定：越热越多人站；人浪经过时那一段全站起来
      let excited = h2 < mood * 0.9
      let waveBoost = 0
      if (waving) {
        const d = Math.abs(((u - waveAge + 1) % 1) - 0) // 距波前的距离（绕圈）
        const near = Math.min(d, 1 - d)
        if (near < 0.12) {
          excited = true
          waveBoost = (1 - near / 0.12) * hr * 1.1
        }
      }

      const bob = Math.sin(o.now / (excited ? 260 : 900) + phase) * hr * (excited ? 0.35 : 0.12)
      const cx = x + jitter
      const cy = y + bob - (excited ? hr * 0.5 : 0) - waveBoost
      // 出了画布就别画了 —— 省一点，也免得半个脑袋卡在边上
      if (cx < -hr * 3 || cx > o.viewW + hr * 3 || cy < -hr * 3 || cy > o.viewH + hr * 3) continue

      // 身体：一段肩，压在头下面
      g.fillStyle = `rgba(10,8,6,${0.9 * depth})`
      g.beginPath()
      g.ellipse(cx, cy + hr * 1.5, hr * 1.35, hr * 1.25, 0, Math.PI, Math.PI * 2)
      g.fill()

      // 头
      g.beginPath()
      g.arc(cx, cy, hr, 0, Math.PI * 2)
      g.fill()

      // 举起来的手臂 —— 只有站起来的人有
      if (excited) {
        g.strokeStyle = `rgba(10,8,6,${0.85 * depth})`
        g.lineWidth = Math.max(1, hr * 0.42)
        g.lineCap = 'round'
        g.beginPath()
        g.moveTo(cx - hr * 1.15, cy + hr * 1.5)
        g.lineTo(cx - hr * 1.5, cy - hr * (0.9 + Math.sin(o.now / 190 + phase) * 0.35))
        g.moveTo(cx + hr * 1.15, cy + hr * 1.5)
        g.lineTo(cx + hr * 1.5, cy - hr * (0.9 + Math.cos(o.now / 210 + phase) * 0.35))
        g.stroke()

        // 火把打在肩头的暖边：气氛越热越亮
        g.strokeStyle = `rgba(200,140,70,${0.1 + mood * 0.3})`
        g.lineWidth = Math.max(0.7, hr * 0.28)
        g.beginPath()
        g.arc(cx, cy, hr * 1.02, Math.PI * 1.15, Math.PI * 1.85)
        g.stroke()
      }
    }
  }
}

/** 沿矩形周长走 u∈[0,1) 拿一个点。用来把人均匀撒在场地四周。 */
function perimeterPoint(l: number, t: number, r: number, b: number, u: number): [number, number] {
  const w = r - l
  const h = b - t
  const p = ((u % 1) + 1) % 1
  const total = 2 * w + 2 * h
  let d = p * total
  if (d < w) return [l + d, t]
  d -= w
  if (d < h) return [r, t + d]
  d -= h
  if (d < w) return [r - d, b]
  d -= w
  return [l, b - d]
}

/** 由整数派生一个稳定的 0-1 —— 同一个座位上的人每帧都是同一个人。 */
function hash01(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}
