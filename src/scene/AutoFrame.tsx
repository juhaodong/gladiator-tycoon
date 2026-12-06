// 自动取景：按场上所有斗士当前动作的包围盒（头、手、脚、刃尖、手里的东西）把镜头退到能装下，
// 四周留 10% 边距。只往外退、不往里推：站着不动时就是原来的机位。
//
// 包围盒「长得快、缩得慢」：出手扑出去时镜头立刻跟上，收招后 0.6 秒才慢慢回来，不晃。
// 只改镜头离目标点的距离和目标点的水平位置，方向不动（不和手指转视角抢）。

import { useFrame, useThree } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'

import { FRAME_FOCUS, LIVE_BOXES, LIVE_RIGS } from './stage'

const MARGIN = 0.1
const v = new THREE.Vector3()

interface Env {
  min: THREE.Vector3
  max: THREE.Vector3
}

export function AutoFrame({ enabled = true }: { enabled?: boolean }) {
  const get = useThree((s) => s.get)
  const base = useRef<{ dist: number; target: THREE.Vector3 } | null>(null)
  const env = useRef<Env | null>(null)
  const last = useRef(0)
  const gen = useRef(FRAME_FOCUS.gen)
  useFrame(({ clock }) => {
    if (!enabled || LIVE_RIGS.size + LIVE_BOXES.size === 0) return
    const { camera, controls, size } = get()
    const ctl = controls as unknown as { target: THREE.Vector3; update?: () => void } | null
    if (!ctl?.target) return
    const cam = camera as THREE.PerspectiveCamera
    if (!base.current) {
      base.current = { dist: cam.position.distanceTo(ctl.target), target: ctl.target.clone() }
    }
    // 这一帧的包围盒
    const box = new THREE.Box3()
    for (const r of LIVE_RIGS) {
      r.root.updateMatrixWorld(true)
      const pts: (THREE.Object3D | undefined)[] = [
        r.head,
        r.armL.end,
        r.armR.end,
        r.legL.end,
        r.legR.end,
        r.tip,
        r.held,
      ]
      for (const o of pts) if (o) box.expandByPoint(o.getWorldPosition(v))
      // 头顶的盔缨、脚底
      r.head.getWorldPosition(v)
      box.expandByPoint(v.add(new THREE.Vector3(0, 0.3 * r.root.scale.y, 0)))
      r.root.getWorldPosition(v)
      box.expandByPoint(v)
    }
    for (const f of LIVE_BOXES) f(box)
    if (box.isEmpty()) return
    // 长得快、缩得慢
    const dt = Math.min(0.1, Math.max(0, clock.elapsedTime - last.current))
    last.current = clock.elapsedTime
    // 硬切：焦点换了就直接用这一帧的包围盒
    if (gen.current !== FRAME_FOCUS.gen) {
      gen.current = FRAME_FOCUS.gen
      env.current = null
    }
    if (!env.current) env.current = { min: box.min.clone(), max: box.max.clone() }
    const e = env.current
    const k = 1 - Math.exp(-dt / 0.6)
    e.min.set(
      box.min.x < e.min.x ? box.min.x : e.min.x + (box.min.x - e.min.x) * k,
      box.min.y < e.min.y ? box.min.y : e.min.y + (box.min.y - e.min.y) * k,
      box.min.z < e.min.z ? box.min.z : e.min.z + (box.min.z - e.min.z) * k,
    )
    e.max.set(
      box.max.x > e.max.x ? box.max.x : e.max.x + (box.max.x - e.max.x) * k,
      box.max.y > e.max.y ? box.max.y : e.max.y + (box.max.y - e.max.y) * k,
      box.max.z > e.max.z ? box.max.z : e.max.z + (box.max.z - e.max.z) * k,
    )
    // 镜头方向不动；看包围盒 8 个角在镜头坐标里的范围，算需要退多远
    const dir = cam.position.clone().sub(ctl.target).normalize()
    const center = e.min.clone().add(e.max).multiplyScalar(0.5)
    const target = base.current.target.clone()
    target.x = center.x
    target.z = center.z
    target.y = Math.max(base.current.target.y, center.y * 0.9)
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize()
    const up = new THREE.Vector3().crossVectors(dir, right).normalize()
    const tanV = Math.tan((cam.fov * Math.PI) / 360) * (1 - 2 * MARGIN)
    const tanH = tanV * (size.width / size.height)
    let need = base.current.dist
    for (let i = 0; i < 8; i++) {
      const c = new THREE.Vector3(
        i & 1 ? e.max.x : e.min.x,
        i & 2 ? e.max.y : e.min.y,
        i & 4 ? e.max.z : e.min.z,
      ).sub(target)
      const x = Math.abs(c.dot(right))
      const y = Math.abs(c.dot(up))
      const z = c.dot(dir) // 往镜头方向凸出来的那一截，镜头要再退这么多
      need = Math.max(need, x / tanH + z, y / tanV + z)
    }
    ctl.target.copy(target)
    cam.position.copy(target).addScaledVector(dir, need)
  })
  return null
}
