// 第 3 阶段：3D 战场。战斗页的沙场换成二次元底模 + 代码装备 + J 轮竞技场。
//
// 只做表现：读回放已经播到的事件和每个人的当前格子，把它们演成动作——
//   移动   位置补间（0.35 秒 ease-out），边走边转身
//   出手   attack-attempt：镜头先推到攻防两人，出手前 0.15 秒推到位，再出招（刀光、冲击帧、拟声字）
//   受击   damage：在这一招的命中时刻后仰、光圈白闪
//   倒下   death：往后倒在沙上，光圈变灰
// 镜头：平时框住所有活着的人（竖屏放在画面上方 60%，下面留给战报），出招时推近两人，收招后拉回。
//
// 不碰 store / services；战斗规则、格子、回放节奏都在上层。

import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'

import type { WeaponType } from '../../data/weapons'
import type { BattleEvent, Pos } from '../../models/Battle'
import type { Quality } from '../../store/graphics'
import { Arena } from '../arena/Arena'
import { ArenaFit, type FitWindow } from '../arena/ArenaFit'
import { clearShot, TEAM_BLUE, TEAM_RED } from '../arena/layout'
import { gearOf } from '../fighter/kit'
import { SceneCanvas } from '../SceneCanvas'
import { VRM_ATTACK, type VrmGear } from '../vrm/pose'
import { VrmFighter } from '../vrm/VrmFighter'

export interface Battle3DFighter {
  id: string
  side: 'blue' | 'red'
  weapon: WeaponType
  pos: Pos
  alive: boolean
}

interface Props {
  fighters: readonly Battle3DFighter[]
  /** 已播到的事件 */
  events: readonly BattleEvent[]
  width: number
  height: number
  /** 看台情绪 0-100 */
  mood: number
  quality: Quality
  /** 格子在不在可站区域（domain/combat/shape.ts 的 insideArena，上层传进来） */
  inside: (x: number, y: number) => boolean
  /** 竖屏：镜头从蓝方身后看，全景放在画面上方 60% */
  portrait: boolean
  /** 接管时钟（秒）：截图脚本逐帧拍 GIF 用；不给就用渲染时钟 */
  clock?: () => number
  /** 动作混合、呼吸、步伐（默认开；对比旧版时关） */
  fluid?: boolean
}

/** 男底模穿这四个流派，其余女底模（和 H2 验收过的七流派阵容一致） */
const MALE: VrmGear[] = ['murmillo', 'barbarian', 'hoplo', 'pugil']
const vrmUrl = (gear: VrmGear) =>
  `${import.meta.env.BASE_URL}models/${MALE.includes(gear) ? 'HairSample_Male' : 'AvatarSample_E'}.vrm`

/** 每个人的演出状态（只活在这里，不进 store） */
interface Anim {
  x: number
  z: number
  fromX: number
  fromZ: number
  toX: number
  toZ: number
  moveAt: number
  face: number
  /** 出招开始 / 受击 / 倒下的时刻（clock 秒）；很久以前 = 没有 */
  attackAt: number
  attackEnd: number
  attackTarget?: string
  hurtAt: number
  dieAt: number
  /** 走动：平滑后的速度 0..1、步伐相位 */
  speed: number
  phase: number
}
const LONG_AGO = -1e5
const MOVE_T = 0.42
/** 镜头推近用的时间、到位后离出手还剩多少 */
const PUSH_T = 0.35
const PUSH_LEAD = 0.15
const HOLD_AFTER = 0.3
const PULL_T = 0.45

const ease = (x: number) => {
  const t = Math.min(1, Math.max(0, x))
  return t * t * (3 - 2 * t)
}

/** 全景窗口：竖屏放上方 60%（下面是战报）；横屏让开顶上两排状态条 */
const WIDE_PORTRAIT: FitWindow = { x: [0.1, 0.9], y: [0.1, 0.6] }
const WIDE_LANDSCAPE: FitWindow = { x: [0.08, 0.92], y: [0.2, 0.92] }
/** 特写：两人占满上方 60% 区域的宽 */
const DUEL_PORTRAIT: FitWindow = { x: [0.06, 0.94], y: [0.1, 0.6] }
const DUEL_LANDSCAPE: FitWindow = { x: [0.25, 0.75], y: [0.2, 0.92] }

/** 俯角从 40° 往上试到 85°：人站得开、镜头退得远时自动更俯视，免得退到看台后面 */
const PITCHES = [40, 45, 50, 55, 60, 65, 70, 75, 80, 85].map((d) => (d * Math.PI) / 180)

/** 旁人 (ox, oz) 是不是挡在镜头和 (tx, tz) 这个人的胸口之间（离视线 0.5 米以内） */
function inLine(cam: THREE.Vector3, tx: number, tz: number, ox: number, oz: number) {
  const t = new THREE.Vector3(tx, 1.2, tz)
  const o = new THREE.Vector3(ox, 1.0, oz)
  const seg = t.clone().sub(cam)
  const k = o.clone().sub(cam).dot(seg) / seg.lengthSq()
  if (k <= 0 || k >= 0.92) return false
  return cam.clone().addScaledVector(seg, k).distanceTo(o) < 0.5
}

function boxAt(x: number, z: number) {
  return new THREE.Box3(
    new THREE.Vector3(x - 0.7, 0, z - 0.7),
    new THREE.Vector3(x + 0.7, 2, z + 0.7),
  )
}

/** 镜头和演出共用的一块可变状态（模块级函数改它，绕开 React 的不可变检查） */
interface Stage {
  anims: Map<string, Anim>
  seen: number
  /** 当前特写：攻防两人和时间窗 */
  focus?: { a: string; b: string; full: number; release: number }
  /** 每个受击者：最近一招的命中时刻 */
  hitAt: Map<string, number>
  /** 这一帧的时钟和帧间隔（秒；截图脚本可以接管时钟） */
  now: number
  dt: number
  clock?: () => number
}

function newAnim(x: number, z: number, face: number): Anim {
  return {
    x,
    z,
    fromX: x,
    fromZ: z,
    toX: x,
    toZ: z,
    moveAt: LONG_AGO,
    face,
    attackAt: LONG_AGO,
    attackEnd: LONG_AGO,
    hurtAt: LONG_AGO,
    dieAt: LONG_AGO,
    speed: 0,
    phase: 0,
  }
}

/** 新播到的事件 → 演出时刻 */
function consume(
  st: Stage,
  events: readonly BattleEvent[],
  gearOfId: Map<string, VrmGear>,
  now: number,
) {
  if (events.length < st.seen) {
    // 回放被重置（重看）：清掉所有演出
    st.seen = 0
    st.focus = undefined
    st.hitAt.clear()
    for (const a of st.anims.values()) {
      a.attackAt = a.attackEnd = a.hurtAt = a.dieAt = LONG_AGO
    }
  }
  for (let i = st.seen; i < events.length; i++) {
    const e = events[i]
    if (e.type === 'attack-attempt') {
      const a = st.anims.get(e.attackerId)
      const gear = gearOfId.get(e.attackerId)
      if (!a || !gear) continue
      const spec = VRM_ATTACK[gear]
      // 镜头先推（PUSH_T），推到位后 PUSH_LEAD 秒正好出手
      const strike = spec.strikeFrom * spec.dur
      const start = now + Math.max(0, PUSH_T + PUSH_LEAD - strike)
      a.attackAt = start
      a.attackEnd = start + spec.dur
      a.attackTarget = e.targetId
      st.hitAt.set(e.targetId, start + spec.hit * spec.dur)
      st.focus = {
        a: e.attackerId,
        b: e.targetId,
        full: start + strike - PUSH_LEAD,
        release: start + spec.dur + HOLD_AFTER,
      }
    } else if (e.type === 'damage') {
      const t = st.anims.get(e.targetId)
      if (t) t.hurtAt = Math.max(now, st.hitAt.get(e.targetId) ?? now)
    } else if (e.type === 'death') {
      const t = st.anims.get(e.fighterId)
      if (t) t.dieAt = Math.max(now, (st.hitAt.get(e.fighterId) ?? now) + 0.25)
    }
  }
  st.seen = events.length
}

/** 每帧：位置补间、朝向 */
function step(
  st: Stage,
  fighters: readonly Battle3DFighter[],
  toWorld: (p: Pos) => [number, number],
  now: number,
  dt: number,
) {
  for (const f of fighters) {
    const [tx, tz] = toWorld(f.pos)
    let a = st.anims.get(f.id)
    if (!a) {
      a = newAnim(tx, tz, f.side === 'blue' ? Math.PI / 2 : -Math.PI / 2)
      st.anims.set(f.id, a)
    }
    if (tx !== a.toX || tz !== a.toZ) {
      a.fromX = a.x
      a.fromZ = a.z
      a.toX = tx
      a.toZ = tz
      a.moveAt = now
    }
    // 位置：一步一格用 ease-in-out（起步有加速、落脚有减速，不再像滑过去）
    const k = ease((now - a.moveAt) / MOVE_T)
    const px = a.x
    const pz = a.z
    a.x = a.fromX + (a.toX - a.fromX) * k
    a.z = a.fromZ + (a.toZ - a.fromZ) * k
    const d = Math.hypot(a.x - px, a.z - pz)
    // 步伐：一个完整步伐周期约 1.1 米；速度按 4 米/秒算满，平滑一下免得一顿一顿
    a.phase += (d / 1.1) * Math.PI * 2
    const sp = Math.min(1, d / Math.max(1e-3, dt) / 4)
    a.speed += (sp - a.speed) * Math.min(1, dt * 12)
    // 朝向：出招时对着目标；走动时对着去的方向；否则对着最近的活着的对手
    let want: number | undefined
    const target = a.attackTarget ? st.anims.get(a.attackTarget) : undefined
    if (target && now < a.attackEnd + 0.2) want = Math.atan2(target.x - a.x, target.z - a.z)
    else if (k < 1) want = Math.atan2(a.toX - a.fromX, a.toZ - a.fromZ)
    else {
      let best = Infinity
      for (const o of fighters) {
        if (o.side === f.side || !o.alive) continue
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
      a.face += d * Math.min(1, dt * 10)
    }
  }
}

function focusWeight(st: Stage, now: number) {
  const f = st.focus
  if (!f) return 0
  if (now < f.release) return ease((now - (f.full - PUSH_T)) / PUSH_T)
  return 1 - ease((now - f.release) / PULL_T)
}

/** 第一个子节点：先吃事件、算位置，后面的人和镜头读这一帧的结果 */
function Director({
  stage,
  fighters,
  events,
  gearOfId,
  toWorld,
}: {
  stage: Stage
  fighters: readonly Battle3DFighter[]
  events: readonly BattleEvent[]
  gearOfId: Map<string, VrmGear>
  toWorld: (p: Pos) => [number, number]
}) {
  useFrame(() => {
    const { now, dt } = stage
    consume(stage, events, gearOfId, now)
    step(stage, fighters, toWorld, now, dt)
  })
  return null
}

/**
 * 倒下的角度（弧度）：先膝软下沉、身体晃一下（0~0.18 秒），然后像被重力拽着加速往后倒，
 * 砸地后弹起一点再落定。
 */
function fallAngle(t: number) {
  const FLAT = Math.PI / 2 - 0.08
  if (t <= 0) return 0
  if (t < 0.18) return -0.08 * Math.sin((t / 0.18) * Math.PI)
  const u = (t - 0.18) / 0.42
  if (u < 1) return FLAT * u * u
  // 砸地后的回弹：0.25 秒内弹起约 12° 再落下
  const b = (t - 0.6) / 0.25
  return b < 1 ? FLAT - 0.2 * Math.sin(b * Math.PI) * (1 - b * 0.5) : FLAT
}

/** 摆一个人：位置、朝向、倒下 */
function placeFighter(g: THREE.Group, fall: THREE.Group, a: Anim, now: number) {
  g.position.set(a.x, 0, a.z)
  g.rotation.y = a.face
  if (a.dieAt < 0) {
    fall.rotation.set(0, 0, 0)
    fall.position.y = 0
    return
  }
  const t = now - a.dieAt
  const ang = fallAngle(t)
  fall.rotation.x = -ang
  // 倒的时候身体顺势拧一点
  fall.rotation.z = Math.min(1, Math.max(0, t - 0.18) / 0.42) * 0.25
  // 膝软：先往下沉 0.15 米；躺平后抬 0.12 米不插进沙里
  const sink = t < 0.18 ? -0.15 * Math.sin((t / 0.36) * Math.PI) : 0
  fall.position.y = sink + (ang / (Math.PI / 2)) * 0.12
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
  const fall = useRef<THREE.Group>(null)
  const anim = () => stage.anims.get(f.id)
  // 出招 / 受击：一次性的「循环」——周期很长，开始时刻存在 Anim 里
  const attack = useMemo(
    () => ({
      cycle: 1e6,
      impact: true,
      push: false,
      time: () => stage.now - (stage.anims.get(f.id)?.attackAt ?? LONG_AGO),
    }),
    [stage, f.id],
  )
  const hurt = useMemo(
    () => ({
      cycle: 1e6,
      at: 0,
      time: () => stage.now - (stage.anims.get(f.id)?.hurtAt ?? LONG_AGO),
    }),
    [stage, f.id],
  )
  const now = useMemo(() => () => stage.now, [stage])
  const motion = useMemo(
    () => () => {
      const a = stage.anims.get(f.id)
      return { speed: a?.speed ?? 0, phase: a?.phase ?? 0 }
    },
    [stage, f.id],
  )
  useFrame(() => {
    const a = anim()
    if (a && g.current && fall.current) placeFighter(g.current, fall.current, a, stage.now)
  })
  return (
    <group ref={g}>
      <group ref={fall}>
        <VrmFighter
          instance={f.id}
          gear={gear}
          url={vrmUrl(gear)}
          team={f.side === 'blue' ? TEAM_BLUE : TEAM_RED}
          attack={attack}
          hurt={hurt}
          halo={f.alive}
          fluid={fluid}
          motion={fluid ? motion : undefined}
          time={now}
        />
      </group>
      {!f.alive && (
        <mesh rotation-x={-Math.PI / 2} position-y={0.012}>
          <circleGeometry args={[0.42, 32]} />
          <meshBasicMaterial color="#8C8C8C" transparent opacity={0.35} depthWrite={false} />
        </mesh>
      )}
    </group>
  )
}

function Camera({
  stage,
  fighters,
  portrait,
}: {
  stage: Stage
  fighters: readonly Battle3DFighter[]
  portrait: boolean
}) {
  const boxes = () =>
    fighters
      .filter((f) => f.alive)
      .flatMap((f) => {
        const a = stage.anims.get(f.id)
        return a ? [boxAt(a.x, a.z)] : []
      })
  const focus = () => {
    const f = stage.focus
    if (!f) return null
    const a = stage.anims.get(f.a)
    const b = stage.anims.get(f.b)
    if (!a || !b) return null
    // 用 clock 时间：Director 已经在这一帧更新过
    const others = fighters.filter((o) => o.alive && o.id !== f.a && o.id !== f.b)
    return {
      boxes: [boxAt(a.x, a.z), boxAt(b.x, b.z)],
      w: focusWeight(stage, stage.now),
      blocked: (cam: THREE.Vector3) =>
        others.some((o) => {
          const c = stage.anims.get(o.id)
          return !!c && (inLine(cam, a.x, a.z, c.x, c.z) || inLine(cam, b.x, b.z, c.x, c.z))
        }),
    }
  }
  return (
    <ArenaFit
      boxes={boxes}
      focus={focus}
      frame={portrait ? WIDE_PORTRAIT : WIDE_LANDSCAPE}
      duel={portrait ? DUEL_PORTRAIT : DUEL_LANDSCAPE}
      pitches={PITCHES}
      allowed={clearShot}
    />
  )
}

/** 记下这一帧的时钟（Camera 的 focus() 在 ArenaFit 的 useFrame 里调用） */
function Clock({ stage }: { stage: Stage }) {
  useFrame(({ clock }) => tick(stage, stage.clock ? stage.clock() : clock.elapsedTime))
  return null
}
function tick(stage: Stage, now: number) {
  stage.dt = Math.max(0, Math.min(0.1, now - stage.now))
  stage.now = now
}

export function Battle3D({
  fighters,
  events,
  width,
  height,
  mood,
  quality,
  inside,
  portrait,
  clock,
  fluid = true,
}: Props) {
  const stage = useMemo<Stage>(
    () => ({ anims: new Map(), seen: 0, hitAt: new Map(), now: 0, dt: 0, clock }),
    [clock],
  )
  const gearOfId = useMemo(
    () => new Map(fighters.map((f) => [f.id, gearOf(f.weapon) as VrmGear])),
    // 武器只在开场定下流派外观（中途换武器不换装）
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  const toWorld = useMemo(
    () =>
      (p: Pos): [number, number] => [p[0] + 0.5 - width / 2, p[1] + 0.5 - height / 2],
    [width, height],
  )
  // 竖屏从蓝方身后看（场地长轴对着屏幕的高），横屏从看台一侧斜看
  const camera: [number, number, number] = portrait ? [-14, 12, 0.1] : [-3, 16, 11]
  return (
    <SceneCanvas
      quality={quality}
      anime
      shadowSpan={20}
      fogRange={[70, 240]}
      fov={portrait ? 72 : 45}
      camera={camera}
      target={[0, 0, 0]}
      minDistance={2}
      maxDistance={90}
    >
      <Clock stage={stage} />
      <Director
        stage={stage}
        fighters={fighters}
        events={events}
        gearOfId={gearOfId}
        toWorld={toWorld}
      />
      {/* 场外的地：远处镜头看得到墙外 */}
      <mesh rotation-x={-Math.PI / 2} position-y={-0.05}>
        <circleGeometry args={[160, 48]} />
        <meshBasicMaterial color="#E2CB9E" />
      </mesh>
      <Arena inside={inside} mood={mood / 100} />
      {fighters.map((f) => (
        <Fighter3D
          key={f.id}
          f={f}
          stage={stage}
          gear={gearOfId.get(f.id) ?? 'pugil'}
          fluid={fluid}
        />
      ))}
      <Camera stage={stage} fighters={fighters} portrait={portrait} />
    </SceneCanvas>
  )
}
