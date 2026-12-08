// 拼模型用的小零件和工具：rig.ts（身体）、kit.ts（七个流派的装备）、weapons.ts（武器）共用。

import * as THREE from 'three'
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js'

/**
 * 种类决定法线和高光：皮肤、布、头发、木头 = 平滑（圆润的卡通体积）；
 * 金属、皮革护具 = 分面（硬朗）；polished = 抛光金属（平滑 + 金属高光，肌肉胸甲用）
 */
export type Kind = 'matte' | 'metal' | 'cloth' | 'skin' | 'leather' | 'polished' | 'glow' | 'hair'

/** 三种金属的本色（文档调色板）。shader 按它挑各自的高光色：铁冷白、青铜暖金、黄金浅金 */
export const METAL = { iron: '#D8E2EA', bronze: '#B57A2E', gold: '#F5C451' } as const

/** 烘焙时写进 aMetal：0 非金属 · 1 铁 · 2 青铜 · 3 金 · 4 发光纹 · 5 头发（天使环） */
export function metalCode(kind: Kind, color: THREE.Color): number {
  if (kind === 'hair') return 5
  if (kind === 'glow') return 4
  if (kind !== 'metal' && kind !== 'polished') return 0
  const hex = '#' + color.getHexString().toUpperCase()
  if (hex === METAL.iron) return 1
  if (hex === METAL.gold) return 3
  return 2
}

/**
 * 「材质」在这里只是颜色 + 种类的记号：烘焙时颜色写进顶点色，种类决定法线
 * （皮肤平滑、其余分面）和要不要金属高光。真正渲染的只有 toon.ts 里那一份材质。
 */
export class Mats {
  private cache = new Map<string, THREE.MeshBasicMaterial>()
  get(color: string, kind: Kind = 'matte'): THREE.MeshBasicMaterial {
    const key = `${color}|${kind}`
    let m = this.cache.get(key)
    if (!m) {
      m = new THREE.MeshBasicMaterial({ color })
      m.userData.kind = kind
      this.cache.set(key, m)
    }
    return m
  }
  dispose() {
    for (const m of this.cache.values()) m.dispose()
  }
}

export interface Place {
  p?: [number, number, number]
  r?: [number, number, number]
  s?: [number, number, number]
}

export function part(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  { p, r, s }: Place = {},
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat)
  if (p) m.position.set(...p)
  if (r) m.rotation.set(...r)
  if (s) m.scale.set(...s)
  parent.add(m)
  return m
}

export function joint(
  parent: THREE.Object3D,
  name: string,
  p: [number, number, number],
): THREE.Group {
  const g = new THREE.Group()
  g.name = name
  g.position.set(...p)
  parent.add(g)
  return g
}

/** 低多边形圆柱：上下半径不同，默认 8 棱 */
export const cyl = (rt: number, rb: number, h: number, seg = 8) =>
  new THREE.CylinderGeometry(rt, rb, h, seg, 1)

/** 一圈箍（护臂环、绑带、腰带线）：不封顶的圆柱，套在肢体上看不到两头 */
export const band = (rt: number, rb: number, h: number, seg = 8) =>
  new THREE.CylinderGeometry(rt, rb, h, seg, 1, true)

/** 半球帽：发型、头盔共用 */
export const cap = (r: number, cover = 0.5, seg = 8) =>
  new THREE.SphereGeometry(r, seg, 5, 0, Math.PI * 2, 0, Math.PI * cover)

/**
 * 一节肢体：车床旋转出来的轮廓，中间鼓（肌肉），两头收圆。
 * 原点在关节，向 -Y 长 len；over 是往关节上方多伸出去的一截（插进上一节里，盖住接缝）。
 * profile 给 [沿长度的位置 0~1, 半径] 若干点。
 */
export function limb(len: number, profile: [number, number][], over = 0, tail = 0, seg = 7) {
  const sorted = [...profile].sort((a, b) => b[0] - a[0])
  const first = sorted[sorted.length - 1][1]
  const last = sorted[0][1]
  const pts = [
    new THREE.Vector2(0.001, -len - tail),
    new THREE.Vector2(last * 0.7, -len - tail * 0.6),
    ...sorted.map(([u, r]) => new THREE.Vector2(r, -u * len)),
    new THREE.Vector2(first * 0.75, over * 0.6),
    new THREE.Vector2(0.001, over),
  ]
  return new THREE.LatheGeometry(pts, seg)
}

/** 凸包块面：按给定的点包出一块分面的体积（躯干、骨盆、鼻子都用它） */
export function hull(points: [number, number, number][]): THREE.BufferGeometry {
  return new ConvexGeometry(points.map((p) => new THREE.Vector3(...p)))
}

/** 左右对称的点：给右半边，自动镜像出左半边（x=0 的点只留一个） */
export function mirrorPts(half: [number, number, number][]): [number, number, number][] {
  const out: [number, number, number][] = []
  for (const [x, y, z] of half) {
    out.push([x, y, z])
    if (x !== 0) out.push([-x, y, z])
  }
  return out
}

export function mix(a: string, b: string, t: number): string {
  return '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()
}

const Z = new THREE.Vector3(0, 0, 1)

/**
 * 鬃毛 / 鳞片状的盔缨：沿一条弧线排一串互相压着的长椭球，每一簇顺着弧线朝后。
 * 有厚度、侧面看是一道弧，而不是一块方板。pts 是弧线的控制点（父节点坐标）。
 */
export function mane(
  parent: THREE.Object3D,
  pts: [number, number, number][],
  mat: THREE.Material,
  { count = 9, r = 0.03, width = 0.75, taper = 0.55 } = {},
): void {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)))
  const geo = new THREE.SphereGeometry(1, 5, 3)
  for (let i = 0; i < count; i++) {
    const u = count === 1 ? 0 : i / (count - 1)
    const p = curve.getPointAt(u)
    const t = curve.getTangentAt(u)
    const rr = r * (1 - taper * Math.abs(u - 0.35))
    const m = part(parent, geo.clone(), mat, { p: [p.x, p.y, p.z] })
    m.quaternion.setFromUnitVectors(Z, t.clone().negate())
    m.scale.set(rr * width, rr * 1.15, rr * 2.4)
  }
  geo.dispose()
}

/** 一块有厚度的弧形板（盾面、护胫、盔檐）：圆弧截面沿 Y 拉出高度 h；凸面朝 +Z，弧心在 (0,0,-R) */
export function curvedBoard(R: number, arc: number, h: number, thick: number, seg = 8) {
  const shape = new THREE.Shape()
  const a0 = -arc / 2
  for (let i = 0; i <= seg; i++) {
    const a = a0 + (arc * i) / seg
    const x = Math.sin(a) * (R + thick)
    const z = Math.cos(a) * (R + thick)
    if (i === 0) shape.moveTo(x, z)
    else shape.lineTo(x, z)
  }
  for (let i = seg; i >= 0; i--) {
    const a = a0 + (arc * i) / seg
    shape.lineTo(Math.sin(a) * R, Math.cos(a) * R)
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false })
  // shape 在 XY 平面、沿 Z 拉伸：转成「截面在 XZ、高度沿 Y」，再把弧心挪到 (0,0,-R)
  g.rotateX(Math.PI / 2)
  g.translate(0, h / 2, -R)
  return g
}

/** 把一圈圈等点数的环连成一个封口的曲面（躯干、衣服） */
export function loft(rings: THREE.Vector3[][]): THREE.BufferGeometry {
  const n = rings[0].length
  const pos: number[] = []
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) =>
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
  for (let i = 0; i < rings.length - 1; i++) {
    const r0 = rings[i]
    const r1 = rings[i + 1]
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n
      tri(r0[j], r0[k], r1[j])
      tri(r0[k], r1[k], r1[j])
    }
  }
  // 两头用中心点扇形封口
  for (const [ring, flip] of [
    [rings[0], true],
    [rings[rings.length - 1], false],
  ] as const) {
    const c = ring.reduce((acc, p) => acc.add(p), new THREE.Vector3()).divideScalar(n)
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n
      if (flip) tri(c, ring[k], ring[j])
      else tri(c, ring[j], ring[k])
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
}

/**
 * 一簇发束：沿曲线收尖的扁管子。截面是椭圆 —— 宽 w（贴着头皮的那个方向）、厚 th（离开头皮的方向），
 * 到发尖收成一点。center 是头的中心：用它判断哪边是「离开头皮」。
 * 头发、飘带、布尾都可以用。
 */
export function strand(
  pts: THREE.Vector3[],
  w: number,
  th: number,
  center: THREE.Vector3,
  { seg = 6, radial = 5, power = 0.9 } = {},
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal')
  const pos: number[] = []
  const rings: THREE.Vector3[][] = []
  for (let i = 0; i <= seg; i++) {
    const u = i / seg
    const p = curve.getPointAt(u)
    const t = curve.getTangentAt(u).normalize()
    const out = p.clone().sub(center)
    out.addScaledVector(t, -out.dot(t))
    if (out.lengthSq() < 1e-8) out.set(0, 0, 1)
    out.normalize()
    const side = new THREE.Vector3().crossVectors(t, out).normalize()
    const k = Math.pow(1 - u, power) * 0.97 + 0.03 * (1 - u)
    const ring: THREE.Vector3[] = []
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * Math.PI * 2
      ring.push(
        p
          .clone()
          .addScaledVector(side, Math.cos(a) * w * k)
          .addScaledVector(out, Math.sin(a) * th * k),
      )
    }
    rings.push(ring)
  }
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) =>
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
  for (let i = 0; i < seg; i++) {
    for (let j = 0; j < radial; j++) {
      const k = (j + 1) % radial
      const a = rings[i][j]
      const b = rings[i][k]
      const c = rings[i + 1][j]
      const d = rings[i + 1][k]
      tri(a, c, b)
      tri(b, c, d)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
}
