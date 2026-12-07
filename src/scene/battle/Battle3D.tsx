// 第 3 阶段：3D 战场（K0 起按「一次只演一件事」重排）。
//
// 事件不再按固定节拍一条条冒出来，而是先排进时间表（timeline.ts）：
//   轮到谁 → 他的光圈亮起、一张一缩，其余的人压暗，镜头转过去
//   → 走：先转身，再沿路径一格一格走（每秒约 3 格，斜走也沿格子）
//   → 打：镜头推近两人，出手前 0.3 秒地上拉一条阵营色指示线，蓄力 / 出手 / 命中（对手后仰、滑退半步）
//   → 收招停一下 → 下一个人
// 战报、血条跟着时间表揭晓（onIndex 告诉上层播到第几条）；倍速只压缩间隔，不压缩动作。
//
// 镜头：俯角从 40° 起试，镜头要在沙地开口正上方、高过墙头；竖屏还要求下半屏是沙地（留给战报），
// 试不出来才抬高俯角。每个动作都框住这件事有关的人：走路框住起点、终点和要打的人，出招框住攻防两人，
// 远程招式先框住出手的人、命中时切到目标。
//
// 不碰 store / services；战斗规则、格子都在上层。

import { Html } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'

import type { WeaponType } from '../../data/weapons'
import type { BattleEvent } from '../../models/Battle'
import type { Quality } from '../../store/graphics'
import { Arena } from '../arena/Arena'
import { type FitWindow, solve } from '../arena/fit'
import { clearShot, onSand, overSand, TEAM_BLUE, TEAM_RED } from '../arena/layout'
import { gearOf } from '../fighter/kit'
import { SceneCanvas } from '../SceneCanvas'
import { IMPACT_GATE, IMPACT_ON } from '../stage'
import { type VrmGear } from '../vrm/pose'
import { VrmFighter } from '../vrm/VrmFighter'
import {
  advance,
  attackAt,
  emptyTimeline,
  extendTimeline,
  hpAt,
  moveAt,
  PACE,
  placeAt,
  revealedAt,
  type Timeline,
  timeOfIndex,
  turnAt,
} from './timeline'

export interface Battle3DFighter {
  id: string
  side: 'blue' | 'red'
  weapon: WeaponType
  /** 头顶名牌（只在轮到他、或他是被打的那个时显示） */
  name?: string
  maxHp?: number
}

interface Props {
  fighters: readonly Battle3DFighter[]
  /** 目前已知的全部事件（直播时还在往后长） */
  events: readonly BattleEvent[]
  /** 上层的播放进度（第几条已揭晓）：跳到结尾、重看时用它把画面拨过去 */
  index: number
  /** 画面演到哪，就把揭晓到第几条报上去 */
  onIndex: (n: number) => void
  playing: boolean
  /** 倍速：只压缩间隔 */
  speed: number
  width: number
  height: number
  /** 看台情绪 0-100 */
  mood: number
  quality: Quality
  /** 格子在不在可站区域（domain/combat/shape.ts 的 insideArena，上层传进来） */
  inside: (x: number, y: number) => boolean
  /** 竖屏：下半屏留给战报 */
  portrait: boolean
  /** 接管时钟（秒）：截图脚本逐帧拍 GIF 用；不给就用渲染时钟 */
  clock?: () => number
  /** 动作混合、呼吸、步伐（默认开；对比旧版时关） */
  fluid?: boolean
  /** 画面右边被盖住的比例（手机横屏的战报侧栏）：取景让开这一块 */
  reserveRight?: number
  /** 画面下边被盖住的比例（手机收起时的两行字幕） */
  reserveBottom?: number
}

/** 男底模穿这四个流派，其余女底模（和 H2 验收过的七流派阵容一致） */
const MALE: VrmGear[] = ['murmillo', 'barbarian', 'hoplo', 'pugil']
const vrmUrl = (gear: VrmGear) =>
  `${import.meta.env.BASE_URL}models/${MALE.includes(gear) ? 'HairSample_Male' : 'AvatarSample_E'}.vrm`

const LONG_AGO = -1e5

/** 每人这一帧的演出状态（从时间表采样，只有朝向是平滑出来的） */
interface Anim {
  x: number
  z: number
  face: number
  attackAt: number
  hurtAt: number
  dieAt: number
  speed: number
  phase: number
  glow: number
  dim: number
  hp?: number
  /** 头顶名牌的显示程度 0..1 */
  tag: number
  /** 特写里挡住交手两人、换不开机位的旁人（整个不画） */
  front: boolean
  /** 名牌往上错开（和行动者挨得太近） */
  tagUp: boolean
}

interface Stage {
  tl: Timeline
  /** 节目时间（秒） */
  T: number
  /** 上一帧的真实时钟 */
  wall: number | null
  dt: number
  anims: Map<string, Anim>
  /** 最近报上去的进度：上层回传的 index 如果是其中之一就不算「跳转」 */
  reported: number[]
  lastProp: number
  clock?: () => number
  /** 格子坐标 → 世界 (x, z) */
  toWorld: (x: number, y: number) => [number, number]
}

const ease = (x: number) => {
  const t = Math.min(1, Math.max(0, x))
  return t * t * (3 - 2 * t)
}

// ── 播放 ─────────────────────────────────────────────────────────────

function play(
  st: Stage,
  wallNow: number,
  index: number,
  playing: boolean,
  speed: number,
  onIndex: (n: number) => void,
) {
  // 接管时钟（截图）时允许一帧跳很远：时间表本身可以随便采样
  const cap = st.clock ? 1e4 : 0.1
  const dt = st.wall === null ? 0 : Math.max(0, Math.min(cap, wallNow - st.wall))
  st.wall = wallNow
  st.dt = dt
  // 上层自己拨了进度（跳到结尾 / 重看）：画面跟过去
  if (index !== st.lastProp) {
    st.lastProp = index
    if (!st.reported.includes(index)) {
      st.T = timeOfIndex(st.tl, index)
      st.reported = [index]
    }
  }
  if (playing) st.T = advance(st.tl, st.T, dt, Math.max(0.1, speed), st.tl.end)
  const n = Math.max(revealedAt(st.tl, st.T), st.reported[st.reported.length - 1] ?? 0)
  if (n !== st.reported[st.reported.length - 1]) {
    st.reported = [...st.reported.slice(-7), n]
    onIndex(n)
  }
}

/** 受击滑退：0.12 秒滑出 0.3 米，再 0.5 秒滑回（倒下的不回） */
function knock(t: number, dead: boolean) {
  if (t < 0 || t > 0.62) return dead && t > 0 ? 0.3 : 0
  if (t < 0.12) return 0.3 * Math.sin((t / 0.12) * (Math.PI / 2))
  return dead ? 0.3 : 0.3 * (1 - ease((t - 0.12) / 0.5))
}

function sample(
  st: Stage,
  fighters: readonly Battle3DFighter[],
  toWorld: (x: number, y: number) => [number, number],
) {
  const { tl, T, dt } = st
  const turn = turnAt(tl, T)
  const att = attackAt(tl, T)
  const actor = att?.id ?? turn?.actor
  const target = att?.target
  for (const f of fighters) {
    let a = st.anims.get(f.id)
    const p = placeAt(tl, f.id, T)
    let [x, z] = toWorld(p.x, p.y)
    if (!a) {
      a = {
        x,
        z,
        face: f.side === 'blue' ? Math.PI / 2 : -Math.PI / 2,
        attackAt: LONG_AGO,
        hurtAt: LONG_AGO,
        dieAt: LONG_AGO,
        speed: 0,
        phase: 0,
        glow: 0,
        dim: 0,
        tag: 0,
        front: false,
        tagUp: false,
      }
      st.anims.set(f.id, a)
    }
    const dieAt = tl.deaths.get(f.id)
    a.dieAt = dieAt !== undefined && dieAt <= T ? dieAt : LONG_AGO
    // 出招：最近一招（还没开始的不算——时间为负，VrmFighter 自己会跳过）
    a.attackAt = LONG_AGO
    let myAttack: (typeof tl.attacks)[number] | undefined
    for (let i = tl.attacks.length - 1; i >= 0; i--) {
      const k = tl.attacks[i]
      if (k.id === f.id && k.push <= T) {
        a.attackAt = k.t0
        myAttack = k
        break
      }
    }
    // 受击：后仰 + 滑退半步（挡住的只后仰一点，不滑）
    a.hurtAt = LONG_AGO
    let by: string | undefined
    for (const h of tl.hurts.get(f.id) ?? []) {
      if (h.t > T) break
      a.hurtAt = h.t
      by = h.block ? undefined : h.by
    }
    if (by) {
      const src = st.anims.get(by)
      if (src) {
        const d = Math.hypot(x - src.x, z - src.z) || 1
        const k = knock(T - a.hurtAt, a.dieAt > 0)
        x += ((x - src.x) / d) * k
        z += ((z - src.z) / d) * k
      }
    }
    a.x = x
    a.z = z
    // 步伐：走路时速度 1（起步 / 落脚各 0.12 秒渐变），相位按走过的距离
    const mv = moveAt(tl, f.id, T)
    const sp =
      mv && T >= mv.walk ? Math.min(ease((T - mv.walk) / 0.12), ease((mv.t1 - T) / 0.12)) : 0
    a.speed = sp
    a.phase = (p.walked / 1.15) * Math.PI * 2
    // 朝向
    let want: number | undefined
    if (p.dir && (p.dir[0] || p.dir[1])) want = Math.atan2(p.dir[0], p.dir[1])
    else if (myAttack && T <= myAttack.end + 0.3) {
      const b = st.anims.get(myAttack.target)
      if (b) want = Math.atan2(b.x - a.x, b.z - a.z)
    } else if (by && T - a.hurtAt < 1) {
      const b = st.anims.get(by)
      if (b) want = Math.atan2(b.x - a.x, b.z - a.z)
    } else {
      let best = Infinity
      for (const o of fighters) {
        if (o.side === f.side || (tl.deaths.get(o.id) ?? Infinity) <= T) continue
        const b = st.anims.get(o.id)
        if (!b) continue
        const d = Math.hypot(b.x - a.x, b.z - a.z)
        if (d < best) {
          best = d
          want = Math.atan2(b.x - a.x, b.z - a.z)
        }
      }
    }
    if (want !== undefined && a.dieAt < 0) {
      const d = Math.atan2(Math.sin(want - a.face), Math.cos(want - a.face))
      // 起步前那 0.15 秒要转到位
      a.face += d * Math.min(1, dt * (mv ? 18 : 9))
    }
    // 焦点：轮到的人亮、其余压暗 20%；没有人在行动（开场）时都不压
    const on = f.id === actor
    const hit = f.id === target
    const gw = on ? 1 : 0
    const dm = actor && !on && !hit ? (a.front ? 0.6 : 0.2) : 0
    const k = Math.min(1, dt * 8)
    a.glow += (gw - a.glow) * k
    a.dim += (dm - a.dim) * k
    a.tag = (on || hit) && a.dieAt < 0 ? 1 : 0
    const me = actor ? st.anims.get(actor) : undefined
    a.tagUp = hit && !!me && Math.hypot(me.x - a.x, me.z - a.z) < 2.2
    a.hp = hpAt(tl, f.id, T)
  }
}

function Player({
  stage,
  fighters,
  events,
  index,
  onIndex,
  playing,
  speed,
  gearOfId,
  toWorld,
  inside,
}: {
  stage: Stage
  inside: (x: number, y: number) => boolean
  fighters: readonly Battle3DFighter[]
  events: readonly BattleEvent[]
  index: number
  onIndex: (n: number) => void
  playing: boolean
  speed: number
  gearOfId: Map<string, VrmGear>
  toWorld: (x: number, y: number) => [number, number]
}) {
  useFrame(({ clock }) => {
    if (events.length < stage.tl.count) resetStage(stage)
    extendTimeline(
      stage.tl,
      events,
      (id) => gearOfId.get(id) ?? 'pugil',
      inside,
      (id) => fighters.find((f) => f.id === id)?.maxHp,
    )
    if (stage.clock) {
      const w = window as { __tl?: Timeline; __seekT?: (t: number) => void }
      w.__tl = stage.tl
      // 截图脚本：直接把演出时间拨到 t（看某一招的某一刻）
      w.__seekT = (t) => {
        stage.T = t
      }
    }
    play(stage, stage.clock ? stage.clock() : clock.elapsedTime, index, playing, speed, onIndex)
    sample(stage, fighters, toWorld)
  })
  return null
}
function resetStage(st: Stage) {
  st.tl = emptyTimeline()
  st.T = 0
  st.reported = [0]
  st.anims.clear()
}

// ── 人 ───────────────────────────────────────────────────────────────

function placeFighter(g: THREE.Group, a: Anim) {
  g.position.set(a.x, 0, a.z)
  g.rotation.y = a.face
  // 特写里挡住交手两人、又换不开机位的旁人：连人带盾整个不画
  g.visible = !a.front
}

/** 头顶名牌：名字 + 血条，直接改 DOM（不走 React 渲染） */
function paintTag(el: HTMLDivElement | null, bar: HTMLDivElement | null, a: Anim, max?: number) {
  if (!el) return
  el.style.opacity = String(a.tag)
  // 两人名牌挨得近：被打的那个往上错开一行
  el.style.transform = a.tagUp ? 'translateY(-30px)' : ''
  el.style.display = a.tag > 0.01 && !a.front ? 'block' : 'none'
  if (bar && max) bar.style.width = `${Math.max(0, Math.min(1, (a.hp ?? max) / max)) * 100}%`
}

function Fighter3D({
  f,
  stage,
  gear,
  fluid,
}: {
  f: Battle3DFighter
  stage: Stage
  gear: VrmGear
  fluid: boolean
}) {
  const g = useRef<THREE.Group>(null)
  const tag = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const tagG = useRef<THREE.Group>(null)
  const attack = useMemo(
    () => ({
      cycle: 1e6,
      impact: true,
      push: false,
      time: () => stage.T - (stage.anims.get(f.id)?.attackAt ?? LONG_AGO),
    }),
    [stage, f.id],
  )
  const hurt = useMemo(
    () => ({
      cycle: 1e6,
      at: 0,
      time: () => stage.T - (stage.anims.get(f.id)?.hurtAt ?? LONG_AGO),
    }),
    [stage, f.id],
  )
  const now = useMemo(() => () => stage.T, [stage])
  const motion = useMemo(
    () => () => {
      const a = stage.anims.get(f.id)
      return { speed: a?.speed ?? 0, phase: a?.phase ?? 0 }
    },
    [stage, f.id],
  )
  const down = useMemo(
    () => () => {
      const a = stage.anims.get(f.id)
      return a && a.dieAt > 0 ? stage.T - a.dieAt : -1
    },
    [stage, f.id],
  )
  const spot = useMemo(
    () => () => {
      const a = stage.anims.get(f.id)
      return { glow: a?.glow ?? 0, dim: a?.dim ?? 0 }
    },
    [stage, f.id],
  )
  // 死没死：变了才重渲染一次（光圈变灰要换属性）
  const [dead, setDead] = useState(false)
  useFrame(() => {
    const a = stage.anims.get(f.id)
    if (!a || !g.current) return
    placeFighter(g.current, a)
    tagG.current?.position.set(a.x, 0, a.z)
    paintTag(tag.current, bar.current, a, f.maxHp)
    const d = a.dieAt > 0
    if (d !== dead) setDead(d)
  })
  const color = f.side === 'blue' ? TEAM_BLUE : TEAM_RED
  return (
    <>
      <VrmFighter
        instance={f.id}
        gear={gear}
        url={vrmUrl(gear)}
        team={color}
        attack={attack}
        hurt={hurt}
        halo
        down={dead}
        fluid={fluid}
        motion={fluid ? motion : undefined}
        time={now}
        spot={spot}
        placeRef={g}
        downTime={down}
      />
      {f.name && (
        <group ref={tagG}>
          <Html
            position={[0, 2.35, 0]}
            center
            zIndexRange={[20, 0]}
            style={{ pointerEvents: 'none' }}
          >
            <div
              ref={tag}
              style={{ display: 'none', minWidth: 72 }}
              className="hide-on-impact rounded bg-black/60 px-2 py-0.5 text-center text-[13px] leading-tight font-bold whitespace-nowrap text-white"
            >
              <div>{f.name}</div>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-sm bg-white/25">
                <div ref={bar} className="h-full" style={{ width: '100%', background: color }} />
              </div>
            </div>
          </Html>
        </group>
      )}
    </>
  )
}

// ── 指示线 ───────────────────────────────────────────────────────────

/** 指示线：杆（长 1，沿 +z，按距离拉长）+ 固定大小的箭头 */
const SHAFT_GEO = new THREE.PlaneGeometry(0.09, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5)
const HEAD_GEO = (() => {
  const s = new THREE.Shape()
  s.moveTo(-0.17, 0)
  s.lineTo(0.17, 0)
  s.lineTo(0, 0.32)
  s.closePath()
  return new THREE.ShapeGeometry(s).rotateX(Math.PI / 2)
})()
const HEAD_LEN = 0.32

function paintArrow(
  g: THREE.Group,
  shaft: THREE.Mesh,
  head: THREE.Mesh,
  mat: THREE.MeshBasicMaterial,
  st: Stage,
  fighters: readonly Battle3DFighter[],
) {
  const att = attackAt(st.tl, st.T)
  const show = att ? (st.T - (att.strike - PACE.aim)) / 0.08 : 0
  const gone = att ? (st.T - (att.hit + 0.15)) / 0.15 : 1
  const o = Math.min(1, Math.max(0, show)) * (1 - Math.min(1, Math.max(0, gone)))
  g.visible = !!att && o > 0.01
  if (!att || !g.visible) return
  const a = st.anims.get(att.id)
  const b = st.anims.get(att.target)
  if (!a || !b) return
  const side = fighters.find((f) => f.id === att.id)?.side
  mat.color.set(side === 'blue' ? TEAM_BLUE : TEAM_RED)
  mat.opacity = 0.85 * o
  const dx = b.x - a.x
  const dz = b.z - a.z
  const d = Math.hypot(dx, dz) || 1
  // 从脚下光圈外沿画到对手光圈外沿
  const len = Math.max(HEAD_LEN + 0.05, d - 0.9)
  g.position.set(a.x + (dx / d) * 0.45, 0.03, a.z + (dz / d) * 0.45)
  g.rotation.y = Math.atan2(dx, dz)
  shaft.scale.z = len - HEAD_LEN
  head.position.z = len - HEAD_LEN
}

function AimLine({ stage, fighters }: { stage: Stage; fighters: readonly Battle3DFighter[] }) {
  const g = useRef<THREE.Group>(null)
  const shaft = useRef<THREE.Mesh>(null)
  const head = useRef<THREE.Mesh>(null)
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    [],
  )
  useFrame(() => {
    if (g.current && shaft.current && head.current)
      paintArrow(g.current, shaft.current, head.current, mat, stage, fighters)
  })
  return (
    <group ref={g} visible={false}>
      <mesh ref={shaft} geometry={SHAFT_GEO} material={mat} renderOrder={2} />
      <mesh ref={head} geometry={HEAD_GEO} material={mat} renderOrder={2} />
    </group>
  )
}

/**
 * 中途换上的投枪 / 箭（身上的装备还是原流派的）：出手到命中这段从出手的人肩头飞到目标胸口，
 * 投枪走一道弧、箭几乎走直线；命中后插在目标身上留 0.3 秒。
 */
const JAV_GEO = (() => {
  const shaft = new THREE.CylinderGeometry(0.018, 0.018, 1.3, 6).rotateX(Math.PI / 2)
  const tip = new THREE.ConeGeometry(0.045, 0.16, 6).rotateX(Math.PI / 2).translate(0, 0, 0.73)
  return { shaft, tip }
})()
const ARROW_GEO = (() => {
  const shaft = new THREE.CylinderGeometry(0.01, 0.01, 0.75, 5).rotateX(Math.PI / 2)
  const tip = new THREE.ConeGeometry(0.026, 0.09, 5).rotateX(Math.PI / 2).translate(0, 0, 0.42)
  return { shaft, tip }
})()
const WOOD = new THREE.MeshBasicMaterial({ color: '#8A5A2B' })
const STEEL = new THREE.MeshBasicMaterial({ color: '#D8DDE3' })

function flyProjectile(g: THREE.Group, stage: Stage, kind: 'javelin' | 'arrow') {
  const att = attackAt(stage.tl, stage.T)
  const a = att && stage.anims.get(att.id)
  const b = att && stage.anims.get(att.target)
  if (!att || att.proxy !== kind || !a || !b || stage.T < att.strike) {
    g.visible = false
    return
  }
  const span = Math.max(0.05, att.hit - att.strike)
  const k = Math.min(1, (stage.T - att.strike) / span)
  if (k >= 1 && (att.result !== 'hit' || stage.T > att.hit + 0.3)) {
    g.visible = false
    return
  }
  const from = new THREE.Vector3(a.x, 1.45, a.z)
  const to = new THREE.Vector3(b.x, 1.15, b.z)
  // 落空 / 被挡：从目标身边擦过去
  if (att.result && att.result !== 'hit') to.add(new THREE.Vector3(0.5, -0.4, 0.5))
  const arc = kind === 'javelin' ? Math.min(1.6, from.distanceTo(to) * 0.12) : 0.15
  const at = (t: number) =>
    from
      .clone()
      .lerp(to, t)
      .add(new THREE.Vector3(0, arc * 4 * t * (1 - t), 0))
  const p = at(k)
  const ahead = at(Math.min(1, k + 0.02))
  if (k >= 0.98) ahead.copy(p).add(to.clone().sub(from).normalize())
  g.visible = !IMPACT_ON.value
  g.position.copy(p)
  g.lookAt(ahead)
}

function Projectile({ stage, kind }: { stage: Stage; kind: 'javelin' | 'arrow' }) {
  const g = useRef<THREE.Group>(null)
  const geo = kind === 'javelin' ? JAV_GEO : ARROW_GEO
  useFrame(() => {
    if (g.current) flyProjectile(g.current, stage, kind)
  })
  return (
    <group ref={g} visible={false}>
      <mesh geometry={geo.shaft} material={WOOD} />
      <mesh geometry={geo.tip} material={STEEL} />
    </group>
  )
}

// ── 镜头 ─────────────────────────────────────────────────────────────

/**
 * 两种镜头：
 * - 战术全景（平时）：框住全部斗士（倒下的也算），竖屏落在上方 10%~60%，俯角 40~50° 优先，
 *   慢慢跟、取景变化不大就不动——看的人始终知道谁在哪。
 * - 出手特写：从镜头推近（蓄力前）到收招，攻防两人占满上方区域的宽；收招后拉回全景。
 */
const WINDOWS: Record<'portrait' | 'landscape', Record<'wide' | 'duel', FitWindow>> = {
  portrait: {
    wide: { x: [0.08, 0.92], y: [0.1, 0.6] },
    duel: { x: [0.08, 0.92], y: [0.14, 0.58] },
  },
  // 手机横屏（K3）：一屏看全场，四边留 6%；被字幕 / 侧栏盖住的部分由 reserve 让出来
  landscape: {
    wide: { x: [0.06, 0.94], y: [0.06, 0.94] },
    // 平常出手：平滑推近到两人占画面宽约 60%；击杀才推成整屏近特写（kill）
    duel: { x: [0.2, 0.8], y: [0.22, 0.88] },
  },
}
const deg = (d: number) => (d * Math.PI) / 180
/** 全景：40~50° 优先，框不进开口再往上 */
const WIDE_PITCHES = [40, 45, 50, 55, 60, 65, 70, 75, 80].map(deg)
/** 横屏全景：45° 起 */
const WIDE_PITCHES_LAND = [40, 38, 42, 45, 48, 52, 56, 60, 65, 70, 75, 80].map(deg)
/** 击杀的整屏近特写 */
const KILL_WINDOW: FitWindow = { x: [0.12, 0.88], y: [0.08, 0.92] }
/** 特写：俯角不超过 50°（K3），宁可放宽「镜头在开口正上方」也不往上抬 */
const DUEL_PITCHES = [48, 44, 50, 40, 36].map(deg)
const AZ_OFFS = [
  0, 15, -15, 30, -30, 45, -45, 60, -60, 80, -80, 100, -100, 120, -120, 150, -150, 180,
].map(deg)

function boxAt(x: number, z: number) {
  return new THREE.Box3(
    new THREE.Vector3(x - 0.6, 0, z - 0.6),
    new THREE.Vector3(x + 0.6, 2.1, z + 0.6),
  )
}

function dirOf(az: number, pitch: number) {
  return new THREE.Vector3(
    Math.sin(az) * Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(az) * Math.cos(pitch),
  )
}

/** 旁人 o 是不是挡在镜头和 t 之间（离视线 0.5 米以内） */
function inLine(cam: THREE.Vector3, t: THREE.Vector3, o: THREE.Vector3) {
  const seg = t.clone().sub(cam)
  const k = o.clone().sub(cam).dot(seg) / seg.lengthSq()
  if (k <= 0 || k >= 0.9) return false
  return cam.clone().addScaledVector(seg, k).distanceTo(o) < 0.5
}

const ray = new THREE.Raycaster()
const GROUND = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
const hitP = new THREE.Vector3()
/** 竖屏：下半屏（左下、正下、右下、左中、右中）看到的都是沙地 */
function bottomClean(cam: THREE.PerspectiveCamera) {
  for (const [x, y] of [
    [-1, -1],
    [0, -1],
    [1, -1],
    [-1, 0],
    [1, 0],
  ]) {
    ray.setFromCamera(new THREE.Vector2(x, y), cam)
    if (!ray.ray.intersectPlane(GROUND, hitP)) return false
    if (!onSand(hitP.x, hitP.z, -0.2)) return false
  }
  return true
}

interface Shot {
  key: string
  ids: string[]
  kill?: boolean
  boxes: THREE.Box3[]
  win: 'wide' | 'duel'
  look: THREE.Vector3[]
  others: THREE.Vector3[]
  /** 硬切（隔得远的出招：命中前一瞬切到目标） */
  cut?: boolean
  /** 飞行物来的方向（方位角）：镜头站在它的侧面 */
  side?: number
}

function shotOf(st: Stage, fighters: readonly Battle3DFighter[]): Shot {
  const { tl, T } = st
  const pos = (id: string) => {
    const a = st.anims.get(id)
    return a ? new THREE.Vector3(a.x, 1.1, a.z) : new THREE.Vector3()
  }
  const box = (id: string) => {
    const a = st.anims.get(id)
    return a ? [boxAt(a.x, a.z)] : []
  }
  const standing = (id: string) => (tl.deaths.get(id) ?? Infinity) > T
  const othersBut = (...ids: string[]) =>
    fighters.filter((f) => !ids.includes(f.id) && standing(f.id)).map((f) => pos(f.id))
  const att = attackAt(tl, T)
  if (att) {
    const a = st.anims.get(att.id)
    const b = st.anims.get(att.target)
    // 远程（弓、投枪）隔得远：先拍出手的人，命中前一瞬切到目标；近战一律两人同框
    const far = att.ranged && a && b ? Math.hypot(a.x - b.x, a.z - b.z) > 4.5 : false
    if (far) {
      // 换上的投枪 / 箭飞得久：飞到一半就切过去，让人看见它扎进去
      const onTarget = T >= (att.proxy ? (att.strike + att.hit) / 2 : att.hit - 0.06)
      const who = onTarget ? att.target : att.id
      // 切到目标时从飞行路线的侧面拍，并把最后 2.5 米的来路框进去：看得见投枪 / 箭飞进来
      const fx = a!.x - b!.x
      const fz = a!.z - b!.z
      const fl = Math.hypot(fx, fz) || 1
      const lead =
        onTarget && att.proxy ? [boxAt(b!.x + (fx / fl) * 2.5, b!.z + (fz / fl) * 2.5)] : []
      return {
        key: `r${att.t0}${onTarget}`,
        ids: [who],
        boxes: [...box(who), ...lead],
        side: onTarget ? Math.atan2(fx, fz) : undefined,
        win: 'duel',
        look: [pos(who)],
        others: othersBut(who),
        cut: true,
      }
    }
    return {
      key: `a${att.t0}`,
      kill: att.kill,
      ids: [att.id, att.target],
      boxes: [...box(att.id), ...box(att.target)],
      win: 'duel',
      look: [pos(att.id), pos(att.target)],
      others: othersBut(att.id, att.target),
    }
  }
  // 全景：所有人，倒下的也框进来（躺着的人不许跑到战报区）
  return {
    key: 'wide',
    ids: [],
    boxes: fighters.flatMap((f) => box(f.id)),
    win: 'wide',
    look: [],
    others: [],
  }
}

interface Goal {
  target: THREE.Vector3
  dist: number
  az: number
  pitch: number
}
interface CamState {
  key: string
  at: number
  goal: Goal
  cur: Goal | null
}

/**
 * 给这一镜找机位。合格 = 镜头在沙地开口正上方、高过墙头，要看的人没被挡，竖屏下半屏全是沙地。
 * 方位角从 prefer 开始往两边试；俯角按 pitches 的顺序。找不到逐级放宽，最后只要求不被建筑挡。
 */
function findShot(
  scratch: THREE.PerspectiveCamera,
  shot: Shot,
  prefer: number,
  portrait: boolean,
  win: FitWindow,
  pitches: number[],
  extra?: (cam: THREE.PerspectiveCamera, target: THREE.Vector3) => boolean,
  /** 俯角硬上限：放宽时不往更高的俯角找 */
  cap = false,
  /** 低俯角放不下时先放宽「镜头在开口正上方」 */
  relax = cap,
): Goal {
  const tries = (ps: number[], clean: boolean, block: boolean, sand = true) => {
    for (const pitch of ps)
      for (const off of AZ_OFFS) {
        const az = prefer + off
        const d = dirOf(az, pitch)
        const s = solve(scratch, d, shot.boxes, win)
        const p = s.target.clone().addScaledVector(d, s.dist)
        if (sand ? !overSand(p) : !clearShot(p)) continue
        if (block && shot.look.some((t) => shot.others.some((o) => inLine(p, t, o)))) continue
        scratch.position.copy(p)
        scratch.lookAt(s.target)
        scratch.updateMatrixWorld()
        if (clean && !bottomClean(scratch)) continue
        if (block && extra && !extra(scratch, s.target)) continue
        return { target: s.target, dist: s.dist, az, pitch }
      }
    return null
  }
  const got =
    tries(pitches.slice(0, 3), portrait, true) ??
    // 特写：先放宽「在开口正上方」（只要不被看台挡），不急着把俯角抬高
    (relax ? tries(pitches.slice(0, 3), portrait, true, false) : null) ??
    tries(pitches, portrait, true) ??
    (cap ? tries(pitches, portrait, true, false) : null) ??
    tries(pitches, portrait, false) ??
    (cap ? tries(pitches, portrait, false, false) : null) ??
    (portrait ? tries(pitches, false, false) : null)
  if (got) return got
  // 开口里放不下（竖屏全景人站得很开）：选退得最近的方位，俯角往高试到不被建筑挡
  let best: Goal | null = null
  let bestScore = Infinity
  for (const off of AZ_OFFS) {
    const az = prefer + off
    for (const pitch of pitches) {
      const d = dirOf(az, pitch)
      const s = solve(scratch, d, shot.boxes, win)
      if (!clearShot(s.target.clone().addScaledVector(d, s.dist))) continue
      // 方位离 prefer 越远扣得越多：全景别为了近一点就转半圈
      const score = s.dist * (1 + Math.abs(off) * 0.25)
      if (score < bestScore) {
        bestScore = score
        best = { target: s.target, dist: s.dist, az, pitch }
      }
      break
    }
  }
  if (best) return best
  const top = cap ? pitches[0] : deg(85)
  const d = dirOf(prefer, top)
  const s = solve(scratch, d, shot.boxes, win)
  return { target: s.target, dist: s.dist, az: prefer, pitch: top }
}

/** 一群人散开最长的方向（主轴）对应的镜头方位角，两个朝向里取离 near 近的 */
function spreadAxis(boxes: THREE.Box3[], near: number) {
  if (boxes.length < 2) return near
  let mx = 0
  let mz = 0
  for (const b of boxes) {
    mx += (b.min.x + b.max.x) / 2
    mz += (b.min.z + b.max.z) / 2
  }
  mx /= boxes.length
  mz /= boxes.length
  let sxx = 0
  let szz = 0
  let sxz = 0
  for (const b of boxes) {
    const x = (b.min.x + b.max.x) / 2 - mx
    const z = (b.min.z + b.max.z) / 2 - mz
    sxx += x * x
    szz += z * z
    sxz += x * z
  }
  const th = 0.5 * Math.atan2(2 * sxz, sxx - szz)
  const az = Math.atan2(Math.cos(th), Math.sin(th))
  const d = (a: number) => Math.abs(Math.atan2(Math.sin(a - near), Math.cos(a - near)))
  return d(az) <= d(az + Math.PI) ? az : az + Math.PI
}

/**
 * 横屏全景：远处墙顶线要在画面上方 25% 以内（看台可以入画，墙不能占满画面）。
 * 从取景中心沿视线方向往远处走到墙根，量墙顶在屏幕上的高度。
 */
function wallTopHigh(cam: THREE.PerspectiveCamera, target: THREE.Vector3) {
  const d = new THREE.Vector3(target.x - cam.position.x, 0, target.z - cam.position.z).normalize()
  const p = new THREE.Vector3(target.x, 0, target.z)
  for (let i = 0; i < 80 && onSand(p.x, p.z, 0.5); i++) p.addScaledVector(d, 0.25)
  p.y = 2.82
  p.project(cam)
  return (1 - p.y) / 2 <= 0.25
}

/** 一个人在屏幕上占的框（NDC）：以 (x,z) 为中心、半径 r、高 h 的柱子的 8 个角投影 */
function screenRect(cam: THREE.PerspectiveCamera, x: number, z: number, r: number, h: number) {
  const out = [Infinity, Infinity, -Infinity, -Infinity]
  const v = new THREE.Vector3()
  for (const dx of [-r, r])
    for (const dz of [-r, r])
      for (const y of [0, h]) {
        v.set(x + dx, y, z + dz).project(cam)
        out[0] = Math.min(out[0], v.x)
        out[1] = Math.min(out[1], v.y)
        out[2] = Math.max(out[2], v.x)
        out[3] = Math.max(out[3], v.y)
      }
  return out
}

/**
 * 特写里挡人的旁人（K4）：比交手两人里离镜头近的那个还近、又在屏幕上和两人的框重叠的活人。
 * 半径按 0.8 米算，把盾也算进去。
 */
function occluders(cam: THREE.PerspectiveCamera, ids: string[], st: Stage) {
  let near = Infinity
  const main = [Infinity, Infinity, -Infinity, -Infinity]
  for (const id of ids) {
    const a = st.anims.get(id)
    if (!a) continue
    near = Math.min(near, Math.hypot(a.x - cam.position.x, a.z - cam.position.z))
    const r = screenRect(cam, a.x, a.z, 0.45, 1.9)
    main[0] = Math.min(main[0], r[0])
    main[1] = Math.min(main[1], r[1])
    main[2] = Math.max(main[2], r[2])
    main[3] = Math.max(main[3], r[3])
  }
  const out: string[] = []
  for (const [id, a] of st.anims) {
    if (ids.includes(id) || a.dieAt > 0) continue
    if (Math.hypot(a.x - cam.position.x, a.z - cam.position.z) >= near) continue
    const r = screenRect(cam, a.x, a.z, 0.8, 2.1)
    if (r[2] < main[0] || r[0] > main[2] || r[3] < main[1] || r[1] > main[3]) continue
    out.push(id)
  }
  return out
}

/** 特写机位：没有旁人挡住交手两人 */
function noForeground(cam: THREE.PerspectiveCamera, shot: Shot, st: Stage) {
  return occluders(cam, shot.ids, st).length === 0
}

/** 新机位和现在的差多少：差不多就不动 */
function similar(a: Goal, b: Goal) {
  return (
    a.target.distanceTo(b.target) < 0.8 &&
    Math.abs(a.dist - b.dist) / Math.max(1, a.dist) < 0.12 &&
    Math.abs(Math.atan2(Math.sin(a.az - b.az), Math.cos(a.az - b.az))) < deg(12)
  )
}

function driveCamera(
  cs: CamState,
  st: Stage,
  fighters: readonly Battle3DFighter[],
  cam: THREE.PerspectiveCamera,
  ctl: { target: THREE.Vector3 },
  portrait: boolean,
  reserve: number,
  reserveB = 0,
) {
  const shot = shotOf(st, fighters)
  if (!shot.boxes.length) return
  const base = WINDOWS[portrait ? 'portrait' : 'landscape']
  // 右边让出战报侧栏：窗口的横向范围按剩下的宽度等比缩
  // 下边让出字幕条：纵向同理（y 从画面顶往下量）
  const squeeze = (w: FitWindow): FitWindow => ({
    x: [w.x[0] * (1 - reserve), w.x[1] * (1 - reserve)],
    y: [w.y[0] * (1 - reserveB), w.y[1] * (1 - reserveB)],
  })
  const wins = {
    wide: squeeze(base.wide),
    duel: squeeze(shot.kill && !portrait ? KILL_WINDOW : base.duel),
  }
  const fresh = shot.key !== cs.key
  if (fresh || st.T - cs.at > 0.15 || st.T < cs.at) {
    const scratch = cam.clone()
    let prefer: number
    if (shot.win === 'duel') {
      // 特写：从场地中心那边往外拍（镜头站在两人靠场中的一侧）
      const c = new THREE.Vector3()
      for (const b of shot.boxes) c.add(b.getCenter(new THREE.Vector3()))
      c.divideScalar(shot.boxes.length)
      prefer = Math.hypot(c.x, c.z) > 1.5 ? Math.atan2(-c.x, -c.z) : (cs.cur?.az ?? -Math.PI / 2)
      if (shot.side !== undefined) {
        // 两个侧面里取靠场地中心那边的
        const l = shot.side + Math.PI / 2
        const r = shot.side - Math.PI / 2
        const toC = (az: number) => -(Math.sin(az) * c.x + Math.cos(az) * c.z)
        prefer = toC(l) >= toC(r) ? l : r
      }
    } else {
      // 全景：竖屏画面窄，沿着大家散开最长的那条轴看（散开的方向进纵深，横向就窄了）；
      // 两个方向里取离现在方位近的（开场从蓝方身后看）
      const now = cs.key === 'wide' && cs.cur ? cs.goal.az : cs.cur ? cs.cur.az : -Math.PI / 2
      // 横屏画面宽：反过来让散开的方向横着铺（看的方向和主轴垂直）
      prefer = portrait
        ? spreadAxis(shot.boxes, now)
        : spreadAxis(shot.boxes, now + Math.PI / 2) - Math.PI / 2
    }
    const g = findShot(
      scratch,
      shot,
      prefer,
      portrait,
      wins[shot.win],
      shot.win === 'duel' ? DUEL_PITCHES : portrait ? WIDE_PITCHES : WIDE_PITCHES_LAND,
      shot.win === 'duel'
        ? (c) => noForeground(c, shot, st)
        : portrait
          ? undefined
          : (c, t) => wallTopHigh(c, t),
      shot.win === 'duel',
    )
    // 全景：变化不大就不动，免得镜头一直在蠕动
    if (fresh || shot.win !== 'wide' || !similar(g, cs.goal)) cs.goal = g
    cs.key = shot.key
    cs.at = st.T
    if (st.clock)
      (window as { __shot?: unknown }).__shot = {
        key: shot.key,
        win: shot.win,
        goal: { ...cs.goal, target: cs.goal.target.toArray() },
      }
  }
  const g = cs.goal
  if (!cs.cur || (fresh && shot.cut) || st.dt === 0 || st.dt > 0.5) {
    cs.cur = { target: g.target.clone(), dist: g.dist, az: g.az, pitch: g.pitch }
  } else {
    // 推特写快、回全景和全景里跟人慢
    const tau = shot.win === 'duel' ? 0.12 : 0.7
    const k = 1 - Math.exp(-st.dt / tau)
    const c = cs.cur
    c.target.lerp(g.target, k)
    c.dist += (g.dist - c.dist) * k
    c.az += Math.atan2(Math.sin(g.az - c.az), Math.cos(g.az - c.az)) * k
    c.pitch += (g.pitch - c.pitch) * k
  }
  const c = cs.cur
  ctl.target.copy(c.target)
  cam.position.copy(c.target).addScaledVector(dirOf(c.az, c.pitch), c.dist)
  cam.lookAt(c.target)
  // 换不开机位、还挡着交手两人的旁人：整个不画（placeFighter 读 front）
  const block = shot.win === 'duel' ? occluders(cam, shot.ids, st) : []
  for (const [id, a] of st.anims) a.front = block.includes(id)
}

function BattleCam({
  stage,
  fighters,
  portrait,
  reserve,
  reserveB,
}: {
  stage: Stage
  fighters: readonly Battle3DFighter[]
  portrait: boolean
  reserve: number
  reserveB: number
}) {
  const get = useThree((s) => s.get)
  const cs = useMemo<CamState>(
    () => ({
      key: '',
      at: -1,
      goal: { target: new THREE.Vector3(), dist: 10, az: 0, pitch: 1 },
      cur: null,
    }),
    [],
  )
  useFrame(() => {
    const { camera, controls } = get()
    const ctl = controls as unknown as { target: THREE.Vector3 } | null
    if (!ctl?.target) return
    driveCamera(
      cs,
      stage,
      fighters,
      camera as THREE.PerspectiveCamera,
      ctl,
      portrait,
      reserve,
      reserveB,
    )
  })
  return null
}

// ── 组装 ─────────────────────────────────────────────────────────────

export function Battle3D({
  fighters,
  events,
  index,
  onIndex,
  playing,
  speed,
  width,
  height,
  mood,
  quality,
  inside,
  portrait,
  clock,
  fluid = true,
  reserveRight = 0,
  reserveBottom = 0,
}: Props) {
  const toWorld = useMemo(
    () =>
      (x: number, y: number): [number, number] => [x + 0.5 - width / 2, y + 0.5 - height / 2],
    [width, height],
  )
  const stage = useMemo<Stage>(
    () => ({
      tl: emptyTimeline(),
      T: 0,
      wall: null,
      dt: 0,
      anims: new Map(),
      reported: [0],
      lastProp: 0,
      clock,
      toWorld,
    }),
    [clock, toWorld],
  )
  const gearOfId = useMemo(
    () => new Map(fighters.map((f) => [f.id, gearOf(f.weapon) as VrmGear])),
    // 武器只在开场定下流派外观（中途换武器不换装）
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  // 冲击帧只给重击和击杀，画面里只留交手两人（K4）
  useEffect(() => {
    const att = () => attackAt(stage.tl, stage.T)
    IMPACT_GATE.allow = () => {
      const a = att()
      // 只在时间表的命中时刻放（换上的投枪：出手动作自己的「命中」早于投枪飞到，不算）
      return !!a && (!!a.kill || !!a.heavy) && stage.T >= a.hit - 0.05
    }
    IMPACT_GATE.keep = (id) => {
      const a = att()
      return !a || id === a.id || id === a.target
    }
    return () => {
      IMPACT_GATE.allow = () => true
      IMPACT_GATE.keep = undefined
    }
  }, [stage])
  const camera: [number, number, number] = portrait ? [-14, 12, 0.1] : [-3, 16, 11]
  return (
    <SceneCanvas
      quality={quality}
      anime
      shadowSpan={20}
      fogRange={[70, 240]}
      fov={portrait ? 62 : 45}
      camera={camera}
      target={[0, 0, 0]}
      minDistance={2}
      maxDistance={90}
    >
      <Player
        stage={stage}
        fighters={fighters}
        events={events}
        index={index}
        onIndex={onIndex}
        playing={playing}
        speed={speed}
        gearOfId={gearOfId}
        toWorld={toWorld}
        inside={inside}
      />
      <mesh rotation-x={-Math.PI / 2} position-y={-0.05}>
        <circleGeometry args={[160, 48]} />
        <meshBasicMaterial color="#E2CB9E" />
      </mesh>
      <Arena inside={inside} mood={mood / 100} velariumFromAbove={false} />
      {fighters.map((f) => (
        <Fighter3D
          key={f.id}
          f={f}
          stage={stage}
          gear={gearOfId.get(f.id) ?? 'pugil'}
          fluid={fluid}
        />
      ))}
      <AimLine stage={stage} fighters={fighters} />
      <Projectile stage={stage} kind="javelin" />
      <Projectile stage={stage} kind="arrow" />
      <BattleCam
        stage={stage}
        fighters={fighters}
        portrait={portrait}
        reserve={reserveRight}
        reserveB={reserveBottom}
      />
    </SceneCanvas>
  )
}
