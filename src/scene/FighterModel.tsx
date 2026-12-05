// 一个斗士的 3D 模型。模型由 rig.ts 用代码现拼，姿势每帧由 poseAt 算出来。

import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'

import type { WeaponType } from '../data/weapons'
import type { FighterLook } from './fighter/look'
import { applyPose, type PoseState } from './fighter/pose'
import { buildRig, disposeRig } from './fighter/rig'

interface Props {
  look: FighterLook
  weapon: WeaponType
  /** 给定当前时钟（秒），返回这一帧的姿势 */
  poseAt: (time: number) => PoseState
  position?: [number, number, number]
  rotationY?: number
}

export function FighterModel({ look, weapon, poseAt, position, rotationY = 0 }: Props) {
  const rig = useMemo(() => buildRig(look, weapon), [look, weapon])
  useEffect(() => () => disposeRig(rig), [rig])
  useFrame(({ clock }) => applyPose(rig, poseAt(clock.elapsedTime)))
  return <primitive object={rig.root} position={position} rotation-y={rotationY} />
}
