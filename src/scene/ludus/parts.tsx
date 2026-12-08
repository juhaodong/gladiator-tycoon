// 训练所 3D 小场景的积木：赛璐璐材质、房子、柱子、火把、木桩……全部代码拼的低多边形，不加载模型文件。
//
// 材质用 MeshToonMaterial + 三档硬边渐变：亮面 / 半影 / 暗面，夜里月光下也是二次元那种干净的明暗。

import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'

import { C, toon } from './look'

type V3 = [number, number, number]

interface BoxProps {
  size: V3
  at?: V3
  rot?: V3
  color: string
  emissive?: string
  glow?: number
  shadow?: boolean
}

export function Box({ size, at = [0, 0, 0], rot, color, emissive, glow, shadow = true }: BoxProps) {
  return (
    <mesh
      position={at}
      rotation={rot}
      castShadow={shadow}
      receiveShadow
      material={toon(color, emissive, glow)}
    >
      <boxGeometry args={size} />
    </mesh>
  )
}

export function Cyl({
  r,
  h,
  at = [0, 0, 0],
  color,
  seg = 10,
  top,
  rot,
  emissive,
  glow,
}: {
  r: number
  h: number
  at?: V3
  color: string
  seg?: number
  top?: number
  rot?: V3
  emissive?: string
  glow?: number
}) {
  return (
    <mesh
      position={at}
      rotation={rot}
      castShadow
      receiveShadow
      material={toon(color, emissive, glow)}
    >
      <cylinderGeometry args={[top ?? r, r, h, seg]} />
    </mesh>
  )
}

/** 两坡屋顶的三棱柱（沿 x 是屋脊）。w 面宽、d 进深、h 屋脊高 */
function gableGeo(w: number, d: number, h: number) {
  const s = new THREE.Shape()
  s.moveTo(-d / 2, 0)
  s.lineTo(d / 2, 0)
  s.lineTo(0, h)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false })
  g.translate(0, 0, -w / 2)
  g.rotateY(Math.PI / 2)
  return g
}

export function Gable({
  w,
  d,
  h,
  at = [0, 0, 0],
  color = C.tile,
}: {
  w: number
  d: number
  h: number
  at?: V3
  color?: string
}) {
  const geo = useMemo(() => gableGeo(w, d, h), [w, d, h])
  return <mesh geometry={geo} position={at} castShadow receiveShadow material={toon(color)} />
}

/**
 * 一栋罗马式小屋：灰泥墙、陶瓦两坡顶、正面亮着暖色窗。
 * at 是地面中心；屋脊沿 x。windows = 正面（+z）几扇窗。
 */
export function House({
  w,
  d,
  h,
  at = [0, 0, 0],
  rotY = 0,
  wall = C.plaster,
  roof = C.tile,
  windows = 2,
  door = true,
  lit = true,
}: {
  w: number
  d: number
  h: number
  at?: V3
  rotY?: number
  wall?: string
  roof?: string
  windows?: number
  door?: boolean
  lit?: boolean
}) {
  const win = lit ? C.window : '#3a3446'
  return (
    <group position={at} rotation={[0, rotY, 0]}>
      <Box size={[w, h, d]} at={[0, h / 2, 0]} color={wall} />
      {/* 墙脚一圈深色 */}
      <Box size={[w + 0.06, 0.35, d + 0.06]} at={[0, 0.175, 0]} color={C.plasterDark} />
      {/* 檐口 */}
      <Box size={[w + 0.5, 0.14, d + 0.5]} at={[0, h + 0.07, 0]} color={C.woodDark} />
      <Gable
        w={w + 0.5}
        d={d + 0.6}
        h={Math.min(1.6, d * 0.42)}
        at={[0, h + 0.14, 0]}
        color={roof}
      />
      {door && (
        <Box
          size={[0.9, 1.5, 0.08]}
          at={[0, 0.75, d / 2 + 0.02]}
          color={C.woodDark}
          shadow={false}
        />
      )}
      {Array.from({ length: windows }, (_, i) => {
        const span = w - 1.6
        const x = windows === 1 ? (door ? w * 0.3 : 0) : -span / 2 + (span * i) / (windows - 1)
        if (door && Math.abs(x) < 0.8) return null
        return (
          <Box
            key={i}
            size={[0.5, 0.6, 0.06]}
            at={[x, h * 0.62, d / 2 + 0.03]}
            color={win}
            emissive={lit ? C.window : undefined}
            glow={1.4}
            shadow={false}
          />
        )
      })}
    </group>
  )
}

/** 一根柱子：柱础 + 柱身 + 柱头 */
export function Column({
  at,
  h = 2.6,
  r = 0.2,
  color = C.stone,
}: {
  at: V3
  h?: number
  r?: number
  color?: string
}) {
  return (
    <group position={at}>
      <Box size={[r * 2.6, 0.18, r * 2.6]} at={[0, 0.09, 0]} color={C.stoneDark} />
      <Cyl r={r} top={r * 0.88} h={h - 0.36} at={[0, h / 2, 0]} color={color} seg={8} />
      <Box size={[r * 2.8, 0.2, r * 2.8]} at={[0, h - 0.1, 0]} color={color} />
    </group>
  )
}

/**
 * 火把 / 火盆：一根杆子 + 一团会跳的火苗（自发光 → 泛光）+ 可选一盏点光源。
 * 点光源很贵，只在 light=true 的几处开。
 */
export function Torch({
  at,
  h = 1.6,
  light = false,
  brazier = false,
  power = 6,
}: {
  at: V3
  h?: number
  light?: boolean
  brazier?: boolean
  power?: number
}) {
  const flame = useRef<THREE.Mesh>(null)
  const lamp = useRef<THREE.PointLight>(null)
  const seed = useMemo(() => at[0] * 12.9898 + at[2] * 78.233, [at])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 9 + seed
    const k = 0.85 + 0.15 * Math.sin(t) * Math.sin(t * 1.7 + 1.3)
    if (flame.current) flame.current.scale.set(1, k * 1.1, 1)
    if (lamp.current) lamp.current.intensity = power * (0.82 + 0.18 * k)
  })
  return (
    <group position={at}>
      {brazier ? (
        <>
          <Cyl r={0.08} h={h} at={[0, h / 2, 0]} color={C.iron} seg={6} />
          <Cyl r={0.22} top={0.34} h={0.22} at={[0, h + 0.05, 0]} color={C.iron} seg={8} />
        </>
      ) : (
        <Cyl r={0.06} h={h} at={[0, h / 2, 0]} color={C.woodDark} seg={5} />
      )}
      <mesh ref={flame} position={[0, h + 0.28, 0]} material={toon('#ffb040', '#ff9a30', 3.2)}>
        <coneGeometry args={[brazier ? 0.22 : 0.13, brazier ? 0.6 : 0.42, 6]} />
      </mesh>
      {light && (
        <pointLight
          ref={lamp}
          position={[0, h + 0.6, 0]}
          color="#ffa456"
          intensity={power}
          distance={9}
          decay={1.6}
        />
      )}
    </group>
  )
}

/** 训练木桩（palus）+ 稻草假人 */
export function Dummy({ at, rotY = 0 }: { at: V3; rotY?: number }) {
  return (
    <group position={at} rotation={[0, rotY, 0]}>
      <Cyl r={0.1} h={1.9} at={[0, 0.95, 0]} color={C.wood} seg={6} />
      <Box size={[1.1, 0.12, 0.12]} at={[0, 1.4, 0]} color={C.wood} />
      <Cyl r={0.26} top={0.22} h={0.75} at={[0, 1.25, 0]} color={C.straw} seg={8} />
      <mesh position={[0, 1.85, 0]} castShadow material={toon(C.straw)}>
        <sphereGeometry args={[0.19, 8, 6]} />
      </mesh>
    </group>
  )
}

export function Palus({ at }: { at: V3 }) {
  return <Cyl r={0.14} top={0.12} h={1.8} at={[at[0], 0.9, at[2]]} color={C.wood} seg={6} />
}

/** 兵器架：一根横杆、几把木剑 / 长矛斜靠 */
export function Rack({ at, rotY = 0 }: { at: V3; rotY?: number }) {
  return (
    <group position={at} rotation={[0, rotY, 0]}>
      <Box size={[0.1, 1.2, 0.1]} at={[-0.9, 0.6, 0]} color={C.woodDark} />
      <Box size={[0.1, 1.2, 0.1]} at={[0.9, 0.6, 0]} color={C.woodDark} />
      <Box size={[1.9, 0.08, 0.08]} at={[0, 1.1, 0]} color={C.woodDark} />
      {[-0.6, -0.2, 0.2, 0.6].map((x, i) => (
        <Box
          key={x}
          size={[0.06, i % 2 ? 1.9 : 1.2, 0.06]}
          at={[x, i % 2 ? 0.95 : 0.6, -0.12]}
          rot={[0.18, 0, 0]}
          color={i % 2 ? C.wood : C.iron}
        />
      ))}
    </group>
  )
}

/** 陶罐一组 */
export function Amphorae({ at, n = 3 }: { at: V3; n?: number }) {
  return (
    <group position={at}>
      {Array.from({ length: n }, (_, i) => (
        <group key={i} position={[(i % 3) * 0.45 - 0.45, 0, Math.floor(i / 3) * 0.45]}>
          <mesh position={[0, 0.38, 0]} castShadow material={toon('#b7653d')}>
            <sphereGeometry args={[0.22, 8, 6]} />
          </mesh>
          <Cyl r={0.07} h={0.3} at={[0, 0.68, 0]} color="#b7653d" seg={6} />
        </group>
      ))}
    </group>
  )
}

/** 旗：一根杆子挂一面长条旗，轻轻飘 */
export function Banner({ at, color = C.blue, h = 3.2 }: { at: V3; color?: string; h?: number }) {
  const cloth = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    if (cloth.current) cloth.current.rotation.y = Math.sin(clock.elapsedTime * 1.3 + at[0]) * 0.18
  })
  return (
    <group position={at}>
      <Cyl r={0.05} h={h} at={[0, h / 2, 0]} color={C.woodDark} seg={5} />
      <Box size={[0.9, 0.06, 0.06]} at={[0.42, h - 0.05, 0]} color={C.gold} />
      <mesh ref={cloth} position={[0.42, h - 0.75, 0]} castShadow material={toon(color)}>
        <boxGeometry args={[0.8, 1.3, 0.03]} />
      </mesh>
      <Box size={[0.4, 0.4, 0.04]} at={[0.42, h - 0.72, 0.02]} color={C.gold} shadow={false} />
    </group>
  )
}

/** 灌木 / 柏树 */
export function Cypress({ at, h = 4 }: { at: V3; h?: number }) {
  return (
    <group position={at}>
      <Cyl r={0.12} h={0.6} at={[0, 0.3, 0]} color={C.woodDark} seg={5} />
      <mesh position={[0, 0.5 + h / 2, 0]} castShadow material={toon(C.greenDark)}>
        <coneGeometry args={[0.65, h, 7]} />
      </mesh>
    </group>
  )
}

export function Bush({ at, r = 0.5 }: { at: V3; r?: number }) {
  return (
    <mesh position={[at[0], r * 0.7, at[2]]} castShadow material={toon(C.green)}>
      <icosahedronGeometry args={[r, 0]} />
    </mesh>
  )
}
