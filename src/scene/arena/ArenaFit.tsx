// 竞技场取景：镜头方向不动，按斗士投影到屏幕上的范围取景（透视下近大远小，在屏幕空间里迭代）。
//
// - 全景：全部存活斗士落在 frame 指定的窗口里（默认：左右各留 10%，上方 10%~60%——
//   手机竖屏下方那块留给战报和看台情绪条）。
// - 出招特写：focus() 给出攻防两人的包围盒和权重 w（0..1，调用方负责缓动），
//   两人占画面宽约 60%；镜头在全景和特写两个解之间按 w 插值，所以推拉是连续的。

import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'

/** 屏幕窗口：x 从左、y 从上，都是 0..1 */
export interface FitWindow {
  x: [number, number]
  y: [number, number]
}
const FULL_WINDOW: FitWindow = { x: [0.1, 0.9], y: [0.1, 0.6] }
const DUEL_WINDOW: FitWindow = { x: [0.2, 0.8], y: [0.12, 0.66] }

const v = new THREE.Vector3()
const Y = new THREE.Vector3(0, 1, 0)

function corners(list: THREE.Box3[]) {
  const pts: THREE.Vector3[] = []
  for (const b of list)
    for (let i = 0; i < 8; i++)
      pts.push(
        new THREE.Vector3(
          i & 1 ? b.max.x : b.min.x,
          i & 2 ? b.max.y : b.min.y,
          i & 4 ? b.max.z : b.min.z,
        ),
      )
  return pts
}

/** 镜头方向 dir 下，让 list 正好装进窗口 win 的目标点和距离 */
function solve(
  cam: THREE.PerspectiveCamera,
  dir: THREE.Vector3,
  list: THREE.Box3[],
  win: FitWindow,
) {
  const pts = corners(list)
  const all = new THREE.Box3()
  for (const b of list) all.union(b)
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize()
  const up = new THREE.Vector3().crossVectors(dir, right).normalize()
  const target = all.getCenter(new THREE.Vector3())
  let dist = Math.max(2, all.getSize(v).length())
  const tanV = Math.tan((cam.fov * Math.PI) / 360)
  const tanH = tanV * cam.aspect
  // 窗口换成 NDC
  const wx0 = win.x[0] * 2 - 1
  const wx1 = win.x[1] * 2 - 1
  const wy0 = 1 - win.y[1] * 2
  const wy1 = 1 - win.y[0] * 2
  for (let it = 0; it < 30; it++) {
    cam.position.copy(target).addScaledVector(dir, dist)
    cam.lookAt(target)
    cam.updateMatrixWorld()
    let x0 = Infinity
    let x1 = -Infinity
    let y0 = Infinity
    let y1 = -Infinity
    for (const p of pts) {
      v.copy(p).project(cam)
      x0 = Math.min(x0, v.x)
      x1 = Math.max(x1, v.x)
      y0 = Math.min(y0, v.y)
      y1 = Math.max(y1, v.y)
    }
    const dx = (x0 + x1) / 2 - (wx0 + wx1) / 2
    const dy = (y0 + y1) / 2 - (wy0 + wy1) / 2
    const k = Math.max((x1 - x0) / (wx1 - wx0), (y1 - y0) / (wy1 - wy0))
    target.addScaledVector(right, dx * dist * tanH).addScaledVector(up, dy * dist * tanV)
    dist *= 0.5 + 0.5 * k
    if (Math.abs(dx) < 0.003 && Math.abs(dy) < 0.003 && Math.abs(k - 1) < 0.003) break
  }
  return { target, dist }
}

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
