/**
 * 战场上的地形（docs/02 §1.5）：立柱、高台、沙坑。纯表现，位置从开场事件里读。
 * 画法跟竞技场一套：赛璐璐二分明暗，代码拼的低模。
 */

import { MToonMaterial } from '@pixiv/three-vrm'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'

import type { TerrainCell } from '../../models/Battle'
import { PLATFORM_H } from './terrainHeight'

function toon(base: string, shade: string) {
  return new MToonMaterial({
    color: new THREE.Color(base),
    shadeColorFactor: new THREE.Color(shade),
    shadingToonyFactor: 0.95,
    shadingShiftFactor: -0.1,
  })
}

export function Terrain3D({
  cells,
  toWorld,
  pillarOff,
}: {
  cells: readonly TerrainCell[]
  toWorld: (x: number, y: number) => [number, number]
  /** 第 i 根立柱这一帧不画（交锋画面里挡在前景的）；下标按 cells 里立柱出现的顺序 */
  pillarOff?: readonly boolean[]
}) {
  const pillars = useRef<(THREE.Group | null)[]>([])
  useFrame(() => {
    pillars.current.forEach((g, i) => {
      if (g) g.visible = !pillarOff?.[i]
    })
  })
  const mats = useMemo(
    () => ({
      stone: toon('#E9DCC6', '#A892A6'),
      cap: toon('#F4EAD6', '#B9A2B4'),
      wood: toon('#B98A56', '#7A5236'),
      woodDark: toon('#8A6440', '#5A3E30'),
      pit: new THREE.MeshBasicMaterial({
        color: '#7A5A3A',
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      }),
      pitRim: new THREE.MeshBasicMaterial({
        color: '#5A3E2A',
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
      }),
    }),
    [],
  )
  const geo = useMemo(
    () => ({
      shaft: new THREE.CylinderGeometry(0.3, 0.34, 2.2, 12).translate(0, 1.3, 0),
      base: new THREE.BoxGeometry(0.86, 0.2, 0.86).translate(0, 0.1, 0),
      capital: new THREE.BoxGeometry(0.8, 0.22, 0.8).translate(0, 2.51, 0),
      deck: new THREE.BoxGeometry(0.98, 0.08, 0.98).translate(0, PLATFORM_H - 0.04, 0),
      skirt: new THREE.BoxGeometry(0.9, PLATFORM_H - 0.08, 0.9).translate(
        0,
        (PLATFORM_H - 0.08) / 2,
        0,
      ),
      pit: new THREE.PlaneGeometry(0.98, 0.98).rotateX(-Math.PI / 2),
      rim: new THREE.PlaneGeometry(0.62, 0.62).rotateX(-Math.PI / 2),
    }),
    [],
  )
  let nth = 0
  return (
    <>
      {cells.map((c, i) => {
        const [x, z] = toWorld(c.pos[0], c.pos[1])
        if (c.kind === 'pillar') {
          const k = nth++
          return (
            <group
              key={i}
              position={[x, 0, z]}
              ref={(g) => {
                pillars.current[k] = g
              }}
            >
              <mesh geometry={geo.base} material={mats.cap} castShadow receiveShadow />
              <mesh geometry={geo.shaft} material={mats.stone} castShadow receiveShadow />
              <mesh geometry={geo.capital} material={mats.cap} castShadow />
            </group>
          )
        }
        if (c.kind === 'platform')
          return (
            <group key={i} position={[x, 0, z]}>
              <mesh geometry={geo.deck} material={mats.wood} castShadow receiveShadow />
              <mesh geometry={geo.skirt} material={mats.woodDark} castShadow />
            </group>
          )
        return (
          <group key={i} position={[x, 0, z]}>
            <mesh geometry={geo.pit} material={mats.pit} position-y={0.014} />
            <mesh geometry={geo.rim} material={mats.pitRim} position-y={0.016} />
          </group>
        )
      })}
    </>
  )
}
