// 战斗特效：命中火花、落地尘土、刀光拖尾、命中镜头震动。
//
// 都是少量粒子 + 公告板，纹理用 canvas 现画，不加载任何文件。
// 火花和尘土是「事件之后过了多少秒」的纯函数：同一时刻永远画成同一个样子，
// 逐帧截图、回放、直播看到的一模一样。只有刀光拖尾要记最近几帧的刃尖位置。

import { useFrame } from '@react-three/fiber'
import { useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'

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

// ── 刀光拖尾：出手那一段，把刃尖扫过的扇面画成一条半透明的光 ──

const TRAIL_N = 14
const TRAIL_LIFE = 0.12

/**
 * 跟着一个斗士的刃尖。只在出手（预备到顶 → 带过头）那一段画；
 * 拖尾长度 = 最近 0.12 秒（按姿势时钟，不按墙钟 —— 逐帧截图时一样对）。
 */
export function WeaponTrail({ rig, pose }: { rig: Rig; pose: () => PoseState | null }) {
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 2 * 3), 3))
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 2 * 3), 3))
    const idx: number[] = []
    for (let i = 0; i < TRAIL_N - 1; i++) {
      const a = i * 2
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
    g.setIndex(idx)
    return g
  }, [])
  const hist = useRef<{ t: number; base: THREE.Vector3; tip: THREE.Vector3 }[]>([])
  const mesh = useRef<THREE.Mesh>(null)
  useFrame(() => {
    const s = pose()
    const m = mesh.current
    const tip = rig.tip
    if (!m || !tip || !s) return
    const t = s.time
    const h = hist.current
    if (h.length && t < h[h.length - 1].t) h.length = 0
    const on =
      s.action !== 'none' && s.actionT >= STRIKE.windup - 0.02 && s.actionT <= STRIKE.overshoot
    if (on) {
      rig.root.updateMatrixWorld(true)
      const tipW = new THREE.Vector3().setFromMatrixPosition(tip.matrixWorld)
      // 底边：从刃尖往握把方向退 60%（拳头就是很短的一段）
      const grip = new THREE.Vector3().setFromMatrixPosition(tip.parent!.matrixWorld)
      const base = grip.lerp(tipW, 0.35)
      if (!h.length || t > h[h.length - 1].t + 1e-4) h.push({ t, base, tip: tipW })
    }
    while (h.length && (t - h[0].t > TRAIL_LIFE || h.length > TRAIL_N)) h.shift()
    m.visible = h.length >= 2
    if (!m.visible) return
    const pos = m.geometry.attributes.position as THREE.BufferAttribute
    const col = m.geometry.attributes.color as THREE.BufferAttribute
    for (let i = 0; i < TRAIL_N; i++) {
      const e = h[Math.min(i, h.length - 1)]
      const k = Math.max(0, 1 - (t - e.t) / TRAIL_LIFE) * (i < h.length ? 1 : 0)
      pos.setXYZ(i * 2, e.base.x, e.base.y, e.base.z)
      pos.setXYZ(i * 2 + 1, e.tip.x, e.tip.y, e.tip.z)
      col.setXYZ(i * 2, 0.15 * k, 0.17 * k, 0.2 * k)
      col.setXYZ(i * 2 + 1, 0.95 * k, 0.92 * k, 0.8 * k)
    }
    pos.needsUpdate = true
    col.needsUpdate = true
    m.geometry.setDrawRange(0, (h.length - 1) * 6)
  })
  return (
    <mesh ref={mesh} geometry={geo} frustumCulled={false} renderOrder={6}>
      <meshBasicMaterial
        vertexColors
        side={THREE.DoubleSide}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        transparent
      />
    </mesh>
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
