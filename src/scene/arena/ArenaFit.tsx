// 竞技场取景：镜头方向不动，按全部存活斗士投影到屏幕上的范围取景——四边留 10%，
// 范围的中心对准画面中心（透视下近大远小，直接对包围盒中心会偏，所以在屏幕空间里迭代）。
// 可以往里推（手机竖屏时尽量把人放大）。

import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'

const MARGIN = 0.1
const v = new THREE.Vector3()

export function ArenaFit({ boxes }: { boxes: () => THREE.Box3[] }) {
  const get = useThree((s) => s.get)
  useFrame(() => {
    const list = boxes()
    if (!list.length) return
    const { camera, controls } = get()
    const ctl = controls as unknown as { target: THREE.Vector3 } | null
    if (!ctl?.target) return
    const cam = camera as THREE.PerspectiveCamera
    const pts: THREE.Vector3[] = []
    const all = new THREE.Box3()
    for (const b of list) {
      all.union(b)
      for (let i = 0; i < 8; i++)
        pts.push(
          new THREE.Vector3(
            i & 1 ? b.max.x : b.min.x,
            i & 2 ? b.max.y : b.min.y,
            i & 4 ? b.max.z : b.min.z,
          ),
        )
    }
    const dir = cam.position.clone().sub(ctl.target).normalize()
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize()
    const up = new THREE.Vector3().crossVectors(dir, right).normalize()
    const target = all.getCenter(new THREE.Vector3())
    let dist = all.getSize(v).length()
    const lim = 1 - 2 * MARGIN
    const tanV = Math.tan((cam.fov * Math.PI) / 360)
    const tanH = tanV * cam.aspect
    // 屏幕空间迭代：先把范围的中心挪到画面中心，再按最紧的一边缩放距离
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
      const cx = (x0 + x1) / 2
      const cy = (y0 + y1) / 2
      const k = Math.max((x1 - x0) / 2, (y1 - y0) / 2) / lim
      target.addScaledVector(right, cx * dist * tanH).addScaledVector(up, cy * dist * tanV)
      dist *= 0.5 + 0.5 * k
      if (Math.abs(cx) < 0.003 && Math.abs(cy) < 0.003 && Math.abs(k - 1) < 0.003) break
    }
    ctl.target.copy(target)
    cam.position.copy(target).addScaledVector(dir, dist)
  })
  return null
}
