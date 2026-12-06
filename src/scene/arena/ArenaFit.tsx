// 竞技场取景：镜头方向不动，按全部存活斗士的包围盒算目标点和距离，四边留 10%。
// 和 AutoFrame 不同，这里可以往里推（手机竖屏时人少就靠近）。

import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'

const MARGIN = 0.1

export function ArenaFit({ boxes }: { boxes: () => THREE.Box3[] }) {
  const get = useThree((s) => s.get)
  useFrame(() => {
    const list = boxes()
    if (!list.length) return
    const { camera, controls, size } = get()
    const ctl = controls as unknown as { target: THREE.Vector3; update?: () => void } | null
    if (!ctl?.target) return
    const cam = camera as THREE.PerspectiveCamera
    const box = new THREE.Box3()
    for (const b of list) box.union(b)
    const dir = cam.position.clone().sub(ctl.target).normalize()
    const target = box.getCenter(new THREE.Vector3())
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize()
    const up = new THREE.Vector3().crossVectors(dir, right).normalize()
    const tanV = Math.tan((cam.fov * Math.PI) / 360) * (1 - 2 * MARGIN)
    const tanH = tanV * (size.width / size.height)
    // 每个角：横向 / 纵向要的距离，加上它往镜头凸出来的那一截
    let need = 0
    for (let i = 0; i < 8; i++) {
      const c = new THREE.Vector3(
        i & 1 ? box.max.x : box.min.x,
        i & 2 ? box.max.y : box.min.y,
        i & 4 ? box.max.z : box.min.z,
      ).sub(target)
      const z = c.dot(dir)
      need = Math.max(need, Math.abs(c.dot(right)) / tanH + z, Math.abs(c.dot(up)) / tanV + z)
    }
    ctl.target.copy(target)
    cam.position.copy(target).addScaledVector(dir, need)
  })
  return null
}
