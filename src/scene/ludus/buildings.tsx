// 训练所里的七块地：每块地按等级长出不同的房子。
//
// 等级要一眼看得出来：L0 是围了绳子的工地 + 一层发金光的「蓝图」虚影（告诉你这里能盖什么），
// L1 一间小屋 / 一片场地，L2 加门廊、加东西，L3 柱廊、旗、灯火，明显气派一截。
// 只读 data/ 的类型；不碰 store / services。

import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'

import type { FacilityKey } from '../../data/facilities'
import { C, driftSmoke, easeOpacity, GHOST, PLOTS, popSparks, setOpacity, toon } from './look'
import { Amphorae, Banner, Box, Bush, Column, Cyl, Dummy, House, Palus, Rack, Torch } from './parts'

type V3 = [number, number, number]

// ─── 工地 ─────────────────────────────────────────────────────

/** 蓝图虚影：一栋房子的线框，发金光、缓缓呼吸 */
function Blueprint({ w, d, h }: { w: number; d: number; h: number }) {
  const mat = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        color: '#ffd36a',
        transparent: true,
        opacity: 0.6,
        fog: false,
      }),
    [],
  )
  const geo = useMemo(() => {
    const body = new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d))
    body.translate(0, h / 2, 0)
    // 屋脊
    const pts = [
      [-w / 2, h, -d / 2, 0, h + d * 0.4, -d / 2],
      [0, h + d * 0.4, -d / 2, w / 2, h, -d / 2],
      [-w / 2, h, d / 2, 0, h + d * 0.4, d / 2],
      [0, h + d * 0.4, d / 2, w / 2, h, d / 2],
      [0, h + d * 0.4, -d / 2, 0, h + d * 0.4, d / 2],
    ].flat()
    const merged = new THREE.BufferGeometry()
    const a = body.attributes.position.array as Float32Array
    merged.setAttribute('position', new THREE.Float32BufferAttribute([...Array.from(a), ...pts], 3))
    return merged
  }, [w, d, h])
  const fill = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffcf5a',
        transparent: true,
        opacity: 0.07,
        depthWrite: false,
        fog: false,
      }),
    [],
  )
  useFrame(({ clock }) => {
    const k = 0.5 + 0.5 * Math.sin(clock.elapsedTime * 2.2)
    setOpacity(mat, 0.35 + 0.45 * k)
    setOpacity(fill, 0.04 + 0.06 * k)
  })
  return (
    <group>
      <lineSegments geometry={geo} material={mat} />
      <mesh position={[0, h / 2, 0]} material={fill}>
        <boxGeometry args={[w, h, d]} />
      </mesh>
    </group>
  )
}

/** 未建的地：翻过的土、四角木桩拉绳、立一块牌子、堆着木料石料，上面浮着蓝图 */
function Site({
  w,
  d,
  ghost,
}: {
  w: number
  d: number
  ghost: { w: number; d: number; h: number }
}) {
  const hw = w / 2 - 0.3
  const hd = d / 2 - 0.3
  const corners: V3[] = [
    [-hw, 0, -hd],
    [hw, 0, -hd],
    [hw, 0, hd],
    [-hw, 0, hd],
  ]
  return (
    <group>
      <Box size={[w - 0.4, 0.03, d - 0.4]} at={[0, 0.015, 0]} color={C.dirt} shadow={false} />
      {corners.map((c, i) => (
        <Box key={i} size={[0.12, 0.8, 0.12]} at={[c[0], 0.4, c[2]]} color={C.wood} />
      ))}
      {/* 绳子 */}
      <Box size={[hw * 2, 0.03, 0.03]} at={[0, 0.62, -hd]} color={C.straw} shadow={false} />
      <Box size={[hw * 2, 0.03, 0.03]} at={[0, 0.62, hd]} color={C.straw} shadow={false} />
      <Box size={[0.03, 0.03, hd * 2]} at={[-hw, 0.62, 0]} color={C.straw} shadow={false} />
      <Box size={[0.03, 0.03, hd * 2]} at={[hw, 0.62, 0]} color={C.straw} shadow={false} />
      {/* 木料 */}
      <group position={[-hw + 1, 0, hd - 0.8]}>
        {[0, 1, 2].map((i) => (
          <Box
            key={i}
            size={[1.6, 0.14, 0.24]}
            at={[0, 0.08 + i * 0.15, i * 0.05]}
            color={C.wood}
          />
        ))}
      </group>
      {/* 石料 */}
      <group position={[hw - 0.9, 0, hd - 0.7]}>
        <Box size={[0.6, 0.4, 0.5]} at={[0, 0.2, 0]} color={C.stone} />
        <Box size={[0.5, 0.35, 0.45]} at={[0.45, 0.18, 0.2]} rot={[0, 0.4, 0]} color={C.stone} />
        <Box size={[0.45, 0.3, 0.4]} at={[0.2, 0.55, 0.05]} rot={[0, 0.2, 0]} color={C.stoneDark} />
      </group>
      <Blueprint {...ghost} />
    </group>
  )
}

// ─── 七栋房子 ─────────────────────────────────────────────────

function Arena({ level }: { level: number }) {
  const rx = 5.4
  const rz = 3.5
  const n = 28
  const ring = useMemo(
    () =>
      Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2
        const x = Math.cos(a) * rx
        const z = Math.sin(a) * rz
        // 切线方向
        const tx = -Math.sin(a) * rx
        const tz = Math.cos(a) * rz
        const len = (Math.hypot(tx, tz) * Math.PI * 2) / n
        return { x, z, rot: -Math.atan2(tz, tx), len, a }
      }),
    [],
  )
  const gate = (a: number) => Math.abs(Math.sin(a)) > 0.97 && level >= 2
  const wallH = level >= 3 ? 1.1 : 0.75
  return (
    <group>
      {/* 沙地 */}
      <mesh
        position={[0, 0.04, 0]}
        scale={[rx, 1, rz]}
        receiveShadow
        material={toon(level >= 3 ? '#e6cf9c' : C.sand)}
      >
        <cylinderGeometry args={[1, 1, 0.08, 40]} />
      </mesh>
      {/* 场心一圈画线 */}
      <mesh
        position={[0, 0.09, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={[1.5, 1, 1]}
        material={toon('#c9ac74')}
      >
        <ringGeometry args={[1.0, 1.12, 32]} />
      </mesh>
      {ring.map((s, i) =>
        gate(s.a) ? null : level === 1 ? (
          // 木栅：一根桩 + 一道横木
          <group key={i} position={[s.x, 0, s.z]} rotation={[0, s.rot, 0]}>
            <Box size={[0.12, 0.9, 0.12]} at={[0, 0.45, 0]} color={C.wood} />
            <Box size={[s.len, 0.08, 0.06]} at={[0, 0.7, 0]} color={C.woodDark} shadow={false} />
            <Box size={[s.len, 0.08, 0.06]} at={[0, 0.35, 0]} color={C.woodDark} shadow={false} />
          </group>
        ) : (
          <group key={i} position={[s.x, 0, s.z]} rotation={[0, s.rot, 0]}>
            <Box size={[s.len + 0.05, wallH, 0.4]} at={[0, wallH / 2, 0]} color={C.stone} />
            <Box size={[s.len + 0.08, 0.12, 0.5]} at={[0, wallH + 0.06, 0]} color={C.stoneDark} />
          </group>
        ),
      )}
      {level >= 2 && (
        <>
          <Torch at={[-rx - 0.6, 0, 0]} brazier h={1.1} light={level >= 3} power={5} />
          <Torch at={[rx + 0.6, 0, 0]} brazier h={1.1} light={level >= 3} power={5} />
        </>
      )}
      {level >= 3 && (
        <>
          {[
            [-3.6, -rz - 0.9],
            [3.6, -rz - 0.9],
            [-3.6, rz + 0.9],
            [3.6, rz + 0.9],
          ].map(([x, z], i) => (
            <group key={i}>
              <Column at={[x, 0, z]} h={3.2} r={0.24} />
              {/* 柱顶金鹰（一只抽象的金色鸟形） */}
              <group position={[x, 3.4, z]}>
                <mesh castShadow material={toon(C.gold, '#b07a10', 0.6)}>
                  <octahedronGeometry args={[0.28, 0]} />
                </mesh>
                <Box size={[0.9, 0.08, 0.2]} at={[0, 0.12, 0]} rot={[0, 0, 0.25]} color={C.gold} />
                <Box size={[0.9, 0.08, 0.2]} at={[0, 0.12, 0]} rot={[0, 0, -0.25]} color={C.gold} />
              </group>
            </group>
          ))}
          <Banner at={[-1.6, 0, -rz - 1.1]} color={C.red} />
          <Banner at={[1.2, 0, -rz - 1.1]} color={C.blue} />
        </>
      )}
    </group>
  )
}

function Seating({ level }: { level: number }) {
  const tiers = level + 1
  const len = level === 1 ? 8 : level === 2 ? 12 : 14
  return (
    <group>
      {/* 台阶从前往后升高：面朝沙场（+z） */}
      {Array.from({ length: tiers }, (_, i) => (
        <Box
          key={i}
          size={[len - i * 0.3, 0.5 * (i + 1), 0.9]}
          at={[0, 0.25 * (i + 1), 1.4 - i * 0.9]}
          color={i % 2 ? C.stoneDark : C.stone}
        />
      ))}
      {level >= 2 && (
        <>
          <Box
            size={[0.5, tiers * 0.5 + 0.4, tiers * 0.9 + 0.2]}
            at={[-len / 2, (tiers * 0.5 + 0.4) / 2, 1.85 - tiers * 0.45]}
            color={C.stoneDark}
          />
          <Box
            size={[0.5, tiers * 0.5 + 0.4, tiers * 0.9 + 0.2]}
            at={[len / 2, (tiers * 0.5 + 0.4) / 2, 1.85 - tiers * 0.45]}
            color={C.stoneDark}
          />
          {/* 看客：几个坐着的小人影 */}
          {[-4, -2.5, -0.8, 1.6, 3.2, 4.6].map((x, i) => (
            <group key={x} position={[x, 0.5 * ((i % 2) + 1) + 0.05, 1.4 - (i % 2) * 0.9]}>
              <Cyl
                r={0.17}
                h={0.5}
                at={[0, 0.25, 0]}
                color={i % 3 ? '#5c6a9c' : '#8c4a3e'}
                seg={6}
              />
              <mesh position={[0, 0.65, 0]} material={toon('#e0b892')}>
                <sphereGeometry args={[0.14, 8, 6]} />
              </mesh>
            </group>
          ))}
        </>
      )}
      {level >= 3 && (
        <>
          {/* 包厢：柱子 + 红顶 */}
          <group position={[0, tiers * 0.5, 1.4 - tiers * 0.9 + 0.6]}>
            <Column at={[-1.3, 0, 0.6]} h={1.8} r={0.14} />
            <Column at={[1.3, 0, 0.6]} h={1.8} r={0.14} />
            <Box size={[3.2, 0.16, 1.8]} at={[0, 1.88, 0]} color={C.red} />
            <Box size={[3.3, 0.1, 0.06]} at={[0, 1.76, 0.92]} color={C.gold} shadow={false} />
          </group>
          {/* 遮阳篷：红白条 */}
          {[-5, -2.5, 2.5, 5].map((x, i) => (
            <group key={x}>
              <Cyl r={0.06} h={3.6} at={[x, 1.8, -1.9]} color={C.woodDark} seg={5} />
              <Box
                size={[2.3, 0.05, 2.6]}
                at={[x, 3.2, -0.7]}
                rot={[0.22, 0, 0]}
                color={i % 2 ? C.cloth : C.red}
              />
            </group>
          ))}
          <Banner at={[-len / 2 - 0.6, 0, 1.6]} color={C.blue} h={3.6} />
          <Banner at={[len / 2 + 0.2, 0, 1.6]} color={C.red} h={3.6} />
        </>
      )}
    </group>
  )
}

function Training({ level }: { level: number }) {
  return (
    <group>
      <Box size={[7.4, 0.05, 5.4]} at={[0, 0.025, 0.2]} color={C.sand} shadow={false} />
      {level >= 3 ? (
        <House w={7} d={2.2} h={2.8} at={[0, 0, -2.1]} windows={4} door />
      ) : level === 2 ? (
        <group>
          {[-3, -1, 1, 3].map((x) => (
            <Column key={x} at={[x, 0, -1.6]} h={2.4} r={0.16} />
          ))}
          <Box size={[7.2, 0.18, 1.8]} at={[0, 2.5, -2.1]} color={C.tileDark} />
          <Box size={[7.2, 2.4, 0.2]} at={[0, 1.2, -2.9]} color={C.plaster} />
        </group>
      ) : (
        <>
          <Palus at={[-2.6, 0, -1.8]} />
          <Palus at={[-1.3, 0, -1.8]} />
        </>
      )}
      <Dummy at={[-1.2, 0, 0.6]} />
      {level >= 2 && <Dummy at={[1.2, 0, 1.4]} rotY={0.4} />}
      <Palus at={[2.6, 0, 0.2]} />
      <Rack at={[2.6, 0, -0.9]} />
      {level >= 2 && <Rack at={[-2.8, 0, 1.8]} rotY={Math.PI / 2} />}
      {level >= 3 && (
        <>
          <Banner at={[-3.7, 0, 2.4]} color={C.blue} />
          <Torch at={[3.6, 0, 2.4]} light power={4} />
        </>
      )}
    </group>
  )
}

function Infirmary({ level }: { level: number }) {
  const w = level === 1 ? 4.2 : level === 2 ? 5.4 : 6.6
  return (
    <group>
      <House
        w={w}
        d={3}
        h={level >= 3 ? 2.9 : 2.4}
        at={[level === 1 ? -1.2 : 0, 0, -1.4]}
        windows={level + 1}
      />
      {/* 药圃 */}
      <group position={[level === 1 ? 2.2 : 2.6, 0, 1.6]}>
        <Box size={[1.6, 0.2, 1]} at={[0, 0.1, 0]} color={C.dirtDark} />
        {[-0.5, 0, 0.5].map((x) => (
          <Bush key={x} at={[x, 0, 0]} r={0.22} />
        ))}
      </group>
      {level >= 2 && (
        <>
          {/* 门廊下两张病床 */}
          <Box size={[w, 0.12, 1.5]} at={[0, 2.3, 0.85]} color={C.cloth} />
          {[-w / 2 + 0.2, w / 2 - 0.2].map((x) => (
            <Cyl key={x} r={0.07} h={2.3} at={[x, 1.15, 1.5]} color={C.wood} seg={5} />
          ))}
          {[-1.4, -0.2].map((x) => (
            <group key={x} position={[x, 0, 0.9]}>
              <Box size={[0.8, 0.4, 1.4]} at={[0, 0.2, 0]} color={C.wood} />
              <Box size={[0.75, 0.1, 1.3]} at={[0, 0.45, 0]} color={C.cloth} />
            </group>
          ))}
        </>
      )}
      {level >= 3 && (
        <>
          {/* 医神杖：金杖 + 盘蛇 */}
          <group position={[-2.6, 0, 2]}>
            <Box size={[0.7, 0.5, 0.7]} at={[0, 0.25, 0]} color={C.stone} />
            <Cyl r={0.06} h={1.8} at={[0, 1.4, 0]} color={C.gold} seg={6} />
            <mesh position={[0, 1.4, 0]} rotation={[Math.PI / 2, 0, 0]} material={toon('#4f9a5a')}>
              <torusGeometry args={[0.16, 0.04, 6, 12]} />
            </mesh>
            <mesh position={[0, 1.8, 0]} rotation={[Math.PI / 2, 0, 0]} material={toon('#4f9a5a')}>
              <torusGeometry args={[0.13, 0.04, 6, 12]} />
            </mesh>
          </group>
          <Torch at={[3.4, 0, 2.3]} brazier h={1} light power={4} />
        </>
      )}
    </group>
  )
}

/** 烟囱冒的烟：几团半透明的球往上飘 */
function Smoke({ at, n = 4 }: { at: V3; n?: number }) {
  const g = useRef<THREE.Group>(null)
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#6b7598',
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      }),
    [],
  )
  useFrame(({ clock }) => driftSmoke(g.current, clock.elapsedTime, n))
  return (
    <group ref={g} position={at}>
      {Array.from({ length: n }, (_, i) => (
        <mesh key={i} material={mat}>
          <icosahedronGeometry args={[0.5, 0]} />
        </mesh>
      ))}
    </group>
  )
}

function Kitchen({ level }: { level: number }) {
  const w = level === 1 ? 3.6 : 5
  return (
    <group>
      <House
        w={w}
        d={3}
        h={2.3}
        at={[-0.8, 0, -1.4]}
        roof={C.tileDark}
        windows={level >= 2 ? 2 : 1}
      />
      <Box size={[0.6, 1.4, 0.6]} at={[-0.8 + w / 2 - 0.7, 3.2, -1.8]} color={C.stoneDark} />
      <Smoke at={[-0.8 + w / 2 - 0.7, 4, -1.8]} />
      {/* 火塘 + 大锅 */}
      <group position={[1.8, 0, 1.2]}>
        <Cyl r={0.6} h={0.25} at={[0, 0.12, 0]} color={C.stoneDark} seg={8} />
        <Cyl
          r={0.35}
          h={0.1}
          at={[0, 0.26, 0]}
          color={C.ember}
          emissive={C.ember}
          glow={2.5}
          seg={8}
        />
        <Cyl r={0.42} top={0.5} h={0.55} at={[0, 0.6, 0]} color="#3b3b44" seg={10} />
        <Torch at={[0, -1.2, 0]} h={1.1} light power={4} />
      </group>
      {level >= 2 && (
        <>
          <Amphorae at={[-2.6, 0, 1.4]} n={5} />
          <Box size={[1.6, 0.8, 0.8]} at={[0, 0.4, 1.6]} color={C.wood} />
        </>
      )}
      {level >= 3 && (
        <group position={[3, 0, -1.6]}>
          {/* 面包炉：半圆顶，炉口发光 */}
          <mesh position={[0, 0, 0]} castShadow material={toon(C.plasterDark)}>
            <sphereGeometry args={[1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
          </mesh>
          <Box
            size={[0.6, 0.45, 0.1]}
            at={[0, 0.3, 0.95]}
            color={C.ember}
            emissive={C.ember}
            glow={2.5}
            shadow={false}
          />
        </group>
      )}
    </group>
  )
}

/** 打铁的火星：几颗亮点从砧上蹦起来 */
function Sparks({ at }: { at: V3 }) {
  const g = useRef<THREE.Group>(null)
  useFrame(({ clock }) => popSparks(g.current, clock.elapsedTime))
  return (
    <group ref={g} position={at}>
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} material={toon('#ffd27a', '#ffb040', 4)}>
          <boxGeometry args={[0.05, 0.05, 0.05]} />
        </mesh>
      ))}
    </group>
  )
}

function Smithy({ level }: { level: number }) {
  return (
    <group>
      {level >= 2 && (
        <House w={4.2} d={2.6} h={2.4} at={[-1.6, 0, -1.7]} roof={C.tileDark} windows={1} />
      )}
      {/* 敞棚：四根柱子 + 斜顶 */}
      <group position={[level >= 2 ? 1.8 : 0, 0, 0.2]}>
        {[
          [-1.4, -1.1],
          [1.4, -1.1],
          [-1.4, 1.1],
          [1.4, 1.1],
        ].map(([x, z]) => (
          <Box
            key={`${x}${z}`}
            size={[0.16, z < 0 ? 2.6 : 2.1, 0.16]}
            at={[x, z < 0 ? 1.3 : 1.05, z]}
            color={C.woodDark}
          />
        ))}
        <Box size={[3.4, 0.12, 2.8]} at={[0, 2.4, 0]} rot={[0.2, 0, 0]} color={C.wood} />
        {/* 炉子 */}
        <Box size={[1.1, 0.9, 0.9]} at={[-0.7, 0.45, -0.6]} color={C.stoneDark} />
        <Box
          size={[0.8, 0.1, 0.6]}
          at={[-0.7, 0.92, -0.6]}
          color={C.ember}
          emissive={C.ember}
          glow={3}
          shadow={false}
        />
        {/* 砧子 */}
        <Box size={[0.3, 0.5, 0.3]} at={[0.6, 0.25, 0.3]} color={C.woodDark} />
        <Box size={[0.7, 0.22, 0.3]} at={[0.6, 0.6, 0.3]} color={C.iron} />
        <Sparks at={[0.6, 0.75, 0.3]} />
        <pointLight
          position={[-0.4, 1.3, 0]}
          color="#ff8a3a"
          intensity={5}
          distance={7}
          decay={1.6}
        />
      </group>
      {level >= 2 && <Rack at={[-1.6, 0, 1.6]} />}
      {level >= 3 && (
        <>
          <Box size={[0.9, 4.6, 0.9]} at={[-3.2, 2.3, -2]} color={C.stoneDark} />
          <Smoke at={[-3.2, 4.7, -2]} n={5} />
          {/* 盔甲架 */}
          <group position={[3.2, 0, 2]}>
            <Cyl r={0.05} h={1.5} at={[0, 0.75, 0]} color={C.woodDark} seg={5} />
            <Cyl r={0.3} top={0.25} h={0.6} at={[0, 1.25, 0]} color={C.iron} seg={8} />
            <mesh position={[0, 1.75, 0]} material={toon(C.gold)}>
              <sphereGeometry args={[0.2, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
            </mesh>
          </group>
          <Banner at={[-0.2, 0, 2.6]} color={C.red} h={2.8} />
        </>
      )}
    </group>
  )
}

function Brothel() {
  return (
    <group>
      <House
        w={4.6}
        d={2.6}
        h={2.6}
        at={[0, 0, -0.3]}
        wall="#f0d2d6"
        roof={C.tileDark}
        windows={3}
      />
      <Torch at={[-2.6, 0, 1.2]} h={1.3} light power={3} />
      <Torch at={[2.6, 0, 1.2]} h={1.3} />
      <Box size={[0.3, 0.3, 0.3]} at={[-1.4, 2.1, 1.0]} color={C.pink} emissive={C.pink} glow={2} />
      <Box size={[0.3, 0.3, 0.3]} at={[1.4, 2.1, 1.0]} color={C.pink} emissive={C.pink} glow={2} />
    </group>
  )
}

/** 选中 / 鼠标悬停时地上亮一圈金框 */
function Frame({ w, d, on, open }: { w: number; d: number; on: boolean; open: boolean }) {
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#ffd36a',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        fog: false,
      }),
    [],
  )
  useFrame(({ clock }) => {
    const base = open ? 0.35 + 0.25 * Math.sin(clock.elapsedTime * 2.2) : 0
    const target = on ? 0.95 : base
    easeOpacity(mat, target)
  })
  const t = 0.14
  return (
    <group position={[0, 0.1, 0]}>
      <mesh position={[0, 0, -d / 2]} material={mat}>
        <boxGeometry args={[w, 0.04, t]} />
      </mesh>
      <mesh position={[0, 0, d / 2]} material={mat}>
        <boxGeometry args={[w, 0.04, t]} />
      </mesh>
      <mesh position={[-w / 2, 0, 0]} material={mat}>
        <boxGeometry args={[t, 0.04, d]} />
      </mesh>
      <mesh position={[w / 2, 0, 0]} material={mat}>
        <boxGeometry args={[t, 0.04, d]} />
      </mesh>
    </group>
  )
}

export function Facility({ k, level, hover }: { k: FacilityKey; level: number; hover: boolean }) {
  const p = PLOTS[k]
  let body: React.ReactNode
  if (level <= 0) body = <Site w={p.w} d={p.d} ghost={GHOST[k]} />
  else if (k === 'arena') body = <Arena level={level} />
  else if (k === 'seating') body = <Seating level={level} />
  else if (k === 'training') body = <Training level={level} />
  else if (k === 'infirmary') body = <Infirmary level={level} />
  else if (k === 'kitchen') body = <Kitchen level={level} />
  else if (k === 'smithy') body = <Smithy level={level} />
  else body = <Brothel />
  return (
    <>
      {body}
      <Frame w={p.w} d={p.d} on={hover} open={level <= 0} />
    </>
  )
}
