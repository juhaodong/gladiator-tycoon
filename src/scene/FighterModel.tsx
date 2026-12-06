// 一个斗士的 3D 模型。模型由 rig.ts 用代码现拼，姿势每帧由 poseAt 算出来。
// 脚下垫一张接触阴影贴片（任何画质都开）：脚不再像悬在沙上。

import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'

import type { WeaponType } from '../data/weapons'
import type { FighterLook } from './fighter/look'
import { applyHero } from './fighter/hero'
import { applyPose, type PoseState } from './fighter/pose'
import { buildRig, disposeRig, setHatch } from './fighter/rig'
import { contactShadowTexture, SILHOUETTE } from './toon'

const wp = new THREE.Vector3()

interface Props {
  look: FighterLook
  weapon: WeaponType
  /** 给定当前时钟（秒），返回这一帧的姿势 */
  poseAt: (time: number) => PoseState
  position?: [number, number, number]
  rotationY?: number
  /** 定格亮相：动作系统跑完后，关节覆盖成这个流派的静止造型 */
  hero?: boolean | 'portrait'
}

export function FighterModel({ look, weapon, poseAt, position, rotationY = 0, hero }: Props) {
  const rig = useMemo(() => buildRig(look, weapon), [look, weapon])
  useEffect(() => () => disposeRig(rig), [rig])
  useFrame(({ clock, camera, size }) => {
    applyPose(rig, poseAt(clock.elapsedTime))
    // 排线强度：人在屏幕上矮于 60px 就关掉，110px 以上全开；描边在 220px 以下按比例变细（最细一半）
    rig.root.getWorldPosition(wp)
    const cam = camera as THREE.PerspectiveCamera
    const dist = Math.max(0.1, cam.position.distanceTo(wp))
    const px = (1.85 * look.height * size.height) / (2 * Math.tan((cam.fov * Math.PI) / 360) * dist)
    setHatch(rig, Math.min(1, Math.max(0, (px - 60) / 50)), Math.min(1, Math.max(0.5, px / 220)))
    if (hero) applyHero(rig, hero === 'portrait', camera.position)
  })
  const shadow = contactShadowTexture()
  return (
    <group position={position} rotation-y={rotationY}>
      <primitive object={rig.root} />
      {SILHOUETTE.value === 0 && (
        <mesh rotation-x={-Math.PI / 2} position-y={0.012} renderOrder={1}>
          <planeGeometry args={[1.1 * look.bulk, 1.1 * look.bulk]} />
          <meshBasicMaterial map={shadow} transparent depthWrite={false} />
        </mesh>
      )}
    </group>
  )
}
