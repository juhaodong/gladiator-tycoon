// 鱼盔斗士（murmillo）装备：代码生成，挂在 VRM 的标准化骨骼上。
//
// 标准化骨骼静止时是 T-pose、轴和世界对齐，所以零件按「T-pose 世界坐标」摆，
// 再减去骨骼的世界位置当局部偏移。身体尺寸（胸围、臂粗、腿粗、头发外廓）从底模网格里量，
// 换底模时装备自己贴合。
//
// 材质用二次元头部原型那套二分着色 + 屏幕等宽描边，和 VRM 的 MToon 观感一致。

import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { VRM, VRMHumanBoneName } from '@pixiv/three-vrm'

import { MToonMaterial } from '@pixiv/three-vrm'
import { outlineMat } from '../anime/head'
import { applyVrmPose, type VrmPose } from './pose'

// 描边：和底模 MToon 的描边同色系（深褐，不是纯黑），细
const INK = '#2E211C'

interface Paint {
  base: string
  shade: string
  /** 金属：叠 matcap 细高光带 */
  metal?: boolean
}
// 阴影色手挑：古铜阴影偏红褐，钢阴影偏蓝灰，亚麻阴影偏冷紫灰（和暖色皮肤拉开）
const BRONZE: Paint = { base: '#B07A3A', shade: '#6B3F24', metal: true }
const STEEL: Paint = { base: '#A9B6C6', shade: '#4A5468', metal: true }
const LINEN: Paint = { base: '#EFE9DC', shade: '#A49CA6' }
const LEATHER: Paint = { base: '#6E4326', shade: '#3A2114' }

function teamPaint(team: string): Paint {
  const c = new THREE.Color(team)
  const hsl = { h: 0, s: 0, l: 0 }
  c.getHSL(hsl)
  const shade = new THREE.Color().setHSL((hsl.h + 0.97) % 1, Math.min(1, hsl.s * 1.05), hsl.l * 0.5)
  return { base: `#${c.getHexString()}`, shade: `#${shade.getHexString()}` }
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!] as const
}
function tex(c: HTMLCanvasElement, repeatX = 1) {
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = THREE.RepeatWrapping
  t.repeat.x = repeatX
  t.anisotropy = 4
  return t
}

// matcap：只要一道细的硬边高光带（二次元金属），不要大片白
let METAL_CAP: THREE.Texture | null = null
function metalCap(): THREE.Texture {
  if (METAL_CAP) return METAL_CAP
  const [c, g] = canvas(128, 128)
  g.fillStyle = '#000'
  g.fillRect(0, 0, 128, 128)
  g.strokeStyle = '#fff'
  g.lineWidth = 3
  g.beginPath()
  g.arc(64, 96, 64, Math.PI * 1.25, Math.PI * 1.75)
  g.stroke()
  g.strokeStyle = '#555'
  g.lineWidth = 3
  g.beginPath()
  g.arc(64, 30, 60, Math.PI * 0.25, Math.PI * 0.75)
  g.stroke()
  METAL_CAP = tex(c)
  return METAL_CAP
}

/**
 * 金属板贴图（白底，乘材质色）：两道刻线、一排铆钉、边缘磨损、几道划痕。
 * u 绕一圈、v 沿板宽（0 = 下沿、1 = 上沿）。
 */
const PLATE = new Map<string, THREE.Texture>()
function plateTex(kind: 'band' | 'plate' | 'dome', repeatX = 1): THREE.Texture {
  const k = `${kind}|${repeatX}`
  let t = PLATE.get(k)
  if (t) return t
  const W = 256
  const H = 128
  const [c, g] = canvas(W, H)
  g.fillStyle = '#fff'
  g.fillRect(0, 0, W, H)
  // 轻微的明暗起伏（锻打痕）
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(0,0,0,${0.02 + ((i * 37) % 5) * 0.008})`
    g.beginPath()
    g.ellipse((i * 53) % W, (i * 29) % H, 18, 6, (i % 7) * 0.4, 0, Math.PI * 2)
    g.fill()
  }
  const ink = 'rgba(40,22,10,0.75)'
  if (kind !== 'dome') {
    // 刻线：上下沿内侧各一道
    g.fillStyle = ink
    g.fillRect(0, H * 0.1, W, 2)
    g.fillRect(0, H * 0.9 - 2, W, 2)
    // 边缘磨损：亮
    g.fillStyle = 'rgba(255,240,210,0.5)'
    g.fillRect(0, 0, W, 4)
    g.fillRect(0, H - 4, W, 4)
  }
  if (kind === 'band' || kind === 'dome') {
    // 铆钉一排
    const y = kind === 'dome' ? H * 0.9 : H * 0.5
    for (let x = 16; x < W; x += 32) {
      g.fillStyle = 'rgba(40,22,10,0.7)'
      g.beginPath()
      g.arc(x, y, 6, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = 'rgba(255,236,200,0.9)'
      g.beginPath()
      g.arc(x - 1, y - 1, 3.5, 0, Math.PI * 2)
      g.fill()
    }
  }
  // 划痕
  g.strokeStyle = 'rgba(255,240,215,0.35)'
  g.lineWidth = 1
  for (let i = 0; i < 7; i++) {
    const x = (i * 71) % W
    const y = (i * 43) % H
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + 14 + (i % 3) * 6, y + 4 - (i % 4) * 3)
    g.stroke()
  }
  t = tex(c, repeatX)
  PLATE.set(k, t)
  return t
}

/** 布：细织纹 + 下摆一道阵营色 / 深色滚边 */
const CLOTH = new Map<string, THREE.Texture>()
function clothTex(hem: string, repeatX = 1, bg = '#fff'): THREE.Texture {
  const k = `${hem}|${repeatX}|${bg}`
  let t = CLOTH.get(k)
  if (t) return t
  const [c, g] = canvas(256, 128)
  g.fillStyle = bg
  g.fillRect(0, 0, 256, 128)
  g.fillStyle = 'rgba(0,0,0,0.018)'
  for (let y = 0; y < 128; y += 3) g.fillRect(0, y, 256, 1)
  for (let x = 0; x < 256; x += 4) g.fillRect(x, 0, 1, 128)
  // 褶：几道竖向的浅影
  for (let i = 0; i < 9; i++) {
    const x = (i * 29 + 7) % 256
    const grd = g.createLinearGradient(x - 10, 0, x + 10, 0)
    grd.addColorStop(0, 'rgba(0,0,0,0)')
    grd.addColorStop(0.5, 'rgba(60,50,70,0.10)')
    grd.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = grd
    g.fillRect(x - 10, 0, 20, 128)
  }
  g.fillStyle = hem
  g.fillRect(0, 0, 256, 12)
  g.fillStyle = 'rgba(255,230,170,0.9)'
  g.fillRect(0, 14, 256, 2)
  t = tex(c, repeatX)
  CLOTH.set(k, t)
  return t
}

const matCache = new Map<string, THREE.Material>()
function paintMat(p: Paint, map?: THREE.Texture) {
  const k = `${p.base}|${p.shade}|${map?.uuid ?? ''}`
  let m = matCache.get(k)
  if (!m) {
    const mt = new MToonMaterial({
      color: new THREE.Color(p.base),
      shadeColorFactor: new THREE.Color(p.shade),
      shadingToonyFactor: 0.9,
      shadingShiftFactor: p.metal ? -0.05 : -0.15,
      parametricRimColorFactor: new THREE.Color(p.metal ? '#5a4a36' : '#2a2622'),
      parametricRimFresnelPowerFactor: 4,
      parametricRimLiftFactor: 0,
      rimLightingMixFactor: 1,
      matcapFactor: p.metal ? new THREE.Color(0.55, 0.5, 0.42) : new THREE.Color(0, 0, 0),
      matcapTexture: p.metal ? metalCap() : undefined,
      map,
      shadeMultiplyTexture: map,
    })
    matCache.set(k, (m = mt))
  }
  return m
}
const OUTLINE = new Map<number, THREE.Material>()
function inkMat(px: number) {
  let m = OUTLINE.get(px)
  if (!m) OUTLINE.set(px, (m = outlineMat(INK, px)))
  return m
}

/** 一个零件 = 着色网格 + 反面描边壳 */
function part(geo: THREE.BufferGeometry, paint: Paint, px = 1.1, map?: THREE.Texture): THREE.Group {
  const g = new THREE.Group()
  const m = new THREE.Mesh(geo, paintMat(paint, map))
  m.castShadow = true
  g.add(m)
  if (px > 0) g.add(new THREE.Mesh(geo, inkMat(px)))
  return g
}

// ── 量身体：静止姿势下底模网格在某个高度 / 某段的外廓 ──

interface Extent {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  minY: number
  maxY: number
}
function measure(meshes: THREE.Mesh[], keep: (p: THREE.Vector3) => boolean, S = 1): Extent {
  const e: Extent = { minX: 1e9, maxX: -1e9, minZ: 1e9, maxZ: -1e9, minY: 1e9, maxY: -1e9 }
  const p = new THREE.Vector3()
  for (const m of meshes) {
    const pos = m.geometry.getAttribute('position')
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i)
      p.set(p.x * S, p.y, p.z * S)
      if (!keep(p)) continue
      e.minX = Math.min(e.minX, p.x)
      e.maxX = Math.max(e.maxX, p.x)
      e.minZ = Math.min(e.minZ, p.z)
      e.maxZ = Math.max(e.maxZ, p.z)
      e.minY = Math.min(e.minY, p.y)
      e.maxY = Math.max(e.maxY, p.y)
    }
  }
  return e
}

/**
 * 把开口的薄面（环带、盾面、帽檐）做成有厚度的板：外层 + 沿法线内缩的反向内层 + 开口边上的侧壁。
 * 侧壁让厚度看得见，描边壳也不会糊成黑块。
 */
function shell(geo: THREE.BufferGeometry, t = 0.008): THREE.BufferGeometry {
  const src = geo.index ? geo : mergeVertices(geo)
  src.computeVertexNormals()
  const P = src.getAttribute('position')
  const N = src.getAttribute('normal')
  const UV = src.getAttribute('uv')
  const idx = src.index!.array
  const pos: number[] = []
  const nor: number[] = []
  const uv: number[] = []
  const v = new THREE.Vector3()
  const n = new THREE.Vector3()
  const push = (i: number, inner: boolean, nx?: THREE.Vector3) => {
    v.fromBufferAttribute(P, i)
    n.fromBufferAttribute(N, i)
    if (inner) v.addScaledVector(n, -t)
    const nn = nx ?? (inner ? n.clone().negate() : n)
    pos.push(v.x, v.y, v.z)
    nor.push(nn.x, nn.y, nn.z)
    if (UV) uv.push(UV.getX(i), UV.getY(i))
    else uv.push(0, 0)
  }
  const edges = new Map<string, [number, number]>()
  for (let k = 0; k < idx.length; k += 3) {
    const [a, b, c] = [idx[k], idx[k + 1], idx[k + 2]]
    push(a, false)
    push(b, false)
    push(c, false)
    push(a, true)
    push(c, true)
    push(b, true)
    for (const [x, y] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      const key = x < y ? `${x}_${y}` : `${y}_${x}`
      if (edges.has(key)) edges.delete(key)
      else edges.set(key, [x, y])
    }
  }
  // 侧壁：边 a→b（内侧在左），外法线 = 边 × 面法线
  const pa = new THREE.Vector3()
  const pb = new THREE.Vector3()
  for (const [a, b] of edges.values()) {
    pa.fromBufferAttribute(P, a)
    pb.fromBufferAttribute(P, b)
    n.fromBufferAttribute(N, a)
    const out = pb.clone().sub(pa).cross(n).normalize()
    push(a, false, out)
    push(a, true, out)
    push(b, true, out)
    push(a, false, out)
    push(b, true, out)
    push(b, false, out)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  return g
}

/**
 * 贴身环带：沿一根轴（a → b）切若干圈，每圈按角度分扇区，量身体网格在该扇区离轴最远的距离，
 * 加上余量就是这圈的半径 —— 衣服跟着胸、腰、腿的起伏走，不是圆筒。
 * 返回的几何以 a 为原点（规范坐标）。
 */
function loft(
  pts: Float32Array,
  a: THREE.Vector3,
  b: THREE.Vector3,
  o: {
    t0: number
    t1: number
    rings?: number
    sectors?: number
    pad?: number
    rMax?: number
    /** 每圈额外外扩（0..1 → 末圈半径 × (1 + flare)） */
    flare?: number
    /** 只做一段弧（弧度，围绕「前方」） */
    arc?: number
    /** 前方方向（垂直于轴），默认 +Z */
    front?: THREE.Vector3
  },
): THREE.BufferGeometry {
  const rings = o.rings ?? 6
  const sectors = o.sectors ?? 28
  const pad = o.pad ?? 0.01
  const rMax = o.rMax ?? 0.25
  const u = b.clone().sub(a)
  const L = u.length()
  u.normalize()
  const f = (o.front ?? new THREE.Vector3(0, 0, 1)).clone()
  f.sub(u.clone().multiplyScalar(f.dot(u))).normalize()
  const s = new THREE.Vector3().crossVectors(u, f) // 侧向
  const full = !o.arc
  const arc = o.arc ?? Math.PI * 2
  const cols = full ? sectors : sectors + 1
  const angle = (j: number) => (full ? (j / sectors) * Math.PI * 2 : -arc / 2 + (j / sectors) * arc)
  const slab = (L * (o.t1 - o.t0)) / rings / 1.2 + 0.012
  const R: number[][] = []
  const d = new THREE.Vector3()
  for (let i = 0; i <= rings; i++) {
    const t = (o.t0 + ((o.t1 - o.t0) * i) / rings) * L
    const row = new Array(cols).fill(0)
    for (let k = 0; k < pts.length; k += 3) {
      d.set(pts[k] - a.x, pts[k + 1] - a.y, pts[k + 2] - a.z)
      const h = d.dot(u)
      if (Math.abs(h - t) > slab) continue
      const x = d.dot(f)
      const y = d.dot(s)
      const r = Math.hypot(x, y)
      if (r > rMax) continue
      let th = Math.atan2(y, x)
      if (!full) {
        if (Math.abs(th) > arc / 2 + 0.3) continue
        th = THREE.MathUtils.clamp(th, -arc / 2, arc / 2)
      }
      const jj = full
        ? Math.round(((th + Math.PI * 2) % (Math.PI * 2)) / ((Math.PI * 2) / sectors)) % sectors
        : Math.round(((th + arc / 2) / arc) * sectors)
      row[jj] = Math.max(row[jj], r)
    }
    // 空扇区：用邻居补；再平滑一遍
    for (let pass = 0; pass < cols; pass++) {
      let fixed = true
      for (let j = 0; j < cols; j++)
        if (!row[j]) {
          const l = row[(j - 1 + cols) % cols]
          const r = row[(j + 1) % cols]
          if (l || r) row[j] = Math.max(l, r)
          else fixed = false
        }
      if (fixed) break
    }
    const sm = row.map((_, j) => {
      const l = row[full ? (j - 1 + cols) % cols : Math.max(0, j - 1)]
      const r = row[full ? (j + 1) % cols : Math.min(cols - 1, j + 1)]
      return Math.max(row[j], (l + 2 * row[j] + r) / 4)
    })
    R.push(sm.map((r) => (r || 0.03) + pad))
  }
  const pos: number[] = []
  for (let i = 0; i <= rings; i++) {
    const t = (o.t0 + ((o.t1 - o.t0) * i) / rings) * L
    const fl = 1 + (o.flare ?? 0) * (i / rings)
    for (let j = 0; j < cols; j++) {
      const th = angle(j)
      const r = R[i][j] * fl
      const p = u
        .clone()
        .multiplyScalar(t)
        .addScaledVector(f, Math.cos(th) * r)
        .addScaledVector(s, Math.sin(th) * r)
      pos.push(p.x, p.y, p.z)
    }
  }
  const idx: number[] = []
  const segs = full ? sectors : sectors
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < segs; j++) {
      const j2 = full ? (j + 1) % cols : j + 1
      const p00 = i * cols + j
      const p01 = i * cols + j2
      const p10 = (i + 1) * cols + j
      const p11 = (i + 1) * cols + j2
      idx.push(p00, p01, p10, p01, p11, p10)
    }
  const uvs: number[] = []
  for (let i = 0; i <= rings; i++) for (let j = 0; j < cols; j++) uvs.push(j / sectors, i / rings)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  // 法线要朝外：检查第一个顶点
  const n0 = new THREE.Vector3().fromBufferAttribute(g.getAttribute('normal'), 0)
  const p0 = new THREE.Vector3().fromBufferAttribute(g.getAttribute('position'), 0)
  if (n0.dot(p0.sub(u.clone().multiplyScalar(p0.dot(u)))) < 0) {
    for (let k = 0; k < idx.length; k += 3) [idx[k + 1], idx[k + 2]] = [idx[k + 2], idx[k + 1]]
    g.setIndex(idx)
    g.computeVertexNormals()
  }
  return g
}

const Y = new THREE.Vector3(0, 1, 0)

/** 盾面图案（代码画）：阵营色底 + 由中心向外的亮度 + 一圈金色细边 + 双翼与上下闪电 */
const shieldTex = new Map<string, THREE.Texture>()
function shieldFace(team: string): THREE.Texture {
  let t = shieldTex.get(team)
  if (t) return t
  const W = 256
  const H = 512
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  const base = new THREE.Color(team)
  const hi = base.clone().lerp(new THREE.Color('#ffffff'), 0.22)
  const lo = base.clone().multiplyScalar(0.62)
  const grd = g.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, H * 0.6)
  grd.addColorStop(0, `#${hi.getHexString()}`)
  grd.addColorStop(1, `#${lo.getHexString()}`)
  g.fillStyle = grd
  g.fillRect(0, 0, W, H)
  const gold = '#E2B866'
  const ink = '#2A1A10'
  // 内框
  g.strokeStyle = gold
  g.lineWidth = 6
  g.strokeRect(18, 18, W - 36, H - 36)
  g.lineWidth = 2
  g.strokeRect(28, 28, W - 56, H - 56)
  // 双翼：每侧 5 根羽毛，从中心往外上扬
  const cx = W / 2
  const cy = H / 2
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const a = -0.5 + i * 0.28
      const len = 92 - i * 9
      const x0 = cx + sx * 30
      const y0 = cy - 8 + i * 6
      const x1 = x0 + sx * Math.cos(a) * len
      const y1 = y0 + Math.sin(a) * len - 26
      g.beginPath()
      g.moveTo(x0, y0)
      g.quadraticCurveTo((x0 + x1) / 2, y0 - 2, x1, y1)
      g.quadraticCurveTo((x0 + x1) / 2 + sx * 6, y0 + 16, x0, y0 + 12)
      g.closePath()
      g.fillStyle = gold
      g.fill()
      g.lineWidth = 2
      g.strokeStyle = ink
      g.stroke()
    }
  }
  // 上下闪电
  for (const sy of [-1, 1]) {
    g.beginPath()
    const y0 = cy + sy * 46
    const L = 150
    g.moveTo(cx - 6, y0)
    g.lineTo(cx + 14, y0 + sy * L * 0.45)
    g.lineTo(cx + 2, y0 + sy * L * 0.45)
    g.lineTo(cx + 12, y0 + sy * L)
    g.lineTo(cx - 14, y0 + sy * L * 0.38)
    g.lineTo(cx - 2, y0 + sy * L * 0.38)
    g.lineTo(cx - 18, y0)
    g.closePath()
    g.fillStyle = gold
    g.fill()
    g.lineWidth = 2
    g.strokeStyle = ink
    g.stroke()
  }
  // 磨损：几道浅划痕
  g.strokeStyle = 'rgba(255,255,255,0.18)'
  g.lineWidth = 1.5
  for (const [x, y, dx, dy] of [
    [40, 90, 40, 18],
    [180, 380, -30, 22],
    [60, 420, 50, -10],
    [200, 120, -20, 30],
  ]) {
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + dx, y + dy)
    g.stroke()
  }
  t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  shieldTex.set(team, t)
  return t
}

export function buildMurmilloKit(vrm: VRM, team: string, pose: VrmPose, opts: { female: boolean }) {
  const held: { obj: THREE.Object3D; kind: 'shield' | 'sword' }[] = []
  const h = vrm.humanoid
  vrm.humanoid.resetNormalizedPose()
  vrm.scene.updateMatrixWorld(true)
  // 统一在「规范坐标」里摆：面朝 +Z、左手在 +X（VRM 1.0 的约定）。
  // VRM 0.x 的网格和标准化骨骼都是面朝 −Z，量的时候绕 Y 转 180° 变成规范坐标，挂的时候再转回去。
  const S = vrm.meta?.metaVersion === '0' ? -1 : 1
  const canon = (v: THREE.Vector3) => v.set(v.x * S, v.y, v.z * S)
  const at = (n: VRMHumanBoneName) =>
    canon(vrm.scene.worldToLocal(h.getNormalizedBoneNode(n)!.getWorldPosition(new THREE.Vector3())))
  const attach = (n: VRMHumanBoneName, obj: THREE.Object3D, world: THREE.Vector3) => {
    const bone = h.getNormalizedBoneNode(n)
    if (!bone) return
    const wrap = new THREE.Group()
    wrap.position.copy(canon(world.clone().sub(at(n))))
    if (S < 0) wrap.rotation.y = Math.PI
    wrap.add(obj)
    bone.add(wrap)
  }

  const meshes: THREE.Mesh[] = []
  const hair: THREE.Mesh[] = []
  vrm.scene.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh || !m.visible) return
    const names = ([] as THREE.Material[]).concat(m.material).map((x) => x.name)
    if (names.some((n) => n.includes('SKIN'))) meshes.push(m)
    if (names.some((n) => n.includes('HAIR'))) hair.push(m)
  })

  const TEAM = teamPaint(team)
  const hips = at('hips')
  const chest = at('upperChest') ?? at('chest')
  const head = at('head')
  const lKnee = at('leftLowerLeg')
  const lFoot = at('leftFoot')
  const rArm = at('rightUpperArm')
  const rElbow = at('rightLowerArm')
  const rHand = at('rightHand')

  // 身体顶点（规范坐标）一次取出，后面所有贴身零件都从这里量
  const pts = (() => {
    const out: number[] = []
    const p = new THREE.Vector3()
    for (const m of meshes) {
      const pos = m.geometry.getAttribute('position')
      for (let i = 0; i < pos.count; i++) {
        p.fromBufferAttribute(pos, i)
        out.push(p.x * S, p.y, p.z * S)
      }
    }
    return new Float32Array(out)
  })()
  const UP = (p: THREE.Vector3, dy: number) => p.clone().add(new THREE.Vector3(0, dy, 0))
  /** 腋下高度：上臂下沿再低一点 */
  const armpit = rArm.y - 0.045

  // ── 上身（女）：亚麻短上衣（到腋下）+ 两条肩带 + 贴胸形的古铜胸甲；腹部露一截 ──
  if (opts.female) {
    const a = UP(chest, -0.13)
    const top = new THREE.Vector3(0, armpit, chest.z)
    const tube = loft(pts, a, top, { t0: 0, t1: 1, rings: 6, pad: 0.014, rMax: 0.17 })
    attach('upperChest', part(shell(tube, 0.006), LINEN, 1, clothTex('#6E4326', 3)), a)
    // 胸甲：只做前面一段弧，比上衣再外扩一层
    const plate = loft(pts, UP(a, 0.012), top, {
      t0: 0,
      t1: 0.96,
      rings: 6,
      pad: 0.03,
      rMax: 0.17,
      arc: Math.PI * 0.62,
    })
    attach('upperChest', part(shell(plate, 0.008), BRONZE, 1.1, plateTex('plate', 1)), UP(a, 0.012))
    // 肩带：从前胸上沿翻过肩到背后
    for (const sx of [-1, 1]) {
      const x = sx * 0.075
      const e = measure(
        meshes,
        (p) => Math.abs(p.x - x) < 0.015 && p.y > armpit - 0.03 && p.y < armpit + 0.12,
        S,
      )
      const yTop = e.maxY + 0.012
      const zf = measure(
        meshes,
        (p) => Math.abs(p.x - x) < 0.015 && Math.abs(p.y - armpit) < 0.012,
        S,
      )
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(x * 0.95, armpit - 0.01, zf.maxZ + 0.012),
        new THREE.Vector3(x, yTop - 0.02, (zf.maxZ + e.maxZ) / 2 - 0.005),
        new THREE.Vector3(x * 1.05, yTop, (zf.maxZ + zf.minZ) / 2),
        new THREE.Vector3(x, yTop - 0.02, (zf.minZ + e.minZ) / 2 + 0.005),
        new THREE.Vector3(x * 0.95, armpit - 0.01, zf.minZ - 0.012),
      ])
      const sg = new THREE.TubeGeometry(curve, 16, 0.011, 6)
      sg.scale(1.4, 1, 1)
      attach('upperChest', part(sg, LEATHER, 0.9), new THREE.Vector3(0, 0, 0).add(at('upperChest')))
    }
  }

  // ── 腰：宽铜腰带（balteus）+ 亚麻缠腰布（subligaculum）+ 阵营色前片 ──
  {
    const a = UP(hips, -0.035)
    const belt = loft(pts, a, UP(hips, 0.075), { t0: 0, t1: 1, rings: 3, pad: 0.024, rMax: 0.22 })
    attach('hips', part(shell(belt, 0.01), BRONZE, 1.1, plateTex('band', 3)), a)
    const e = measure(
      meshes,
      (p) => Math.abs(p.y - (hips.y + 0.03)) < 0.02 && Math.abs(p.x) < 0.2,
      S,
    )
    const rz = (e.maxZ - e.minZ) / 2 + 0.03
    const cz = (e.maxZ + e.minZ) / 2
    // 缠腰布：从腰带下沿到大腿根，下摆外张，下沿一道阵营色滚边
    const skirt = loft(pts, UP(hips, -0.03), UP(hips, -0.23), {
      t0: 0,
      t1: 1,
      rings: 4,
      pad: 0.02,
      rMax: 0.24,
      flare: 0.24,
    })
    attach('hips', part(shell(skirt, 0.006), LINEN, 1, clothTex(TEAM.base, 3)), UP(hips, -0.03))
    // 前片：阵营色，从腰带垂到大腿中段，下端略收，金色滚边
    const flap = new THREE.PlaneGeometry(0.15, 0.3, 1, 4)
    const fp = flap.getAttribute('position')
    for (let i = 0; i < fp.count; i++) {
      const y = fp.getY(i)
      fp.setX(i, fp.getX(i) * (0.8 + (y + 0.15) * 0.7))
      fp.setZ(i, -((y - 0.15) ** 2) * 0.2)
    }
    // 滚边在下摆
    const fuv = flap.getAttribute('uv')
    for (let i = 0; i < fuv.count; i++) fuv.setY(i, 1 - fuv.getY(i))
    attach(
      'hips',
      part(
        shell(flap, 0.005),
        { base: '#ffffff', shade: TEAM.shade },
        1,
        clothTex('#D9B060', 1, TEAM.base),
      ),
      new THREE.Vector3(0, hips.y - 0.15, cz + rz + 0.012),
    )
  }

  // ── 右臂：分节护臂（manica），从肩到腕一圈圈叠起来，每圈贴着臂形 ──
  {
    const segs = 8
    const fwd = new THREE.Vector3(0, 1, 0) // T-pose 手臂的「前方」取手背（+Y）
    for (let i = 0; i < segs; i++) {
      const lower = i >= segs / 2
      const a = lower ? rElbow : rArm
      const b = lower ? rHand : rElbow
      const k = lower ? i - segs / 2 : i
      const t0 = k / (segs / 2) - 0.02
      const t1 = (k + 1) / (segs / 2) + 0.05
      const g = loft(pts, a, b, {
        t0,
        t1,
        rings: 1,
        sectors: 16,
        pad: 0.016 + k * 0.001,
        rMax: 0.075,
        flare: 0.08,
        front: fwd,
      })
      attach(
        lower ? 'rightLowerArm' : 'rightUpperArm',
        part(shell(g, 0.006), i % 2 ? BRONZE : STEEL, 1, plateTex('plate', 2)),
        a,
      )
    }
    // 护肩：三片叠甲，盖住肩头
    for (let i = 0; i < 3; i++) {
      const sh = new THREE.SphereGeometry(
        0.085 - i * 0.008,
        16,
        6,
        0,
        Math.PI * 2,
        0,
        Math.PI / 2.4,
      )
      sh.scale(1.1, 0.55, 1.1)
      sh.rotateZ(0.35)
      attach(
        'rightUpperArm',
        part(shell(sh, 0.006), i % 2 ? STEEL : BRONZE, 1.1, plateTex('dome')),
        new THREE.Vector3(rArm.x - 0.05 - i * 0.035, rArm.y + 0.03 - i * 0.012, rArm.z),
      )
    }
  }

  // ── 左腿：铜护胫（ocrea）前半圈贴着小腿 + 护膝；右腿：皮绑腿 ──
  {
    const g = loft(pts, lKnee, lFoot, {
      t0: 0.04,
      t1: 0.9,
      rings: 6,
      sectors: 14,
      pad: 0.016,
      rMax: 0.08,
      arc: Math.PI * 1.2,
    })
    attach('leftLowerLeg', part(shell(g, 0.008), BRONZE, 1.1, plateTex('plate')), lKnee)
    const knee = new THREE.SphereGeometry(0.036, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)
    knee.rotateX(Math.PI / 2)
    knee.scale(1.1, 1.2, 0.5)
    const ke = measure(meshes, (p) => Math.abs(p.y - lKnee.y) < 0.02 && p.x > 0.02 && p.x < 0.16, S)
    attach(
      'leftLowerLeg',
      part(shell(knee, 0.006), BRONZE, 1.1, plateTex('dome')),
      new THREE.Vector3(lKnee.x, lKnee.y + 0.01, ke.maxZ + 0.012),
    )
    const rKnee = at('rightLowerLeg')
    const rFoot = at('rightFoot')
    for (const t of [0.55, 0.7, 0.85]) {
      const w = loft(pts, rKnee, rFoot, {
        t0: t,
        t1: t + 0.09,
        rings: 1,
        sectors: 14,
        pad: 0.01,
        rMax: 0.08,
      })
      attach('rightLowerLeg', part(shell(w, 0.005), LEATHER, 1), rKnee)
    }
  }

  // ── 头盔：开面圆盔（脸整个露出来）+ 前窄后宽往后下斜的檐 + 两侧护颊 + 阵营色马鬃高冠 ──
  {
    const top0 = measure(hair, () => true, S).maxY
    const baseY = head.y + (top0 - head.y) * 0.52 // 眉毛上沿
    const e = measure(hair, (p) => p.y > baseY, S)
    const cz = (e.maxZ + e.minZ) / 2
    const rx = (e.maxX - e.minX) / 2 + 0.01
    const rz = (e.maxZ - e.minZ) / 2 + 0.012
    const ry = top0 - baseY + 0.016
    const dome = new THREE.SphereGeometry(1, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2)
    dome.scale(rx, ry, rz)
    const C = new THREE.Vector3(0, baseY, cz)
    attach('head', part(shell(dome, 0.008), BRONZE, 1.2, plateTex('dome', 3)), C)
    // 额箍
    const band = new THREE.TorusGeometry(1, 0.007 / rx, 6, 48)
    band.rotateX(Math.PI / 2)
    band.scale(rx * 1.01, rx, rz * 1.01)
    attach('head', part(band, STEEL, 0.9), new THREE.Vector3(0, baseY + 0.006, cz))
    // 檐：前面只有一道窄边，两侧渐宽，后面最宽并往下斜成护颈
    const brim = new THREE.RingGeometry(1, 1.7, 48, 3)
    brim.rotateX(-Math.PI / 2)
    const bp = brim.getAttribute('position')
    for (let i = 0; i < bp.count; i++) {
      const x = bp.getX(i)
      const z = bp.getZ(i)
      const r = Math.hypot(x, z)
      const k = (r - 1) / 0.7
      const back = Math.max(0, -z / r)
      const front = Math.max(0, z / r)
      const w = 0.12 + back * 0.88 - front * 0.05
      const rr = 1 + (r - 1) * w
      bp.setXYZ(i, (x / r) * rr * rx, -k * w * (0.012 + back * 0.07), (z / r) * rr * rz)
    }
    attach('head', part(shell(brim, 0.007), BRONZE, 1.1), new THREE.Vector3(0, baseY, cz))
    // 护颊：两侧各一片，从檐下垂到下颌，下端收窄、往里扣
    for (const sx of [-1, 1]) {
      const g = new THREE.CylinderGeometry(1, 1, 1, 8, 4, true, 0, 0.75)
      const gp = g.getAttribute('position')
      for (let i = 0; i < gp.count; i++) {
        const y = gp.getY(i) + 0.5 // 0 = 下、1 = 上
        const ang = Math.atan2(gp.getX(i), gp.getZ(i)) - 0.375
        const taper = 0.55 + 0.45 * y
        const a2 = sx * (Math.PI / 2 - 0.42) + ang * taper * sx
        const r = 1 - (1 - y) * 0.12
        gp.setXYZ(
          i,
          Math.sin(a2) * r * rx * 1.04,
          (y - 1) * ry * 0.95,
          Math.cos(a2) * r * rz * 1.04,
        )
      }
      attach(
        'head',
        part(shell(g, 0.006), BRONZE, 1.1, plateTex('plate')),
        new THREE.Vector3(0, baseY + 0.004, cz),
      )
    }
    // 马鬃冠：沿盔顶从额前到脑后一条高耸的弧，三层叠出厚度，顶端锯齿
    const crestPts = (h: number, dx: number) => {
      const N = 18
      const pos: number[] = []
      const idx: number[] = []
      for (let i = 0; i <= N; i++) {
        const t = i / N
        const th = THREE.MathUtils.lerp(0.35, Math.PI * 0.92, t) // 从前往后
        const by = ry * Math.sin(th) * 0.98
        const bz = rz * Math.cos(th) * 0.98
        // 高度：前段陡起、中后最高、尾巴拖长
        const hh =
          h * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.15)), 0.55) * (i % 2 ? 0.86 : 1)
        // 往后扫：顶端比根部更靠后
        const sweep = -hh * 0.45
        pos.push(dx, by, bz, dx, by + hh, bz + sweep)
        if (i < N) {
          const k = i * 2
          idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3)
        }
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      g.setIndex(idx)
      return g
    }
    const plume = teamPaint(team)
    const plumeDark: Paint = {
      base: TEAM.shade,
      shade: new THREE.Color(TEAM.shade).multiplyScalar(0.6).getStyle(),
    }
    attach('head', part(shell(crestPts(ry * 1.9, 0), 0.014), plume, 1.1), C)
    for (const sx of [-1, 1])
      attach('head', part(shell(crestPts(ry * 1.5, sx * 0.009), 0.008), plumeDark, 1), C)
    // 冠座：一条铜脊沿着盔顶
    const ridge = new THREE.TorusGeometry(1, 0.012 / ry, 6, 24, Math.PI)
    ridge.rotateY(Math.PI / 2)
    ridge.scale(ry, ry * 1.02, rz * 1.02)
    attach('head', part(ridge, BRONZE, 1), C)
  }

  // ── 盾：鱼盔的大弧形长方盾（scutum），绑在左前臂；阵营色面 + 铜边 + 中心凸 ──
  {
    const H = 0.7
    const W = 0.42
    const Rc = 0.42 // 弧面半径
    // T-pose 左前臂沿 +X，手背朝 +Y：盾面法线 +Y，高沿 Z，宽沿 X
    // 弧面：平面 (x, z) → 绕 Z 轴的圆弧，中间鼓向 +Y
    const curve = (x: number) => [Rc * Math.sin(x / Rc), Rc * (Math.cos(x / Rc) - 1)] as const
    const face = new THREE.PlaneGeometry(W, H, 16, 1)
    face.rotateX(-Math.PI / 2) // 平面法线 → +Y，高沿 Z
    const fp = face.getAttribute('position')
    for (let i = 0; i < fp.count; i++) {
      const [x, y] = curve(fp.getX(i))
      fp.setXYZ(i, x, y, fp.getZ(i))
    }
    const sh = new THREE.Group()
    sh.add(
      part(shell(face, 0.012), { base: '#ffffff', shade: '#8A8FA8' }, 2, shieldFace(TEAM.base)),
    )
    // 中心凸（umbo）
    const boss = new THREE.SphereGeometry(0.07, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2)
    boss.scale(1, 0.6, 1)
    sh.add(part(boss, BRONZE, 1.6))
    // 铜包边：上下两道沿弧、左右两道直条；中间一道竖脊
    for (const z of [H / 2, -H / 2]) {
      const pts: THREE.Vector3[] = []
      for (let i = 0; i <= 16; i++) {
        const [x, y] = curve(-W / 2 + (W * i) / 16)
        pts.push(new THREE.Vector3(x, y + 0.004, z))
      }
      sh.add(
        part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.014, 6), BRONZE, 1.2),
      )
    }
    for (const x0 of [-W / 2, W / 2]) {
      const [x, y] = curve(x0)
      const bar = part(new THREE.BoxGeometry(0.026, 0.02, H), BRONZE, 1.2)
      bar.position.set(x, y + 0.006, 0)
      bar.rotation.z = -x0 / Rc
      sh.add(bar)
    }
    sh.userData.shield = true
    held.push({ obj: sh, kind: 'shield' })
  }

  // ── 剑：钢短剑（gladius），握在右手；T-pose 右手沿 −X，掌心朝 −Y，剑刃朝 +Z ──
  {
    const sw = new THREE.Group()
    const bladeL = 0.46
    const blade = new THREE.Shape()
    blade.moveTo(-0.024, 0)
    blade.lineTo(-0.026, bladeL * 0.72)
    blade.lineTo(0, bladeL)
    blade.lineTo(0.026, bladeL * 0.72)
    blade.lineTo(0.024, 0)
    blade.lineTo(-0.024, 0)
    const bg = new THREE.ExtrudeGeometry(blade, {
      depth: 0.004,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.006,
      bevelSegments: 1,
    })
    bg.translate(0, 0, -0.002)
    sw.add(part(bg, STEEL, 1.4))
    const guard = part(new THREE.BoxGeometry(0.08, 0.022, 0.03), BRONZE, 1.2)
    sw.add(guard)
    const grip = part(new THREE.CylinderGeometry(0.014, 0.016, 0.1, 8), LEATHER, 1.2)
    grip.position.y = -0.06
    sw.add(grip)
    const pommel = part(new THREE.SphereGeometry(0.024, 10, 8), BRONZE, 1.2)
    pommel.position.y = -0.12
    sw.add(pommel)
    // 剑轴 Y → 手的 +Z
    sw.userData.sword = true
    held.push({ obj: sw, kind: 'sword' })
  }

  // ── 手持物：摆好亮相姿势，在世界里按想要的朝向放好，再挂到手上（保持世界变换） ──
  applyVrmPose(vrm, pose)
  vrm.scene.updateMatrixWorld(true)
  const sceneQ = vrm.scene.getWorldQuaternion(new THREE.Quaternion())
  if (S < 0) sceneQ.multiply(new THREE.Quaternion().setFromAxisAngle(Y, Math.PI))
  /** 规范方向 → 世界方向 */
  const dirW = (x: number, y: number, z: number) =>
    new THREE.Vector3(x, y, z).normalize().applyQuaternion(sceneQ)
  const bone = (n: VRMHumanBoneName) => h.getNormalizedBoneNode(n)!
  const wp = (n: VRMHumanBoneName) => bone(n).getWorldPosition(new THREE.Vector3())
  for (const { obj, kind } of held) {
    const hand: VRMHumanBoneName = kind === 'shield' ? 'leftHand' : 'rightHand'
    const knuckle: VRMHumanBoneName =
      kind === 'shield' ? 'leftMiddleProximal' : 'rightMiddleProximal'
    const wrist = wp(hand)
    const fist = wrist.clone().lerp(wp(knuckle), 0.8)
    if (kind === 'shield') {
      // 盾面朝前（介于身体和镜头之间），立着；手握在盾背中心
      const n = dirW(0.95, 0, 0.8)
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n)
      // 让盾的「高」（局部 Z）尽量朝上
      const up = new THREE.Vector3(0, 0, 1).applyQuaternion(q)
      const want = new THREE.Vector3(0, 1, 0).sub(n.clone().multiplyScalar(n.y)).normalize()
      const tw = new THREE.Quaternion().setFromUnitVectors(up, want)
      obj.quaternion.copy(tw.multiply(q))
      obj.position.copy(fist).add(n.multiplyScalar(0.07))
    } else {
      // 剑尖指向前上方，剑身平面朝镜头
      const d = dirW(0.3, 0.75, 0.6)
      obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)
      obj.position.copy(fist).add(d.multiplyScalar(0.06))
    }
    obj.updateMatrix()
    obj.matrixWorld.copy(obj.matrix)
    bone(hand).attach(obj)
  }
}
