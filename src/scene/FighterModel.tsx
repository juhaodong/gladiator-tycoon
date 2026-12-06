// 一个斗士的 3D 模型。模型由 rig.ts 用代码现拼，姿势每帧由 poseAt 算出来。
// 脚下垫一张接触阴影贴片（任何画质都开）：脚不再像悬在沙上。

import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'

import type { WeaponType } from '../data/weapons'
import type { FighterLook } from './fighter/look'
import { applyHero, heroBreath } from './fighter/hero'
import { applyPose, type PoseState } from './fighter/pose'
import { buildRig, disposeRig, setHatch, TEAM_COLOR } from './fighter/rig'
import { AttackFx } from './fx'
import { LIVE_RIGS } from './stage'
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
  /** 出手特效（刀光、速度线、火花、拟声字）；dur = 一招多少秒；impact = 由它触发全屏冲击帧和推镜 */
  fx?: { dur: number; impact?: boolean }
}

export function FighterModel({ look, weapon, poseAt, position, rotationY = 0, hero, fx }: Props) {
  const last = useRef<PoseState | null>(null)
  const rig = useMemo(() => buildRig(look, weapon), [look, weapon])
  useEffect(() => {
    LIVE_RIGS.add(rig)
    return () => {
      LIVE_RIGS.delete(rig)
      disposeRig(rig)
    }
  }, [rig])
  useFrame(({ clock, camera, size }) => {
    const s = poseAt(clock.elapsedTime)
    last.current = s
    applyPose(rig, s)
    // 排线强度：人在屏幕上矮于 60px 就关掉，110px 以上全开；描边在 220px 以下按比例变细（最细一半）
    rig.root.getWorldPosition(wp)
    const cam = camera as THREE.PerspectiveCamera
    const dist = Math.max(0.1, cam.position.distanceTo(wp))
    const px = (1.85 * look.height * size.height) / (2 * Math.tan((cam.fov * Math.PI) / 360) * dist)
    setHatch(rig, Math.min(1, Math.max(0, (px - 60) / 50)), Math.min(1, Math.max(0.5, px / 220)))
    if (hero) {
      applyHero(rig, hero === 'portrait', camera.position)
      if (hero === true) heroBreath(rig, s.time)
    }
  })
  const shadow = contactShadowTexture()
  return (
    <>
      {fx && (
        <AttackFx
          rig={rig}
          pose={() => last.current}
          dur={fx.dur}
          team={look.team ? TEAM_COLOR[look.team] : look.cloth}
          impact={fx.impact}
        />
      )}
      <group position={position} rotation-y={rotationY}>
        <primitive object={rig.root} />
        {SILHOUETTE.value === 0 && (
          <mesh rotation-x={-Math.PI / 2} position-y={0.012} renderOrder={1}>
            <planeGeometry args={[1.1 * look.bulk, 1.1 * look.bulk]} />
            <meshBasicMaterial map={shadow} transparent depthWrite={false} />
          </mesh>
        )}
      </group>
    </>
  )
}
