// 战斗特效：命中火花、落地尘土、刀光拖尾、命中镜头震动。
//
// 都是少量粒子 + 公告板，纹理用 canvas 现画，不加载任何文件。
// 火花和尘土是「事件之后过了多少秒」的纯函数：同一时刻永远画成同一个样子，
// 逐帧截图、回放、直播看到的一模一样。只有刀光拖尾要记最近几帧的刃尖位置。

import { createPortal, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'

import type { WeaponType } from '../data/weapons'
import type { Rig } from './fighter/rig'
import { STRIKE, type PoseState } from './fighter/pose'
import { EXTRA_HEADS, LIVE_RIGS } from './stage'
import { SILHOUETTE } from './toon'

/** 0~1 的确定性伪随机（同一个 i 永远同一个数） */
function rand(i: number): number {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

type Age = (elapsed: number) => number | null

// ── 火花：金属对金属，一把细长的亮线往外炸开、受重力往下掉 ──

const SPARK_N = 24
const SPARK_LIFE = 0.38

export function Sparks({ age, at }: { age: Age; at: [number, number, number] }) {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARK_N * 6), 3))
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(SPARK_N * 6), 3))
    return g
  }, [])
  const dirs = useMemo(
    () =>
      Array.from({ length: SPARK_N }, (_, i) => {
        const th = rand(i) * Math.PI * 2
        const up = rand(i + 50) * 0.9 - 0.2
        const sp = 2.2 + rand(i + 99) * 2.6
        return new THREE.Vector3(Math.cos(th), up, Math.sin(th)).normalize().multiplyScalar(sp)
      }),
    [],
  )
  const ref = useRef<THREE.LineSegments>(null)
  useFrame(({ clock }) => {
    const a = age(clock.elapsedTime)
    const line = ref.current
    if (!line) return
    line.visible = a !== null && a >= 0 && a < SPARK_LIFE
    if (!line.visible || a === null) return
    const pos = line.geometry.attributes.position as THREE.BufferAttribute
    const col = line.geometry.attributes.color as THREE.BufferAttribute
    const k = 1 - a / SPARK_LIFE
    for (let i = 0; i < SPARK_N; i++) {
      const v = dirs[i]
      const head = (t: number) => [at[0] + v.x * t, at[1] + v.y * t - 4.9 * t * t, at[2] + v.z * t]
      const h = head(a)
      const tail = head(Math.max(0, a - 0.035))
      pos.setXYZ(i * 2, h[0], h[1], h[2])
      pos.setXYZ(i * 2 + 1, tail[0], tail[1], tail[2])
      // 加法混合：颜色淡到黑 = 淡出
      col.setXYZ(i * 2, 1.6 * k, 1.1 * k, 0.4 * k)
      col.setXYZ(i * 2 + 1, 0.6 * k, 0.25 * k, 0.05 * k)
    }
    pos.needsUpdate = true
    col.needsUpdate = true
  })
  return (
    <lineSegments ref={ref} geometry={geo} frustumCulled={false} renderOrder={5}>
      <lineBasicMaterial
        vertexColors
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        transparent
      />
    </lineSegments>
  )
}

// ── 尘土：一圈软软的沙色烟团往外扩、往上飘，慢慢淡掉 ──

let dustTex: THREE.CanvasTexture | null = null
function dustTexture(): THREE.CanvasTexture {
  if (dustTex) return dustTex
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(226,199,154,0.9)')
  grad.addColorStop(0.55, 'rgba(210,176,124,0.45)')
  grad.addColorStop(1, 'rgba(200,170,120,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  dustTex = new THREE.CanvasTexture(c)
  dustTex.colorSpace = THREE.SRGBColorSpace
  return dustTex
}

export function Dust({
  age,
  at,
  count = 10,
  radius = 0.9,
  life = 0.9,
  size = 0.55,
}: {
  age: Age
  at: [number, number, number]
  count?: number
  radius?: number
  life?: number
  size?: number
}) {
  const group = useRef<THREE.Group>(null)
  const sprites = useMemo(
    () =>
      Array.from({ length: count }, () => {
        const m = new THREE.SpriteMaterial({
          map: dustTexture(),
          transparent: true,
          depthWrite: false,
          color: '#e6cfa4',
        })
        return new THREE.Sprite(m)
      }),
    [count],
  )
  useFrame(({ clock }) => {
    const a = age(clock.elapsedTime)
    const g = group.current
    if (!g) return
    g.visible = a !== null && a >= 0 && a < life
    if (!g.visible || a === null) return
    const k = a / life
    const out = 1 - Math.pow(1 - k, 3)
    sprites.forEach((sp, i) => {
      const th = (i / count) * Math.PI * 2 + rand(i) * 0.5
      const r = radius * out * (0.7 + rand(i + 7) * 0.5)
      sp.position.set(
        at[0] + Math.cos(th) * r,
        at[1] + 0.12 + out * 0.35 * rand(i + 3),
        at[2] + Math.sin(th) * r,
      )
      const sc = size * (0.6 + out * 0.9) * (0.8 + rand(i + 11) * 0.4)
      sp.scale.set(sc, sc, sc)
      ;(sp.material as THREE.SpriteMaterial).opacity = 0.85 * (1 - k) * Math.min(1, a / 0.05)
    })
  })
  return (
    <group ref={group} renderOrder={4}>
      {sprites.map((sp, i) => (
        <primitive key={i} object={sp} />
      ))}
    </group>
  )
}

// ── 命中镜头震动：整个场景一起抖 0.1 秒、2~3cm（比动相机稳：不和轨道控制抢） ──

export function Shake({
  amount,
  children,
}: {
  amount: (elapsed: number) => number
  children: ReactNode
}) {
  const ref = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    const g = ref.current
    if (!g) return
    const a = amount(clock.elapsedTime)
    const t = clock.elapsedTime * 60
    g.position.set(
      a * (rand(Math.floor(t)) - 0.5) * 2,
      a * (rand(Math.floor(t) + 33) - 0.5) * 2,
      a * (rand(Math.floor(t) + 71) - 0.5) * 2,
    )
  })
  return <group ref={ref}>{children}</group>
}

// ══ 出手的一整套特效（E4）═══════════════════════════════════════════════
//
//   蓄力   —— （姿势自己定住 2~3 帧）
//   出手   —— 刀光：宽月牙，最宽处约人高 1/3，外缘阵营色、内芯白，边缘利落；
//             速度线：刃尖身后 10 道墨色尖刺
//   命中   —— 冲击帧：白底 + 所有人压成墨色剪影 + 放射集中线（1 帧），下一帧恢复；
//             顿帧（姿势定住约 70ms）+ 推镜；火花；
//             拟声字（轰 / 锵 / 咚 / 嗖）：屏高 1/5，放在命中点外侧、朝出手方向，躲开所有人的脸
//   收招   —— 刀光 3~4 帧内收掉
//
// 时间全部按姿势的进度 actionT × 招式时长 dur 算，不读墙钟：逐帧截图、慢放、回放都一样。

/** 每个流派命中时的拟声字 */
const ONOMATOPOEIA: Record<WeaponType, string> = {
  Double: '轰',
  Shield: '锵',
  Single: '锵',
  Long: '锵',
  BareHand: '咚',
  Spire: '嗖',
  Arrow: '嗖',
}

const INK = new THREE.Color('#1A1420')
const TRAIL_MAX = 24
const SMOOTH = 28
const RIBBON_FADE = 0.06
const SPEED_N = 10

const COL_VERT = /* glsl */ `
attribute vec4 aCol;
varying vec4 vCol;
void main() {
  vCol = aCol;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`
const COL_FRAG = /* glsl */ `
varying vec4 vCol;
void main() {
  gl_FragColor = vCol;
}
`
function colMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: COL_VERT,
    fragmentShader: COL_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  })
}

interface FxProps {
  rig: Rig
  pose: () => PoseState | null
  /** 整个招式多少秒（actionT 0→1 的实际时长） */
  dur: number
  team: string
  /** 这个斗士的命中要不要触发冲击帧和推镜（同屏好几个人时只让一个人管） */
  impact?: boolean
}

/** 命中点：刃的中段（弓 = 弓身） */
function strikePoint(rig: Rig, out: THREE.Vector3): THREE.Vector3 {
  rig.root.updateMatrixWorld(true)
  if (rig.tip) {
    const grip = new THREE.Vector3().setFromMatrixPosition(rig.tip.parent!.matrixWorld)
    return out.setFromMatrixPosition(rig.tip.matrixWorld).lerp(grip, 0.45)
  }
  if (rig.held) return out.setFromMatrixPosition(rig.held.matrixWorld)
  return out.setFromMatrixPosition(rig.armR.end.matrixWorld)
}

interface Sample {
  t: number
  tip: THREE.Vector3
  /** 刃的方向（握把 → 刃尖），单位向量 */
  dir: THREE.Vector3
}

export function AttackFx({ rig, pose, dur, team, impact = false }: FxProps) {
  const teamCol = useMemo(() => new THREE.Color(team), [team])
  // ── 月牙刀光：沿轨迹 SMOOTH 个截面，每个截面 4 个顶点（外缘 → 白芯 → 白芯 → 内缘） ──
  const ribbon = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SMOOTH * 4 * 3), 3))
    g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(SMOOTH * 4 * 4), 4))
    const idx: number[] = []
    for (let i = 0; i < SMOOTH - 1; i++) {
      for (let j = 0; j < 3; j++) {
        const a = i * 4 + j
        idx.push(a, a + 1, a + 4, a + 1, a + 5, a + 4)
      }
    }
    g.setIndex(idx)
    return g
  }, [])
  const speed = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPEED_N * 3 * 3), 3))
    g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(SPEED_N * 3 * 4), 4))
    return g
  }, [])
  const ribbonMat = useMemo(() => colMaterial(), [])
  const speedMat = useMemo(() => colMaterial(), [])
  useEffect(
    () => () => {
      ribbonMat.dispose()
      speedMat.dispose()
      ribbon.dispose()
      speed.dispose()
    },
    [ribbonMat, speedMat, ribbon, speed],
  )
  const hist = useRef<Sample[]>([])
  const hitPos = useRef(new THREE.Vector3())
  const ribbonRef = useRef<THREE.Mesh>(null)
  const speedRef = useRef<THREE.Mesh>(null)
  const sparkAge = useRef<number | null>(null)
  const sparkAt = useRef<[number, number, number]>([0, 0, 0])
  const word = useRef<WordHandle>({ age: null, at: new THREE.Vector3(), from: new THREE.Vector3() })

  useFrame(({ camera }) => {
    const s = pose()
    const rm = ribbonRef.current
    const sm = speedRef.current
    if (!s || !rm || !sm) return
    const acting = s.action !== 'none' && s.actionT >= 0 && s.actionT <= 1
    const at = s.actionT
    const tSec = at * dur
    const h = hist.current
    if (h.length && (tSec < h[h.length - 1].t || !acting)) h.length = 0
    const H = rig.root.scale.y * 1.85 // 人高（米）

    // 采样刃尖：蓄力结束 → 带过头
    const slashes = rig.weapon !== 'Arrow' && rig.weapon !== 'Spire'
    const on = acting && slashes && at >= STRIKE.windup - 0.01 && at <= STRIKE.overshoot
    if (on && rig.tip) {
      rig.root.updateMatrixWorld(true)
      const tip = new THREE.Vector3().setFromMatrixPosition(rig.tip.matrixWorld)
      const grip = new THREE.Vector3().setFromMatrixPosition(rig.tip.parent!.matrixWorld)
      const dir = tip.clone().sub(grip).normalize()
      if (!h.length || tSec > h[h.length - 1].t + 1e-4) h.push({ t: tSec, tip, dir })
      while (h.length > TRAIL_MAX) h.shift()
    }
    const frozen = at >= STRIKE.hit && at <= STRIKE.hitstopEnd
    // 最后一个采样之后 RIBBON_FADE 秒（约 3~4 帧）收掉；顿帧里不算时间
    const lastT = h.length ? h[h.length - 1].t : 0
    const since = frozen ? 0 : tSec - lastT
    const alive = h.length >= 2 && since < RIBBON_FADE
    rm.visible = alive
    if (alive) {
      const fade = 1 - since / RIBBON_FADE
      const curve = new THREE.CatmullRomCurve3(h.map((e) => e.tip))
      const pos = rm.geometry.attributes.position as THREE.BufferAttribute
      const col = rm.geometry.attributes.aCol as THREE.BufferAttribute
      // 拳头没有刃：刀光窄成一道拳风，不然一整片白会糊住自己的脸
      const W = rig.weapon === 'BareHand' ? H / 12 : H / 3
      const p = new THREE.Vector3()
      const d = new THREE.Vector3()
      for (let i = 0; i < SMOOTH; i++) {
        const u = i / (SMOOTH - 1)
        curve.getPoint(u, p)
        // 刃的方向在相邻两个采样之间插值
        const f = u * (h.length - 1)
        const i0 = Math.floor(f)
        const i1 = Math.min(h.length - 1, i0 + 1)
        d.copy(h[i0].dir)
          .lerp(h[i1].dir, f - i0)
          .normalize()
        // 月牙：两头尖、偏新的一头最宽
        const w = W * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.75)), 0.9)
        const outer = p.clone().addScaledVector(d, 0.04)
        const core1 = p.clone().addScaledVector(d, -w * 0.22)
        const core2 = p.clone().addScaledVector(d, -w * 0.62)
        const inner = p.clone().addScaledVector(d, -w)
        const pts = [outer, core1, core2, inner]
        for (let j = 0; j < 4; j++) pos.setXYZ(i * 4 + j, pts[j].x, pts[j].y, pts[j].z)
        const a = fade * (u < 0.08 ? u / 0.08 : 1)
        col.setXYZW(i * 4, teamCol.r, teamCol.g, teamCol.b, a)
        col.setXYZW(i * 4 + 1, 1, 1, 1, a)
        col.setXYZW(i * 4 + 2, 1, 1, 1, a)
        col.setXYZW(i * 4 + 3, teamCol.r, teamCol.g, teamCol.b, a * 0.9)
      }
      pos.needsUpdate = true
      col.needsUpdate = true
    }

    // 速度线：出手那一段，刃尖身后 10 道墨色尖刺（头粗尾尖），沿最近的运动方向往后拉
    const fast = acting && at >= STRIKE.windup && at < STRIKE.hitstopEnd && h.length >= 2
    sm.visible = fast
    if (fast) {
      const last = h[h.length - 1]
      const prev = h[Math.max(0, h.length - 4)]
      const dir = last.tip.clone().sub(prev.tip)
      const len = dir.length()
      if (len > 1e-4) {
        dir.divideScalar(len)
        const view = camera.position.clone().sub(last.tip).normalize()
        const side = dir.clone().cross(view).normalize()
        const up = dir.clone().cross(side).normalize()
        const pos = sm.geometry.attributes.position as THREE.BufferAttribute
        const col = sm.geometry.attributes.aCol as THREE.BufferAttribute
        for (let i = 0; i < SPEED_N; i++) {
          const o = side
            .clone()
            .multiplyScalar((rand(i + 3) - 0.5) * H * 0.55)
            .addScaledVector(up, (rand(i + 17) - 0.5) * H * 0.2)
          const head = last.tip
            .clone()
            .add(o)
            .addScaledVector(dir, -0.08 - rand(i + 5) * 0.25)
          const tail = head.clone().addScaledVector(dir, -(0.6 + rand(i + 9) * 0.7) * H * 0.5)
          const w = H * (0.008 + rand(i + 21) * 0.008)
          const a = head.clone().addScaledVector(side, w)
          const b = head.clone().addScaledVector(side, -w)
          pos.setXYZ(i * 3, a.x, a.y, a.z)
          pos.setXYZ(i * 3 + 1, b.x, b.y, b.z)
          pos.setXYZ(i * 3 + 2, tail.x, tail.y, tail.z)
          col.setXYZW(i * 3, INK.r, INK.g, INK.b, 0.9)
          col.setXYZW(i * 3 + 1, INK.r, INK.g, INK.b, 0.9)
          col.setXYZW(i * 3 + 2, INK.r, INK.g, INK.b, 0.0)
        }
        pos.needsUpdate = true
        col.needsUpdate = true
      } else sm.visible = false
    }

    // 命中：顿帧里记下命中点（姿势定住，刃尖就在那里）
    if (acting && at >= STRIKE.hit && at <= STRIKE.hitstopEnd) strikePoint(rig, hitPos.current)
    const hitAge = acting && at >= STRIKE.hit ? tSec - STRIKE.hit * dur : null
    if (hitAge !== null && at > STRIKE.hitstopEnd && hitPos.current.lengthSq() === 0)
      strikePoint(rig, hitPos.current)
    sparkAge.current = hitAge
    sparkAt.current = hitPos.current.toArray() as [number, number, number]
    word.current.age = hitAge
    word.current.at.copy(hitPos.current)
    rig.spine.getWorldPosition(word.current.from)
  })

  return (
    <>
      <mesh
        ref={ribbonRef}
        geometry={ribbon}
        material={ribbonMat}
        frustumCulled={false}
        renderOrder={6}
      />
      <mesh
        ref={speedRef}
        geometry={speed}
        material={speedMat}
        frustumCulled={false}
        renderOrder={6}
      />
      {rig.weapon !== 'Arrow' && rig.weapon !== 'Spire' && (
        <SparksAt age={() => sparkAge.current} at={() => sparkAt.current} />
      )}
      <Onomatopoeia handle={word} text={ONOMATOPOEIA[rig.weapon]} team={team} />
      {impact && <ImpactFrame age={() => word.current.age} />}
      {impact && <CameraPush age={() => word.current.age} />}
    </>
  )
}

/** Sparks 的命中点是会变的（每一招刃尖落点不同）：包一层，每帧读最新的 */
export function SparksAt({
  age,
  at,
}: {
  age: () => number | null
  at: () => [number, number, number]
}) {
  const group = useRef<THREE.Group>(null)
  useFrame(() => {
    const g = group.current
    if (g) g.position.set(...at())
  })
  return (
    <group ref={group}>
      <Sparks age={() => age()} at={[0, 0, 0]} />
    </group>
  )
}

// ── 拟声字 ──────────────────────────────────────────────────────────────

export interface WordHandle {
  age: number | null
  /** 命中点（世界坐标） */
  at: THREE.Vector3
  /** 出手的人的胸口：命中点在它的哪一侧，字就往哪一侧放 */
  from: THREE.Vector3
}

const wordTex = new Map<string, THREE.CanvasTexture>()
/**
 * 一个字的贴图：错位的墨色投影 → 墨色粗描边 → 白描边 → 亮黄到橙的竖向渐变 + 一道斜高光。
 * 字形用系统黑体最粗一档，描法是原创的，不仿任何作品。字占贴图约 62%。
 */
function wordTexture(text: string, team: string): THREE.CanvasTexture {
  const key = `${text}|${team}`
  const hit = wordTex.get(key)
  if (hit) return hit
  const S = 512
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')!
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = `900 ${S * 0.6}px "Noto Sans SC","PingFang SC","Microsoft YaHei","WenQuanYi Zen Hei",sans-serif`
  g.lineJoin = 'round'
  const x = S * 0.47
  const y = S * 0.48
  // 错位投影（右下）
  g.fillStyle = '#1A1420'
  g.strokeStyle = '#1A1420'
  g.lineWidth = S * 0.1
  g.strokeText(text, x + S * 0.05, y + S * 0.05)
  g.fillText(text, x + S * 0.05, y + S * 0.05)
  // 墨色粗描边
  g.lineWidth = S * 0.1
  g.strokeText(text, x, y)
  // 白描边
  g.strokeStyle = '#FFFFFF'
  g.lineWidth = S * 0.05
  g.strokeText(text, x, y)
  // 阵营色细边贴着字
  g.strokeStyle = team
  g.lineWidth = S * 0.018
  g.strokeText(text, x, y)
  const grad = g.createLinearGradient(0, y - S * 0.3, 0, y + S * 0.3)
  grad.addColorStop(0, '#FFFFFF')
  grad.addColorStop(0.4, '#FFF06A')
  grad.addColorStop(1, '#FF9F1C')
  g.fillStyle = grad
  g.fillText(text, x, y)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  wordTex.set(key, t)
  return t
}

/** 正显示着的字（屏幕上的中心、半高），新字要躲开 */
const WORDS_ON = new Map<object, { c: THREE.Vector2; half: number }>()

const WORD_LIFE = 0.42
const WORD_OUT = 0.12
/** 字高占屏高 */
const WORD_SCREEN = 0.2
/** 字在贴图里的占比 */
const WORD_FILL = 0.62

export function Onomatopoeia({
  handle,
  text,
  team,
}: {
  handle: React.RefObject<WordHandle>
  text: string
  team: string
}) {
  const ref = useRef<THREE.Mesh>(null)
  const geo = useMemo(() => new THREE.PlaneGeometry(1, 1), [])
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: wordTexture(text, team),
        transparent: true,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
        fog: false,
      }),
    [text, team],
  )
  useEffect(() => () => mat.dispose(), [mat])
  useEffect(
    () => () => {
      WORDS_ON.delete(handle)
    },
    [handle],
  )
  // 落点只在一招里算一次（之后只做小漂移），不然字会跟着刃尖乱跳
  const placed = useRef<{ ndc: THREE.Vector2; z: number; dir: THREE.Vector2 } | null>(null)
  useFrame(({ camera, size }) => {
    const m = ref.current
    const h = handle.current
    if (!m || !h) return
    const a = h.age
    m.visible = a !== null && a >= 0 && a < WORD_LIFE + WORD_OUT
    if (!m.visible || a === null) {
      placed.current = null
      WORDS_ON.delete(handle)
      return
    }
    const cam = camera as THREE.PerspectiveCamera
    const aspect = size.width / size.height
    // 字在屏幕上的半高（NDC 单位，屏高 = 2）
    const half = WORD_SCREEN
    if (!placed.current) {
      const hit = h.at.clone().project(cam)
      const src = h.from.clone().project(cam)
      // 出手方向（屏幕上从胸口指向命中点）；退化时往上
      const dir = new THREE.Vector2((hit.x - src.x) * aspect, hit.y - src.y)
      if (dir.lengthSq() < 1e-6) dir.set(0, 1)
      dir.normalize()
      // 放在命中点外侧：中心离命中点 1.1 个字宽
      const c = new THREE.Vector2(hit.x * aspect, hit.y).addScaledVector(dir, half * 0.9)
      // 躲脸：所有人的头（屏幕上半径约 0.9 个头高）不许被字盖住
      const faces: THREE.Vector2[] = []
      for (const r of LIVE_RIGS) {
        const hp = new THREE.Vector3()
        r.head.getWorldPosition(hp)
        const top = hp.clone().add(new THREE.Vector3(0, 0.12 * r.root.scale.y, 0))
        const p = hp.project(cam)
        const q = top.project(cam)
        if (p.z > 1) continue
        faces.push(new THREE.Vector2(p.x * aspect, p.y))
        faces.push(new THREE.Vector2(Math.abs(q.y - p.y) * 2.1, 0))
      }
      for (const hd of EXTRA_HEADS) {
        const hp = hd.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.07, 0))
        const top = hp.clone().add(new THREE.Vector3(0, 0.13, 0))
        const p = hp.project(cam)
        const q = top.project(cam)
        if (p.z > 1) continue
        faces.push(new THREE.Vector2(p.x * aspect, p.y))
        faces.push(new THREE.Vector2(Math.abs(q.y - p.y) * 1.6, 0))
      }
      // 别的正显示着的字也当障碍（同屏几个人先后出手时字不叠在一起）
      for (const [o, w] of WORDS_ON)
        if (o !== handle) {
          faces.push(w.c)
          faces.push(new THREE.Vector2(w.half * 0.95, 0))
        }
      // 不出画：字形（含描边、投影）约 1.13 个半高，弹到 120%、斜 13° 后约 1.5 个；
      // 再留 5% 画面边距、漂移 0.06 和推镜 6% 的余量
      // 命中点本身也不许被字盖住（受击火花要露出来）
      faces.push(new THREE.Vector2(hit.x * aspect, hit.y))
      faces.push(new THREE.Vector2(0.08, 0))
      const edgeX = half * 1.5 + 0.06 + aspect * 0.16
      const edgeY = half * 1.5 + 0.06 + 0.16
      const clampC = (v: THREE.Vector2) => {
        v.x = THREE.MathUtils.clamp(v.x, -aspect + edgeX, aspect - edgeX)
        v.y = THREE.MathUtils.clamp(v.y, -1 + edgeY, 1 - edgeY)
        return v
      }
      const overlap = (v: THREE.Vector2) => {
        let worst = 0
        for (let k = 0; k < faces.length; k += 2)
          worst = Math.max(worst, half * 0.95 + faces[k + 1].x - v.distanceTo(faces[k]))
        return worst
      }
      // 候选：出手方向外侧，然后逐步往斜上 / 正上挪；取第一个不压脸的，都压就取压得最少的
      const hit2 = new THREE.Vector2(hit.x * aspect, hit.y)
      const cands: THREE.Vector2[] = [clampC(c.clone())]
      // 离命中点最多约一个人宽（K2：字跑到空沙地上就看不出打在哪）
      for (const k of [0.9, 1.2, 1.5])
        for (const sx of [Math.sign(dir.x) || 1, 0, -(Math.sign(dir.x) || 1)])
          cands.push(clampC(hit2.clone().add(new THREE.Vector2(sx * half * 0.9, half * k))))
      let best = cands[0]
      let bestO = Infinity
      for (const v of cands) {
        const o = overlap(v)
        if (o <= 0) {
          best = v
          break
        }
        if (o < bestO) {
          bestO = o
          best = v
        }
      }
      c.copy(best)
      WORDS_ON.set(handle, { c: c.clone(), half })
      placed.current = { ndc: new THREE.Vector2(c.x / aspect, c.y), z: hit.z, dir }
    }
    const P = placed.current
    // 小漂移：沿出手方向慢慢飘 3% 屏高
    const drift = Math.min(1, a / WORD_LIFE) * 0.06
    const world = new THREE.Vector3(
      P.ndc.x + (P.dir.x * drift) / aspect,
      P.ndc.y + P.dir.y * drift,
      P.z,
    ).unproject(cam)
    m.position.copy(world)
    // 世界尺寸：让字高 = 屏高的 WORD_SCREEN
    const dist = world.distanceTo(cam.position)
    const worldH = (2 * dist * Math.tan((cam.fov * Math.PI) / 360)) / cam.zoom
    // 弹出：0.08 秒放大到 120%，再 0.06 秒回到 100%
    // 弹出：0.08 秒放大到 120%，0.04 秒回到 100%；之后 0.08 秒缩到 80%、淡到一半（收招时看得出在消失）
    const settle = THREE.MathUtils.clamp((a - 0.12) / 0.08, 0, 1)
    const pop =
      a < 0.08
        ? 0.3 + 0.9 * (a / 0.08)
        : a < 0.12
          ? 1.2 - 0.2 * ((a - 0.08) / 0.04)
          : 1 - 0.2 * settle
    m.scale.setScalar(((worldH * WORD_SCREEN) / WORD_FILL) * pop)
    m.quaternion.copy(cam.quaternion)
    m.rotateZ(-0.23) // 往右斜约 13°
    ;(m.material as THREE.MeshBasicMaterial).opacity =
      a < WORD_LIFE ? 1 - 0.5 * settle : Math.max(0, 0.5 * (1 - (a - WORD_LIFE) / WORD_OUT))
  })
  return <mesh ref={ref} geometry={geo} material={mat} frustumCulled={false} renderOrder={20} />
}

// ── 冲击帧：白底 + 所有人压成墨色剪影 + 放射集中线，只这一帧；下一帧恢复 ──

let focusTex: THREE.CanvasTexture | null = null
/** 集中线：从画面四周往中心戳的墨色细刺，中间留一个椭圆空白 */
function focusLinesTexture(): THREE.CanvasTexture {
  if (focusTex) return focusTex
  const S = 1024
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')!
  g.fillStyle = '#1A1420'
  const N = 140
  for (let i = 0; i < N; i++) {
    const th = (i / N) * Math.PI * 2 + rand(i + 400) * 0.03
    const r0 = S * (0.3 + rand(i + 500) * 0.16)
    const r1 = S * 0.75
    const w = (0.004 + rand(i + 600) * 0.014) * Math.PI
    g.beginPath()
    g.moveTo(S / 2 + Math.cos(th) * r0, S / 2 + Math.sin(th) * r0)
    g.lineTo(S / 2 + Math.cos(th - w) * r1, S / 2 + Math.sin(th - w) * r1)
    g.lineTo(S / 2 + Math.cos(th + w) * r1, S / 2 + Math.sin(th + w) * r1)
    g.closePath()
    g.fill()
  }
  focusTex = new THREE.CanvasTexture(c)
  focusTex.colorSpace = THREE.SRGBColorSpace
  return focusTex
}

export function ImpactFrame({ age }: { age: () => number | null }) {
  const camera = useThree((s) => s.camera)
  const scene = useThree((s) => s.scene)
  const ref = useRef<THREE.Mesh>(null)
  const prev = useRef<number | null>(null)
  const hidden = useRef<THREE.Object3D[]>([])
  const saved = useRef<{
    bg: THREE.Color | THREE.Texture | null
    fog: [number, number] | null
  } | null>(null)
  const white = useMemo(() => new THREE.Color('#FFFFFF'), [])
  const get = useThree((s) => s.get)
  useEffect(() => {
    // 默认相机不在场景树里，挂在它身上的东西不会画：先把相机放进场景
    if (!camera.parent) scene.add(camera)
  }, [camera, scene])
  useFrame(() => {
    const m = ref.current
    if (!m) return
    const { scene, camera, size } = get()
    // 先把上一帧压掉的东西放回来
    if (saved.current) {
      for (const o of hidden.current) o.visible = true
      hidden.current = []
      for (const r of LIVE_RIGS) for (const d of r.decals) d.visible = true
      SILHOUETTE.value = 0
      scene.background = saved.current.bg as THREE.Color
      if (saved.current.fog && scene.fog instanceof THREE.Fog) {
        scene.fog.near = saved.current.fog[0]
        scene.fog.far = saved.current.fog[1]
      }
      saved.current = null
    }
    const a = age()
    // 命中后画出来的第一帧（帧率再低也不会漏），或者钉帧截图时正好落在命中后 1/60 秒内
    const first = prev.current === null || prev.current < 0 || prev.current > (a ?? 0)
    const on = a !== null && a >= 0 && (a < 1 / 60 || first)
    prev.current = a
    m.visible = on
    if (!on) return
    // 集中线铺满画面
    const cam = camera as THREE.PerspectiveCamera
    const hgt = (2 * 0.2 * Math.tan((cam.fov * Math.PI) / 360)) / cam.zoom
    m.scale.set(hgt * (size.width / size.height) * 1.02, hgt * 1.02, 1)
    // 除了斗士和这层集中线，场上别的都藏起来；斗士压成纯墨色
    const walk = (o: THREE.Object3D) => {
      if (o.userData.fighter || o === m || o === camera) return
      if (
        (o as THREE.Mesh).isMesh ||
        (o as THREE.Sprite).isSprite ||
        (o as THREE.Line).isLine ||
        (o as THREE.Points).isPoints
      ) {
        if (o.visible) {
          o.visible = false
          hidden.current.push(o)
        }
      }
      for (const c of o.children) walk(c)
    }
    walk(scene)
    for (const r of LIVE_RIGS) for (const d of r.decals) d.visible = false
    SILHOUETTE.value = 1
    saved.current = {
      bg: scene.background as THREE.Color | null,
      fog: scene.fog instanceof THREE.Fog ? [scene.fog.near, scene.fog.far] : null,
    }
    scene.background = white
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.near = 1e4
      scene.fog.far = 1e5
    }
  })
  return createPortal(
    <mesh ref={ref} position={[0, 0, -0.2]} frustumCulled={false} renderOrder={1000}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial
        map={focusLinesTexture()}
        transparent
        depthTest={false}
        depthWrite={false}
        toneMapped={false}
        fog={false}
      />
    </mesh>,
    camera,
  )
}

// ── 推镜：命中后镜头往前一推（变焦 +6%），0.25 秒回来 ──

export function CameraPush({ age }: { age: () => number | null }) {
  const get = useThree((s) => s.get)
  useFrame(() => {
    const cam = get().camera as THREE.PerspectiveCamera
    const a = age()
    let z = 1
    if (a !== null && a >= 0 && a < 0.3) {
      z = a < 0.04 ? 1 + 0.06 * (a / 0.04) : 1 + 0.06 * (1 - (a - 0.04) / 0.26)
    }
    if (Math.abs(cam.zoom - z) > 1e-4) {
      cam.zoom = z
      cam.updateProjectionMatrix()
    }
  })
  return null
}
