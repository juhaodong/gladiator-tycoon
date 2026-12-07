// 取景求解（ArenaFit 和战斗镜头共用）：镜头方向不动，让一组包围盒正好落在屏幕窗口里。

import * as THREE from 'three'

/** 屏幕窗口：x 从左、y 从上，都是 0..1 */
export interface FitWindow {
  x: [number, number]
  y: [number, number]
}

const v = new THREE.Vector3()

export function corners(list: THREE.Box3[]) {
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
export function solve(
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
