// 竞技场取景：镜头方向不动，按斗士投影到屏幕上的范围取景（透视下近大远小，在屏幕空间里迭代）。
//
// - 全景：全部存活斗士落在 frame 指定的窗口里（默认：左右各留 10%，上方 10%~60%——
//   手机竖屏下方那块留给战报和看台情绪条）。
// - 出招特写：focus() 给出攻防两人的包围盒和权重 w（0..1，调用方负责缓动），
//   两人占画面宽约 60%；镜头在全景和特写两个解之间按 w 插值，所以推拉是连续的。

import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'

import { type FitWindow, solve } from './fit'

export type { FitWindow }
const Y = new THREE.Vector3(0, 1, 0)
const FULL_WINDOW: FitWindow = { x: [0.1, 0.9], y: [0.1, 0.6] }
const DUEL_WINDOW: FitWindow = { x: [0.2, 0.8], y: [0.12, 0.66] }

export function ArenaFit({
  boxes,
  focus,
  frame = FULL_WINDOW,
  duel = DUEL_WINDOW,
  pitches,
  allowed,
}: {
  /** 全部存活斗士 */
  boxes: () => THREE.Box3[]
  /** 出招特写：攻防两人 + 推近的权重（已缓动） */
  focus?: () => {
    boxes: THREE.Box3[]
    w: number
    /** 镜头放在这里看这两人会不会被别人挡住；挡住就绕场地转（最多 ±30°）找一条看得清的视线 */
    blocked?: (cam: THREE.Vector3) => boolean
  } | null
  frame?: FitWindow
  duel?: FitWindow
  /**
   * 镜头被建筑挡住时换俯角：从低到高试这些俯角（弧度），第一个让 allowed(镜头位置) 成立的就用。
   * 不给就保持镜头当前的方向。
   */
  pitches?: number[]
  allowed?: (p: THREE.Vector3) => boolean
}) {
  const get = useThree((s) => s.get)
  useFrame(() => {
    const list = boxes()
    if (!list.length) return
    const { camera, controls } = get()
    const ctl = controls as unknown as { target: THREE.Vector3 } | null
    if (!ctl?.target) return
    const cam = camera as THREE.PerspectiveCamera
    let dir = cam.position.clone().sub(ctl.target).normalize()
    let wide = solve(cam, dir, list, frame)
    if (pitches && allowed) {
      // 方位角不动，俯角从低往高试
      const az = Math.atan2(dir.x, dir.z)
      for (const p of pitches) {
        const d = new THREE.Vector3(
          Math.sin(az) * Math.cos(p),
          Math.sin(p),
          Math.cos(az) * Math.cos(p),
        )
        const s = solve(cam, d, list, frame)
        dir = d
        wide = s
        if (allowed(s.target.clone().addScaledVector(d, s.dist))) break
      }
    }
    const f = focus?.()
    if (f && f.w > 0.001) {
      let fd = dir
      let near = solve(cam, dir, f.boxes, duel)
      if (f.blocked) {
        for (const deg of [0, 12, -12, 22, -22, 30, -30]) {
          const d = dir.clone().applyAxisAngle(Y, (deg * Math.PI) / 180)
          const s = solve(cam, d, f.boxes, duel)
          if (!f.blocked(s.target.clone().addScaledVector(d, s.dist))) {
            fd = d
            near = s
            break
          }
        }
      }
      wide.target.lerp(near.target, f.w)
      wide.dist += (near.dist - wide.dist) * f.w
      dir = dir.clone().lerp(fd, f.w).normalize()
    }
    ctl.target.copy(wide.target)
    cam.position.copy(wide.target).addScaledVector(dir, wide.dist)
  })
  return null
}
