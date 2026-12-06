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

// ══ E3：出手的一整套特效 ═══════════════════════════════════════════════
//
//   蓄力   —— （姿势自己定住 2~3 帧）
//   出手   —— 刀光：阵营色渐变的弧形光带、中间一道白芯；速度线：刃尖身后几道平行的细线
//   命中   —— 反色冲击帧 1 帧 + 顿帧（姿势定住 70ms）+ 镜头往前一推；火花；
//             拟声字（轰 / 锵 / 咚 / 嗖）从命中点斜着飞出来，0.4 秒后淡掉
//   收招   —— 刀光拖尾跟到过冲那一截为止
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

const RIBBON_N = 16
const RIBBON_LIFE = 0.14
const SPEED_N = 7

const RIBBON_VERT = /* glsl */ `
attribute vec4 aCol;
varying vec4 vCol;
void main() {
  vCol = aCol;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`
const RIBBON_FRAG = /* glsl */ `
varying vec4 vCol;
void main() {
  gl_FragColor = vCol;
}
`

interface FxProps {
  rig: Rig
  pose: () => PoseState | null
  /** 整个招式多少秒（actionT 0→1 的实际时长） */
  dur: number
  team: string
  /** 这个斗士的命中要不要触发全屏冲击帧和推镜（同屏好几个人时只让一个人管） */
  impact?: boolean
}

/** 命中点：刃的中段（弓 = 弓身） */
function strikePoint(rig: Rig, out: THREE.Vector3): THREE.Vector3 {
  rig.root.updateMatrixWorld(true)
  // 刃的中段（长兵器的尖常常甩出画面；字和火花要落在看得见的地方）
  if (rig.tip) {
    const grip = new THREE.Vector3().setFromMatrixPosition(rig.tip.parent!.matrixWorld)
    return out.setFromMatrixPosition(rig.tip.matrixWorld).lerp(grip, 0.45)
  }
  if (rig.held) return out.setFromMatrixPosition(rig.held.matrixWorld)
  return out.setFromMatrixPosition(rig.armR.end.matrixWorld)
}

export function AttackFx({ rig, pose, dur, team, impact = false }: FxProps) {
  const teamCol = useMemo(() => new THREE.Color(team), [team])
  // ── 刀光带：每个历史采样 3 个顶点（握把侧 → 中间 → 刃尖） ──
  const ribbon = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RIBBON_N * 3 * 3), 3))
    g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(RIBBON_N * 3 * 4), 4))
    const idx: number[] = []
    for (let i = 0; i < RIBBON_N - 1; i++) {
      for (let j = 0; j < 2; j++) {
        const a = i * 3 + j
        idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3)
      }
    }
    g.setIndex(idx)
    return g
  }, [])
  const ribbonMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: RIBBON_VERT,
        fragmentShader: RIBBON_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    [],
  )
  // ── 速度线：刃尖身后的几道平行细线 ──
  const speed = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPEED_N * 2 * 3), 3))
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(SPEED_N * 2 * 3), 3))
    return g
  }, [])
  const hist = useRef<{ t: number; base: THREE.Vector3; tip: THREE.Vector3 }[]>([])
  const hitPos = useRef(new THREE.Vector3())
  const ribbonRef = useRef<THREE.Mesh>(null)
  const speedRef = useRef<THREE.LineSegments>(null)
  const sparkAge = useRef<number | null>(null)
  const sparkAt = useRef<[number, number, number]>([0, 0, 0])
  const word = useRef<OnomatopoeiaHandle>({ age: null, at: new THREE.Vector3() })
  const chest = useMemo(() => new THREE.Vector3(), [])

  useFrame(() => {
    const s = pose()
    const rm = ribbonRef.current
    const sm = speedRef.current
    if (!s || !rm || !sm) return
    const acting = s.action !== 'none' && s.actionT >= 0 && s.actionT <= 1
    const at = s.actionT
    const tSec = at * dur
    const h = hist.current
    if (h.length && (tSec < h[h.length - 1].t || !acting)) h.length = 0

    // 刀光：出手 → 过冲（弓 / 投枪不画刀光，只有拟声字和火花）
    const slashes = rig.weapon !== 'Arrow' && rig.weapon !== 'Spire'
    const on = acting && slashes && at >= STRIKE.windup - 0.01 && at <= STRIKE.overshoot
    if (on && rig.tip) {
      rig.root.updateMatrixWorld(true)
      const tipW = new THREE.Vector3().setFromMatrixPosition(rig.tip.matrixWorld)
      const grip = new THREE.Vector3().setFromMatrixPosition(rig.tip.parent!.matrixWorld)
      const base = grip.lerp(tipW, rig.weapon === 'BareHand' ? 0.0 : 0.5)
      if (!h.length || tSec > h[h.length - 1].t + 1e-4) h.push({ t: tSec, base, tip: tipW })
    }
    // 顿帧里拖尾不消失（时间停了）；之后按真实年龄淡掉
    const frozen = at >= STRIKE.hit && at <= STRIKE.hitstopEnd
    const life = RIBBON_LIFE + (frozen ? 1 : 0)
    while (h.length && (tSec - h[0].t > life || h.length > RIBBON_N)) h.shift()

    rm.visible = h.length >= 2
    if (rm.visible) {
      const pos = rm.geometry.attributes.position as THREE.BufferAttribute
      const col = rm.geometry.attributes.aCol as THREE.BufferAttribute
      const mid = new THREE.Vector3()
      for (let i = 0; i < RIBBON_N; i++) {
        const e = h[Math.min(i, h.length - 1)]
        const ageK = frozen ? 1 - (i / Math.max(1, h.length)) * 0.0 : 1 - (tSec - e.t) / RIBBON_LIFE
        // 越老越透明，尾巴最细
        const k = Math.max(0, Math.min(1, ageK)) * (i < h.length ? 1 : 0)
        const along = i / Math.max(1, h.length - 1)
        mid.copy(e.base).lerp(e.tip, 0.72)
        const base = e.base.clone().lerp(e.tip, 0.55 * (1 - along))
        pos.setXYZ(i * 3, base.x, base.y, base.z)
        pos.setXYZ(i * 3 + 1, mid.x, mid.y, mid.z)
        pos.setXYZ(i * 3 + 2, e.tip.x, e.tip.y, e.tip.z)
        const a = k * (0.25 + 0.75 * along)
        col.setXYZW(i * 3, teamCol.r, teamCol.g, teamCol.b, 0)
        col.setXYZW(i * 3 + 1, teamCol.r * 1.1, teamCol.g * 1.1, teamCol.b * 1.1, a * 0.85)
        col.setXYZW(i * 3 + 2, 1, 1, 1, a)
      }
      pos.needsUpdate = true
      col.needsUpdate = true
      rm.geometry.setDrawRange(0, (h.length - 1) * 12)
    }

    // 速度线：出手那一段（蓄力结束 → 命中），沿刃尖最近的运动方向往后拉
    const fast = acting && at >= STRIKE.windup && at < STRIKE.hitstopEnd && h.length >= 2
    sm.visible = fast
    if (fast) {
      const last = h[h.length - 1]
      const prev = h[Math.max(0, h.length - 4)]
      const dir = last.tip.clone().sub(prev.tip)
      const len = dir.length()
      if (len > 1e-4) {
        dir.divideScalar(len)
        const side = new THREE.Vector3(0, 1, 0).cross(dir)
        if (side.lengthSq() < 1e-4) side.set(1, 0, 0)
        side.normalize()
        const up = dir.clone().cross(side).normalize()
        const pos = sm.geometry.attributes.position as THREE.BufferAttribute
        const col = sm.geometry.attributes.color as THREE.BufferAttribute
        for (let i = 0; i < SPEED_N; i++) {
          const o = side
            .clone()
            .multiplyScalar((rand(i + 3) - 0.5) * 0.7)
            .addScaledVector(up, (rand(i + 17) - 0.5) * 0.7)
          const head = last.tip
            .clone()
            .add(o)
            .addScaledVector(dir, -0.1 - rand(i + 5) * 0.2)
          const tail = head.clone().addScaledVector(dir, -(0.5 + rand(i + 9) * 0.6))
          pos.setXYZ(i * 2, head.x, head.y, head.z)
          pos.setXYZ(i * 2 + 1, tail.x, tail.y, tail.z)
          col.setXYZ(i * 2, 1, 1, 1)
          col.setXYZ(i * 2 + 1, 0, 0, 0)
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
    // 字贴着出手的人飞：从胸口往命中点方向最多 0.7 米（长兵器的尖常常在画面外）
    rig.spine.getWorldPosition(chest)
    word.current.at.copy(hitPos.current).sub(chest).clampLength(0, 0.7).add(chest)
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
      <lineSegments ref={speedRef} geometry={speed} frustumCulled={false} renderOrder={6}>
        <lineBasicMaterial
          vertexColors
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </lineSegments>
      {rig.weapon !== 'Arrow' && rig.weapon !== 'Spire' && (
        <SparksAt age={() => sparkAge.current} at={() => sparkAt.current} />
      )}
      <Onomatopoeia handle={word} text={ONOMATOPOEIA[rig.weapon]} team={team} seed={rig.phase} />
      {impact && <ImpactFrame age={() => word.current.age} />}
      {impact && <CameraPush age={() => word.current.age} />}
    </>
  )
}

/** Sparks 的命中点是会变的（每一招刃尖落点不同）：包一层，每帧读最新的 */
function SparksAt({ age, at }: { age: () => number | null; at: () => [number, number, number] }) {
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

// ── 拟声字：粗墨边、斜着、带一层「挤出」厚度，从命中点往外上方飞，0.4 秒后淡掉 ──

interface OnomatopoeiaHandle {
  age: number | null
  at: THREE.Vector3
}

const wordTex = new Map<string, THREE.CanvasTexture>()
/** 一个字的贴图：最外一圈黑墨、一圈阵营色、里面亮黄到白的竖向渐变；字是原创描法，不仿任何作品 */
function wordTexture(text: string, team: string, layer: 'face' | 'side'): THREE.CanvasTexture {
  const key = `${text}|${team}|${layer}`
  const hit = wordTex.get(key)
  if (hit) return hit
  const S = 256
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')!
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = `900 ${S * 0.72}px "Noto Sans SC","PingFang SC","Microsoft YaHei","WenQuanYi Zen Hei",sans-serif`
  g.lineJoin = 'round'
  const x = S / 2
  const y = S / 2 + S * 0.03
  if (layer === 'side') {
    // 挤出的侧面：一整块深色（墨 + 一点阵营色）
    g.strokeStyle = '#1A1420'
    g.lineWidth = S * 0.16
    g.strokeText(text, x, y)
    g.fillStyle = '#1A1420'
    g.fillText(text, x, y)
  } else {
    g.strokeStyle = '#1A1420'
    g.lineWidth = S * 0.16
    g.strokeText(text, x, y)
    g.strokeStyle = team
    g.lineWidth = S * 0.08
    g.strokeText(text, x, y)
    const grad = g.createLinearGradient(0, S * 0.15, 0, S * 0.85)
    grad.addColorStop(0, '#FFFFFF')
    grad.addColorStop(0.45, '#FFF27A')
    grad.addColorStop(1, '#FFB21E')
    g.fillStyle = grad
    g.fillText(text, x, y)
    // 一道斜的高光条
    g.save()
    g.globalCompositeOperation = 'source-atop'
    g.fillStyle = 'rgba(255,255,255,0.7)'
    g.translate(S * 0.5, S * 0.5)
    g.rotate(-0.6)
    g.fillRect(-S, -S * 0.32, S * 2, S * 0.07)
    g.restore()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  wordTex.set(key, t)
  return t
}

const WORD_LIFE = 0.4
const WORD_DEPTH = 5

function Onomatopoeia({
  handle,
  text,
  team,
  seed,
}: {
  handle: React.RefObject<OnomatopoeiaHandle>
  text: string
  team: string
  seed: number
}) {
  const group = useRef<THREE.Group>(null)
  const mats = useMemo(
    () =>
      Array.from({ length: WORD_DEPTH }, (_, i) => {
        const face = i === WORD_DEPTH - 1
        return new THREE.MeshBasicMaterial({
          map: wordTexture(text, team, face ? 'face' : 'side'),
          transparent: true,
          depthTest: false,
          depthWrite: false,
          toneMapped: false,
        })
      }),
    [text, team],
  )
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats])
  const geo = useMemo(() => new THREE.PlaneGeometry(1, 1), [])
  const camDir = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera }) => {
    const g = group.current
    const h = handle.current
    if (!g || !h) return
    const a = h.age
    g.visible = a !== null && a >= 0 && a < WORD_LIFE + 0.12
    if (!g.visible || a === null) return
    // 往外上方飞：方向按这个斗士固定（左右各一半），速度先快后慢
    const sx = rand(Math.floor(seed * 100)) < 0.5 ? -1 : 1
    const fly = 1 - Math.pow(1 - Math.min(1, a / WORD_LIFE), 2)
    g.position.copy(h.at)
    const lift = Math.max(1, camera.position.distanceTo(h.at) / 5)
    g.position.x += sx * 0.5 * fly * lift
    g.position.y += (0.2 + 0.3 * fly) * lift
    // 弹出：0.06 秒内放大到 1.35 倍再回到 1
    const pop = a < 0.06 ? (a / 0.06) * 1.35 : 1.35 - Math.min(1, (a - 0.06) / 0.08) * 0.35
    // 远景（战斗俯视、手机）里字不能跟着人一起缩成芝麻：超过 5 米按距离放大，屏幕上大小不变
    const far = Math.max(1, camera.position.distanceTo(g.position) / 5)
    const size = 0.55 * pop * far
    g.scale.setScalar(size)
    // 面向镜头，再斜一个角
    g.quaternion.copy(camera.quaternion)
    g.rotateZ(sx * 0.28)
    // 挤出层：沿屏幕右下方错开，越后面越深
    camera.getWorldDirection(camDir)
    g.children.forEach((c, i) => {
      const d = (WORD_DEPTH - 1 - i) * 0.018
      c.position.set(d, -d, 0)
      c.renderOrder = 10 + i
    })
    const fade = a < WORD_LIFE ? 1 : 1 - (a - WORD_LIFE) / 0.12
    for (const c of g.children)
      ((c as THREE.Mesh).material as THREE.Material).opacity = Math.max(0, fade)
  })
  return (
    <group ref={group} renderOrder={10}>
      {mats.map((m, i) => (
        <mesh key={i} geometry={geo} material={m} frustumCulled={false} />
      ))}
    </group>
  )
}

// ── 反色冲击帧：命中那一下全屏反色一帧 ──

export function ImpactFrame({ age }: { age: () => number | null }) {
  const camera = useThree((s) => s.camera)
  const scene = useThree((s) => s.scene)
  const ref = useRef<THREE.Mesh>(null)
  useEffect(() => {
    // 默认相机不在场景树里，挂在它身上的东西不会画：先把相机放进场景
    if (!camera.parent) scene.add(camera)
  }, [camera, scene])
  const prev = useRef<number | null>(null)
  useFrame(() => {
    const m = ref.current
    if (!m) return
    const a = age()
    // 只反一帧：命中后画出来的第一帧（帧率再低也不会漏掉），或者钉帧截图时正好落在命中后 1/60 秒内
    const first = prev.current === null || prev.current < 0 || prev.current > (a ?? 0)
    m.visible = a !== null && a >= 0 && (a < 1 / 60 || first)
    prev.current = a
  })
  // 贴在镜头前面，盖满整个画面；颜色 = 1 - 底下的颜色
  return createPortal(
    <mesh ref={ref} position={[0, 0, -0.2]} scale={10} frustumCulled={false} renderOrder={1000}>
      <planeGeometry args={[2, 2]} />
      <meshBasicMaterial
        color="#FFFFFF"
        blending={THREE.CustomBlending}
        blendEquation={THREE.AddEquation}
        blendSrc={THREE.OneMinusDstColorFactor}
        blendDst={THREE.ZeroFactor}
        depthTest={false}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>,
    camera,
  )
}

// ── 推镜：命中后镜头往前一推（变焦 +6%），0.25 秒回来 ──

function CameraPush({ age }: { age: () => number | null }) {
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
