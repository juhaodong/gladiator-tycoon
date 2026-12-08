// 鱼盔斗士（murmillo）装备：代码生成，挂在 VRM 的标准化骨骼上。
//
// 标准化骨骼静止时是 T-pose、轴和世界对齐，所以零件按「T-pose 世界坐标」摆，
// 再减去骨骼的世界位置当局部偏移。身体尺寸（胸围、臂粗、腿粗、头发外廓）从底模网格里量，
// 换底模时装备自己贴合。
//
// 材质用二次元头部原型那套二分着色 + 屏幕等宽描边，和 VRM 的 MToon 观感一致。

import * as THREE from 'three'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { VRM, VRMHumanBoneName } from '@pixiv/three-vrm'

import { MToonMaterial } from '@pixiv/three-vrm'
import { outlineMat } from '../anime/head'
import { applyVrmPose, type VrmGear, type VrmPose } from './pose'

// 描边：和底模 MToon 的描边同色系（深褐，不是纯黑），细
const INK = '#2E211C'

interface Paint {
  base: string
  shade: string
  /** 金属：叠 matcap 细高光带 */
  metal?: boolean
}
// 阴影色手挑：古铜阴影偏红褐，钢阴影偏蓝灰，亚麻阴影偏冷紫灰（和暖色皮肤拉开）
const BRONZE: Paint = { base: '#B8853F', shade: '#6B3F24', metal: true }
// 护颊这类小曲面：matcap 会扭成花屏，改用贴图上画的一道直高光带
const BRONZE_FLAT: Paint = { base: '#ffffff', shade: '#947A8F' } // 颜色全在贴图里
const STEEL: Paint = { base: '#A9B6C6', shade: '#4A5468', metal: true }
// 剑刃（E3 的钢）
const BLADE: Paint = { base: '#D8E2EA', shade: '#6F7C8C', metal: true }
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
  // 一条清楚的硬高光带：斜着从球面中心偏右上方穿过，朝镜头的面（盾边、护胫、盔顶）大都能扫到，
  // 远看是一道金带；带上再压一条更亮的细线，下缘一道深色收边
  g.save()
  g.translate(64, 64)
  g.rotate(-0.9)
  g.fillStyle = '#a8a8a8'
  g.fillRect(-70, -26, 140, 14)
  g.fillStyle = '#ffffff'
  g.fillRect(-70, -25, 140, 3)
  g.fillStyle = '#3a3a3a'
  g.fillRect(-70, -12, 140, 2)
  g.restore()
  METAL_CAP = tex(c)
  return METAL_CAP
}

/**
 * 金属板贴图（白底，乘材质色）：整块锻打的光滑金属，只有轻微的上亮下暗渐变；
 * 上下沿各一道细刻线 + 最外缘一道细亮线（磨出来的边）；band 再加一排小铆钉。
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
  const grd = g.createLinearGradient(0, 0, 0, H)
  grd.addColorStop(0, '#ffffff')
  grd.addColorStop(1, '#e2e2e2')
  g.fillStyle = grd
  g.fillRect(0, 0, W, H)
  if (kind !== 'dome') {
    g.fillStyle = 'rgba(50,28,12,0.55)'
    g.fillRect(0, H * 0.14, W, 1.5)
    g.fillRect(0, H * 0.86 - 1.5, W, 1.5)
    g.fillStyle = 'rgba(255,246,225,0.95)'
    g.fillRect(0, 0, W, 2.5)
    g.fillRect(0, H - 2.5, W, 2.5)
  } else {
    // 盔沿一道细亮线
    g.fillStyle = 'rgba(255,246,225,0.95)'
    g.fillRect(0, H - 3, W, 3)
  }
  if (kind === 'band') {
    for (let x = 16; x < W; x += 32) {
      g.fillStyle = 'rgba(50,28,12,0.6)'
      g.beginPath()
      g.arc(x, H * 0.5, 4, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = 'rgba(255,240,210,0.95)'
      g.beginPath()
      g.arc(x - 0.8, H * 0.5 - 0.8, 2.2, 0, Math.PI * 2)
      g.fill()
    }
  }
  t = tex(c, repeatX)
  PLATE.set(k, t)
  return t
}

/** 护臂钢片：上沿一道亮边、下沿（被下一片压住的地方）一道阴影线，中间一条细刻线 */
let MAIL: THREE.Texture | null = null
function mailTex(): THREE.Texture {
  if (MAIL) return MAIL
  const [c, g] = canvas(256, 128)
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, 256, 128)
  g.fillStyle = 'rgba(40,46,60,0.55)'
  g.fillRect(0, 0, 256, 10)
  g.fillStyle = 'rgba(40,46,60,0.25)'
  g.fillRect(0, 10, 256, 8)
  g.fillStyle = 'rgba(255,255,255,1)'
  g.fillRect(0, 124, 256, 4)
  g.fillStyle = 'rgba(40,46,60,0.35)'
  g.fillRect(0, 64, 256, 1.5)
  MAIL = tex(c, 2)
  return MAIL
}

/** 护颊：一道干净的竖直高光带（金）+ 边缘亮线，不走 matcap */
let GUARD: THREE.Texture | null = null
function guardTex(): THREE.Texture {
  if (GUARD) return GUARD
  const [c, g] = canvas(128, 128)
  g.fillStyle = '#B8853F'
  g.fillRect(0, 0, 128, 128)
  g.fillStyle = '#E0B060'
  g.fillRect(52, 0, 16, 128)
  g.fillStyle = '#FFEFC4'
  g.fillRect(54, 0, 4, 128)
  g.fillStyle = 'rgba(255,236,190,0.95)'
  g.fillRect(0, 0, 128, 3)
  g.fillRect(0, 125, 128, 3)
  GUARD = tex(c)
  return GUARD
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
      parametricRimColorFactor: new THREE.Color(p.metal ? '#a07a48' : '#2a2622'),
      parametricRimFresnelPowerFactor: p.metal ? 6 : 4,
      parametricRimLiftFactor: 0,
      rimLightingMixFactor: 1,
      matcapFactor: p.metal ? new THREE.Color(0.62, 0.5, 0.24) : new THREE.Color(0, 0, 0),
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
    /** 每圈拟合成椭圆（护胫这类硬甲用：不跟着网格起伏，边缘光滑） */
    ellipse?: boolean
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
  const E: number[][] = []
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
    if (o.ellipse) {
      let x0 = Infinity,
        x1 = -Infinity,
        y0 = Infinity,
        y1 = -Infinity
      for (let k = 0; k < pts.length; k += 3) {
        d.set(pts[k] - a.x, pts[k + 1] - a.y, pts[k + 2] - a.z)
        if (Math.abs(d.dot(u) - t) > slab) continue
        const x = d.dot(f)
        const y = d.dot(s)
        if (Math.hypot(x, y) > rMax) continue
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        y0 = Math.min(y0, y)
        y1 = Math.max(y1, y)
      }
      E.push(
        x0 < x1
          ? [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2 + pad, (y1 - y0) / 2 + pad]
          : [0, 0, 0.04, 0.04],
      )
    }
  }
  // 椭圆参数沿轴向平滑两遍，免得一圈一圈地鼓
  for (let pass = 0; pass < 2 && E.length > 2; pass++) {
    const prev = E.map((e) => [...e])
    for (let i = 1; i < E.length - 1; i++)
      for (let c = 0; c < 4; c++) E[i][c] = (prev[i - 1][c] + 2 * prev[i][c] + prev[i + 1][c]) / 4
  }
  const pos: number[] = []
  for (let i = 0; i <= rings; i++) {
    const t = (o.t0 + ((o.t1 - o.t0) * i) / rings) * L
    const fl = 1 + (o.flare ?? 0) * (i / rings)
    for (let j = 0; j < cols; j++) {
      const th = angle(j)
      const r = R[i][j] * fl
      const p = u.clone().multiplyScalar(t)
      if (o.ellipse) {
        const [cx, cy, ax, ay] = E[i]
        p.addScaledVector(f, cx + Math.cos(th) * ax * fl).addScaledVector(
          s,
          cy + Math.sin(th) * ay * fl,
        )
      } else p.addScaledVector(f, Math.cos(th) * r).addScaledVector(s, Math.sin(th) * r)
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

/** 绗缝护垫：亚麻底 + 横向缝线 */
let QUILT: THREE.Texture | null = null
function quiltTex(): THREE.Texture {
  if (QUILT) return QUILT
  const [c, g] = canvas(128, 128)
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, 128, 128)
  g.fillStyle = 'rgba(90,70,60,0.45)'
  for (let y = 10; y < 128; y += 22) g.fillRect(0, y, 128, 2)
  g.fillStyle = 'rgba(0,0,0,0.08)'
  for (let y = 0; y < 128; y += 22) g.fillRect(0, y + 12, 128, 8)
  QUILT = tex(c, 3)
  return QUILT
}

/**
 * 毛皮：二分色，根部深、梢部亮（loft 的 v：0 = 根、1 = 边缘；画布上方对应边缘）。
 * 亮暗交界是一簇簇往上翘的毛尖剪影，再加几道顺毛的深色笔触。
 */
let FUR: THREE.Texture | null = null
function furTex(): THREE.Texture {
  if (FUR) return FUR
  const [c, g] = canvas(256, 128)
  g.fillStyle = '#5A3A26'
  g.fillRect(0, 0, 256, 128)
  // 亮色毛梢：上半截整片亮，往下伸出一簇簇尖
  g.fillStyle = '#D8B486'
  g.fillRect(0, 0, 256, 44)
  for (let i = 0; i < 24; i++) {
    const x = i * 10.67 + ((i * 37) % 5)
    const len = 26 + ((i * 53) % 30)
    g.beginPath()
    g.moveTo(x - 6, 40)
    g.quadraticCurveTo(x - 1, 40 + len * 0.6, x + 2 + ((i * 7) % 5) - 2, 40 + len)
    g.quadraticCurveTo(x + 3, 40 + len * 0.5, x + 7, 40)
    g.fill()
  }
  // 顺毛笔触（深）
  g.strokeStyle = 'rgba(40,24,14,0.55)'
  g.lineWidth = 2
  for (let i = 0; i < 40; i++) {
    const x = (i * 61) % 256
    const y = 10 + ((i * 29) % 100)
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(x + 2, y + 6, x + 1, y + 14)
    g.stroke()
  }
  FUR = tex(c, 3)
  return FUR
}

/** 直剑：原点在护手，剑刃沿 +Y。bladeL 刃长、w 宽度倍数、gripL 握柄长（大剑双手握） */
function sword(bladeL: number, w: number, gripL: number): THREE.Group {
  const sw = new THREE.Group()
  const hw = 0.025 * w
  const blade = new THREE.Shape()
  blade.moveTo(-hw, 0)
  blade.lineTo(-hw * 1.05, bladeL * 0.75)
  blade.lineTo(0, bladeL)
  blade.lineTo(hw * 1.05, bladeL * 0.75)
  blade.lineTo(hw, 0)
  blade.lineTo(-hw, 0)
  const bg = new THREE.ExtrudeGeometry(blade, {
    depth: 0.004,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.006,
    bevelSegments: 1,
  })
  bg.translate(0, 0, -0.002)
  sw.add(part(bg, BLADE, 1))
  // 血槽：两面各一道深色细槽；一侧刃口一道硬高光
  for (const z of [0.0062, -0.0062]) {
    const f = part(
      new THREE.BoxGeometry(0.008 * w, bladeL * 0.62, 0.0015),
      { base: '#56606E', shade: '#353C48' },
      0,
    )
    f.position.set(0, bladeL * 0.36, z)
    sw.add(f)
  }
  const edge = part(
    new THREE.BoxGeometry(0.0035, bladeL * 0.58, 0.012),
    { base: '#FFFFFF', shade: '#C9D4DE' },
    0,
  )
  edge.position.set(hw * 1.04, bladeL * 0.3, 0)
  sw.add(edge)
  sw.add(part(new THREE.BoxGeometry(0.08 * w, 0.022, 0.03), BRONZE, 1.2))
  const grip = part(new THREE.CylinderGeometry(0.014, 0.016, gripL, 8), LEATHER, 1.2)
  grip.position.y = -gripL / 2 - 0.01
  sw.add(grip)
  const pommel = part(new THREE.SphereGeometry(0.024, 10, 8), BRONZE, 1.2)
  pommel.position.y = -gripL - 0.02
  sw.add(pommel)
  return sw
}

/** 色雷斯弯刀（sica）：刃往前弯成一道钩，原点在护手 */
function sica(): THREE.Group {
  const g = new THREE.Group()
  const L = 0.44
  const sh = new THREE.Shape()
  sh.moveTo(-0.02, 0)
  sh.quadraticCurveTo(-0.03, L * 0.6, 0.06, L)
  sh.quadraticCurveTo(0.03, L * 0.55, 0.022, 0)
  sh.lineTo(-0.02, 0)
  const bg = new THREE.ExtrudeGeometry(sh, {
    depth: 0.004,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.004,
    bevelSegments: 1,
  })
  bg.translate(0, 0, -0.002)
  g.add(part(bg, BLADE, 1))
  g.add(part(new THREE.BoxGeometry(0.07, 0.02, 0.03), BRONZE, 1.2))
  const grip = part(new THREE.CylinderGeometry(0.014, 0.016, 0.1, 8), LEATHER, 1.2)
  grip.position.y = -0.06
  g.add(grip)
  return g
}

/** 长枪：原点在握点（离枪尾 40%），枪尖沿 +Y */
function spear(L: number): THREE.Group {
  const g = new THREE.Group()
  const shaft = part(
    new THREE.CylinderGeometry(0.013, 0.015, L, 8),
    { base: '#9A6E40', shade: '#5A3A20' },
    1,
  )
  shaft.position.y = L * 0.1
  g.add(shaft)
  const head = new THREE.Shape()
  head.moveTo(-0.025, 0)
  head.quadraticCurveTo(-0.035, 0.1, 0, 0.2)
  head.quadraticCurveTo(0.035, 0.1, 0.025, 0)
  head.lineTo(-0.025, 0)
  const hg = new THREE.ExtrudeGeometry(head, {
    depth: 0.006,
    bevelEnabled: true,
    bevelSize: 0.003,
    bevelThickness: 0.003,
    bevelSegments: 1,
  })
  hg.translate(0, 0, -0.003)
  const hm = part(hg, BLADE, 1)
  hm.position.y = L * 0.6
  g.add(hm)
  const ferrule = part(new THREE.CylinderGeometry(0.018, 0.016, 0.05, 8), BRONZE, 1)
  ferrule.position.y = L * 0.6 - 0.02
  g.add(ferrule)
  return g
}

/** 投枪（或箭）：原点在中间偏后，尖沿 +Y */
function javelin(L: number, arrow = false): THREE.Group {
  const g = new THREE.Group()
  const r = arrow ? 0.005 : 0.009
  const shaft = part(
    new THREE.CylinderGeometry(r, r, L, 6),
    { base: '#C9A36A', shade: '#7A5A30' },
    arrow ? 0.6 : 0.9,
  )
  shaft.position.y = L * 0.15
  g.add(shaft)
  const tip = part(new THREE.ConeGeometry(arrow ? 0.012 : 0.02, arrow ? 0.05 : 0.12, 6), BLADE, 0.8)
  tip.position.y = L * 0.65 + (arrow ? 0.02 : 0.05)
  g.add(tip)
  if (arrow) {
    const fl = part(
      new THREE.BoxGeometry(0.03, 0.07, 0.002),
      { base: '#E8343A', shade: '#8A1A20' },
      0.6,
    )
    fl.position.y = -L * 0.3
    g.add(fl)
  } else {
    // 投掷用的皮绳圈（amentum）
    const loop = part(new THREE.TorusGeometry(0.02, 0.004, 4, 10), LEATHER, 0.6)
    g.add(loop)
  }
  return g
}

const STRING_PAINT: Paint = { base: '#EFE9DC', shade: '#A49CA6' }

/** 摆弓弦：nock = 弦中点要到的位置（弓的局部坐标），null = 松弦（直的） */
function setBowString(bow: THREE.Object3D, nock: THREE.Vector3 | null) {
  const st = bow.userData.string as {
    top: THREE.Vector3
    bot: THREE.Vector3
    segs: THREE.Object3D[]
  }
  const mid = nock ?? st.top.clone().lerp(st.bot, 0.5)
  for (const [i, end] of [st.top, st.bot].entries()) {
    const seg = st.segs[i]
    const d = end.clone().sub(mid)
    seg.position.copy(mid).addScaledVector(d, 0.5)
    seg.scale.set(1, d.length(), 1)
    seg.quaternion.setFromUnitVectors(Y, d.normalize())
  }
}

/** 反曲弓：弓臂在 YZ 平面里往 +Z（前）鼓、两头反翘，弦在后面；原点在握把 */
function bow(): THREE.Group {
  const g = new THREE.Group()
  const pts: THREE.Vector3[] = []
  const L = 0.42
  for (let i = 0; i <= 16; i++) {
    const t = i / 16 - 0.5 // -0.5..0.5
    const y = t * L * 2
    const z = 0.09 * Math.cos(t * Math.PI) - 0.07 * Math.pow(Math.abs(t * 2), 6)
    pts.push(new THREE.Vector3(0, y, z))
  }
  g.add(
    part(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.012, 6),
      { base: '#6E4326', shade: '#3A2114' },
      1.1,
    ),
  )
  const grip = part(new THREE.CylinderGeometry(0.018, 0.018, 0.1, 8), LEATHER, 1)
  grip.position.z = 0.09
  g.add(grip)
  // 弦：上下两段细圆柱，拉弓时中点被拉到右手（每帧由 setBowString 摆）
  const segs = [0, 1].map(() => {
    const m = part(new THREE.CylinderGeometry(0.0025, 0.0025, 1, 4), STRING_PAINT, 0)
    g.add(m)
    return m
  })
  g.userData.string = { top: pts[16].clone(), bot: pts[0].clone(), segs }
  setBowString(g, null)
  return g
}

/** 拳套（caestus）：比拳头大一圈的皮套 + 几道绑带 + 阵营色袖口，原点在拳心、前臂方向 +Y */
function glove(team: Paint): THREE.Group {
  const g = new THREE.Group()
  const fist = new THREE.SphereGeometry(0.075, 16, 12)
  fist.scale(1, 1.15, 0.95)
  const f = part(fist, LEATHER, 1.4)
  f.position.y = 0.02
  g.add(f)
  for (const y of [-0.03, 0.0, 0.04]) {
    const b = new THREE.TorusGeometry(0.073, 0.009, 6, 20)
    b.rotateX(Math.PI / 2)
    const bm = part(b, team, 0.6)
    bm.position.y = y
    g.add(bm)
  }
  const cuff = part(new THREE.CylinderGeometry(0.05, 0.045, 0.1, 14), team, 1.1)
  cuff.position.y = -0.1
  g.add(cuff)
  g.scale.setScalar(1.3)
  return g
}

const FUR_PAINT: Paint = { base: '#ffffff', shade: '#7A6A80' }

/**
 * 毛皮的参差边：边上的点三个一簇，中间那根往外伸成毛尖（长短不一），两边往里收（深浅不一），
 * 剪影是一撮撮的毛，不是规整的锯齿。pairs = [边上的点, 往里一圈的同列点]。
 */
function tuftEdge(g: THREE.BufferGeometry, pairs: [number, number][], k: number) {
  const p = g.getAttribute('position')
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const hash = (n: number) => {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
    return x - Math.floor(x)
  }
  pairs.forEach(([e, i], n) => {
    a.fromBufferAttribute(p, e)
    b.fromBufferAttribute(p, i)
    const r = hash(n)
    if (n % 3 === 1) a.addScaledVector(a.clone().sub(b), 0.25 + 0.55 * r)
    else a.lerp(b, k * (0.45 + 0.55 * r))
    p.setXYZ(e, a.x, a.y, a.z)
  })
  p.needsUpdate = true
  g.computeVertexNormals()
}

/** loft 网格最后一圈做成毛簇（arc：弧形 loft / 球面，每圈多一列）；sides：弧的两端也做 */
function jag(
  g: THREE.BufferGeometry,
  sectors: number,
  rings: number,
  k: number,
  arc = false,
  sides = false,
) {
  const cols = arc ? sectors + 1 : sectors
  const pairs: [number, number][] = []
  for (let j = 0; j < cols; j++) pairs.push([rings * cols + j, (rings - 1) * cols + j])
  if (sides)
    for (let i = 1; i < rings; i++) {
      pairs.push([i * cols, i * cols + 1])
      pairs.push([i * cols + sectors, i * cols + sectors - 1])
    }
  tuftEdge(g, pairs, k)
}

/** 刃尖（枪尖、箭尖、拳面）在主武器局部 +Y 上的位置 */
const TIP_Y: Record<VrmGear, number> = {
  murmillo: 0.46,
  thraex: 0.44,
  barbarian: 0.95,
  hoplo: 1.9 * 0.6 + 0.2,
  veles: 1.25 * 0.65 + 0.11,
  archer: 0.62 * 0.65 + 0.04,
  pugil: 0.1,
}

/** 挂好的装备：出招时每帧摆手持物，特效从这里读刃尖 */
export interface VrmKit {
  update: (pose: VrmPose) => void
  /** 手持物换成动画片段用的握法（on = false 换回亮相时的握法） */
  clipGrip: (on: boolean) => void
  /** 倒地后把盾放平（w：0 = 照常握着，1 = 盾面朝天躺在手边）；每帧摆完姿势后调 */
  layShield: (w: number) => void
  /** 主武器显示 / 收起 */
  showWeapon: (on: boolean) => void
  weapon?: THREE.Object3D
  tip: (out: THREE.Vector3) => THREE.Vector3
  grip: (out: THREE.Vector3) => THREE.Vector3
  /** 会飞出去的那支（箭 / 投枪） */
  missile?: THREE.Object3D
}

type HeldMode = 'shield' | 'blade' | 'pole' | 'bow' | 'glove'
interface Held {
  obj: THREE.Object3D
  hand: 'leftHand' | 'rightHand'
  mode: HeldMode
  /** 规范方向的提示（剑尖 / 枪尖 / 弓臂上端朝哪） */
  hint?: [number, number, number]
}

/** 七个流派的装备（鱼盔那一套是底子：腰带裙甲、凉鞋人人都有；头、手、腿按流派换） */
/**
 * 把一个零件组里不会单独动的网格按材质合并（矩阵烘进顶点）。
 * 一套装备有一两百个小零件（甲片、铆钉、描边壳），12 人同屏时绘制次数会上千；
 * 同一骨骼下同材质的合成一个，绘制次数降到原来的零头，外观不变。
 */
export function mergeStatic(root: THREE.Object3D) {
  root.updateMatrixWorld(true)
  const inv = root.matrixWorld.clone().invert()
  const groups = new Map<
    string,
    {
      mat: THREE.Material
      order: number
      shadow: [boolean, boolean]
      geos: THREE.BufferGeometry[]
      src: THREE.Mesh[]
    }
  >()
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh || Array.isArray(m.material)) return
    if (!m.visible || m.morphTargetInfluences?.length) return
    let g = m.geometry
    if (g.index) g = g.toNonIndexed()
    else g = g.clone()
    for (const k of Object.keys(g.attributes))
      if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k)
    if (!g.attributes.normal) g.computeVertexNormals()
    if (!g.attributes.uv)
      g.setAttribute(
        'uv',
        new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2),
      )
    g.morphAttributes = {}
    g.clearGroups()
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld))
    const key = `${m.material.uuid}|${m.renderOrder}|${m.castShadow}|${m.receiveShadow}`
    let e = groups.get(key)
    if (!e)
      groups.set(
        key,
        (e = {
          mat: m.material,
          order: m.renderOrder,
          shadow: [m.castShadow, m.receiveShadow],
          geos: [],
          src: [],
        }),
      )
    e.geos.push(g)
    e.src.push(m)
  })
  for (const e of groups.values()) {
    if (e.src.length < 2) continue
    const geo = mergeGeometries(e.geos)
    if (!geo) continue
    for (const m of e.src) m.removeFromParent()
    const merged = new THREE.Mesh(geo, e.mat)
    merged.renderOrder = e.order
    ;[merged.castShadow, merged.receiveShadow] = e.shadow
    merged.frustumCulled = false
    root.add(merged)
  }
}

export function buildVrmKit(
  vrm: VRM,
  team: string,
  gear: VrmGear,
  pose: VrmPose,
  opts: { female: boolean },
) {
  const held: Held[] = []
  const has = (...g: VrmGear[]) => g.includes(gear)
  const h = vrm.humanoid
  vrm.humanoid.resetNormalizedPose()
  vrm.scene.updateMatrixWorld(true)
  // 统一在「规范坐标」里摆：面朝 +Z、左手在 +X（VRM 1.0 的约定）。
  // VRM 0.x 的网格和标准化骨骼都是面朝 −Z，量的时候绕 Y 转 180° 变成规范坐标，挂的时候再转回去。
  const S = vrm.meta?.metaVersion === '0' ? -1 : 1
  const canon = (v: THREE.Vector3) => v.set(v.x * S, v.y, v.z * S)
  const at = (n: VRMHumanBoneName) =>
    canon(vrm.scene.worldToLocal(h.getNormalizedBoneNode(n)!.getWorldPosition(new THREE.Vector3())))
  const wraps = new Map<THREE.Object3D, THREE.Group>()
  const attach = (n: VRMHumanBoneName, obj: THREE.Object3D, world: THREE.Vector3) => {
    const bone = h.getNormalizedBoneNode(n)
    if (!bone) return
    const wrap = new THREE.Group()
    // 同一骨骼的零件收进同一个合并组（见末尾 mergeStatic）
    let pack = wraps.get(bone)
    if (!pack) {
      pack = new THREE.Group()
      pack.name = 'kitPack'
      bone.add(pack)
      wraps.set(bone, pack)
    }
    wrap.position.copy(canon(world.clone().sub(at(n))))
    if (S < 0) wrap.rotation.y = Math.PI
    wrap.add(obj)
    pack.add(wrap)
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

  /** 身体表面上一点：高度 y、方位 ang（从正前方 +Z 往左手 +X 转）处，离躯干中轴最远的点再外扩 pad */
  const surf = (y: number, ang: number, pad: number, slab = 0.015, win = 0.18) => {
    let best = 0
    for (let k = 0; k < pts.length; k += 3) {
      if (Math.abs(pts[k + 1] - y) > slab) continue
      const x = pts[k]
      const z = pts[k + 2] - chest.z
      const r = Math.hypot(x, z)
      if (r > 0.2) continue
      let d = Math.atan2(x, z) - ang
      d = Math.atan2(Math.sin(d), Math.cos(d))
      if (Math.abs(d) < win) best = Math.max(best, r)
    }
    const r = (best || 0.1) + pad
    return new THREE.Vector3(Math.sin(ang) * r, y, chest.z + Math.cos(ang) * r)
  }

  // ── 上身（女）：贴着胸型的亚麻短上衣（到腋下，肩和锁骨露着）+ 一条从右肩斜到左腰的皮带 ──
  if (opts.female) {
    const a = UP(chest, -0.13)
    const top = new THREE.Vector3(0, armpit, chest.z)
    const tube = loft(pts, a, top, { t0: 0, t1: 1, rings: 9, sectors: 32, pad: 0.009, rMax: 0.15 })
    attach('upperChest', part(shell(tube, 0.005), LINEN, 1, clothTex('#6E4326', 3)), a)
    // 斜肩带：背后 → 翻过右肩 → 胸前斜下 → 左腰
    const e = measure(
      meshes,
      (p) => Math.abs(p.x + 0.085) < 0.015 && p.y > armpit && p.y < armpit + 0.15,
      S,
    )
    const path: THREE.Vector3[] = [
      surf(armpit + 0.02, -Math.PI + 0.55, 0.012),
      new THREE.Vector3(-0.088, e.maxY + 0.012, (e.maxZ + e.minZ) / 2),
    ]
    const N = 7
    for (let i = 0; i <= N; i++) {
      const t = i / N
      const y = THREE.MathUtils.lerp(armpit + 0.03, hips.y + 0.1, t)
      const ang = THREE.MathUtils.lerp(-0.75, 1.15, t)
      path.push(surf(y, ang, 0.022))
    }
    // 拉普拉斯平滑几遍（两端不动），胸前那段顺着身体成一条平滑弧线，不跟着上衣边缘折角
    for (let pass = 0; pass < 4; pass++) {
      const prev = path.map((v) => v.clone())
      for (let i = 2; i < path.length - 1; i++)
        path[i]
          .copy(prev[i - 1])
          .add(prev[i + 1])
          .multiplyScalar(0.25)
          .addScaledVector(prev[i], 0.5)
    }
    const sg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), 48, 0.012, 6)
    attach('upperChest', part(sg, LEATHER, 1), new THREE.Vector3())
    // 肩带上一枚铜扣
    const buckle = part(
      new THREE.CylinderGeometry(0.016, 0.016, 0.008, 14).rotateX(Math.PI / 2),
      BRONZE,
      1,
    )
    attach('upperChest', buckle, surf(armpit - 0.05, -0.35, 0.026))
  }

  /** 不穿裙甲的流派的下半身：蛮族兽皮短裙、拳斗士宽腰布带、投枪兵 / 弓斗士阵营色短衣下摆 */
  const lowerBody = (skirtLen: number) => {
    if (gear === 'barbarian') {
      const top = UP(hips, 0.03)
      const g = loft(pts, top, UP(hips, -0.03 - skirtLen * 0.85), {
        t0: 0,
        t1: 1,
        rings: 5,
        sectors: 28,
        pad: 0.02,
        rMax: 0.24,
        flare: 0.38,
      })
      jag(g, 28, 5, 0.55)
      attach('hips', part(shell(g, 0.008), FUR_PAINT, 1.3, furTex()), top)
      // 细皮腰绳 + 阵营色宽腰布
      const sash = loft(pts, UP(hips, -0.01), UP(hips, 0.06), {
        t0: 0,
        t1: 1,
        rings: 2,
        pad: 0.026,
        rMax: 0.22,
      })
      attach(
        'hips',
        part(shell(sash, 0.006), TEAM, 1, clothTex(TEAM.shade, 3, TEAM.base)),
        UP(hips, -0.01),
      )
    } else if (gear === 'pugil') {
      // 宽阵营色腰布带 + 前后两片短布
      const sash = loft(pts, UP(hips, -0.03), UP(hips, 0.09), {
        t0: 0,
        t1: 1,
        rings: 3,
        pad: 0.02,
        rMax: 0.22,
      })
      attach(
        'hips',
        part(shell(sash, 0.008), TEAM, 1.1, clothTex(TEAM.shade, 3, TEAM.base)),
        UP(hips, -0.03),
      )
      for (const fz of [1, -1]) {
        const L = skirtLen * 0.75
        const f = new THREE.PlaneGeometry(0.16, L, 1, 3)
        if (fz < 0) f.rotateY(Math.PI)
        const p0 = surf(hips.y - 0.04 - L / 2, fz > 0 ? 0 : Math.PI, 0.015)
        attach('hips', part(shell(f, 0.004), LINEN, 0.9, clothTex(TEAM.base, 1)), p0)
      }
    } else {
      // 投枪兵 / 弓斗士：阵营色短衣下摆到大腿上部 + 一根皮腰绳
      const top = UP(hips, 0.07)
      const g = loft(pts, top, UP(hips, -0.03 - skirtLen * 0.7), {
        t0: 0,
        t1: 1,
        rings: 6,
        sectors: 28,
        pad: 0.016,
        rMax: 0.24,
        flare: 0.3,
      })
      attach('hips', part(shell(g, 0.005), TEAM, 1, clothTex('#F2E6C8', 3, TEAM.base)), top)
      const rope = loft(pts, UP(hips, 0.02), UP(hips, 0.04), {
        t0: 0,
        t1: 1,
        rings: 1,
        pad: 0.024,
        rMax: 0.22,
      })
      attach('hips', part(shell(rope, 0.006), LEATHER, 0.9), UP(hips, 0.02))
    }
  }

  // ── 腰：宽铜腰带 + 亚麻短裤（盖住底模内衣）+ 亚麻短裙到大腿中部 + 一圈皮条垂片（pteruges）+ 阵营色前片 ──
  {
    const armored = has('murmillo', 'thraex', 'hoplo')
    const a = UP(hips, -0.035)
    if (armored) {
      const belt = loft(pts, a, UP(hips, 0.075), { t0: 0, t1: 1, rings: 3, pad: 0.026, rMax: 0.22 })
      attach('hips', part(shell(belt, 0.01), BRONZE, 1.1, plateTex('band', 3)), a)
    }
    const e = measure(
      meshes,
      (p) => Math.abs(p.y - (hips.y + 0.03)) < 0.02 && Math.abs(p.x) < 0.2,
      S,
    )
    const rz = (e.maxZ - e.minZ) / 2 + 0.03
    const cz = (e.maxZ + e.minZ) / 2
    // 短裤：贴身，盖住内衣，任何机位都看不到
    const briefs = loft(pts, UP(hips, 0.01), UP(hips, -0.15), {
      t0: 0,
      t1: 1,
      rings: 6,
      pad: 0.007,
      rMax: 0.2,
    })
    // 深色缠腰布（不再是白色，免得从裙甲缝里看着像内衣）
    attach('hips', part(shell(briefs, 0.004), LEATHER, 0.8), UP(hips, 0.01))
    // 短裙
    const thigh = at('leftLowerLeg').y
    const skirtLen = hips.y - (hips.y + thigh) / 2 - 0.02 // 到大腿中部
    if (!armored) {
      lowerBody(skirtLen)
    } else {
      const skirt = loft(pts, UP(hips, -0.03), UP(hips, -0.03 - skirtLen), {
        t0: 0,
        t1: 1,
        rings: 5,
        pad: 0.022,
        rMax: 0.24,
        flare: 0.32,
      })
      attach('hips', part(shell(skirt, 0.005), LINEN, 1, clothTex(TEAM.base, 3)), UP(hips, -0.03))
      // 垂片：沿腰带一圈均匀排开、彼此略叠，盖住裙子的每一处接缝；都挂在胯上，腿怎么摆也不开缝
      const n = 20
      const yTop = hips.y - 0.02
      const len = skirtLen * 0.95
      const girth = Math.PI * ((e.maxX - e.minX) / 2 + rz + 0.04) // 腰一圈的近似周长
      const sw = (girth / n) * 1.4
      for (let i = 0; i < n; i++) {
        const ang = -Math.PI + ((i + 0.5) / n) * Math.PI * 2
        if (Math.abs(ang) < 0.46) continue // 正前方留给阵营色前片
        const p0 = surf(yTop, ang, 0.034, 0.02, 0.25)
        const strip = new THREE.Group()
        const leather = part(new THREE.BoxGeometry(sw, len, 0.006), LEATHER, 0.9)
        leather.position.y = -len / 2
        strip.add(leather)
        const tip = part(
          new THREE.BoxGeometry(sw * 1.05, 0.03, 0.009),
          BRONZE,
          0.9,
          plateTex('plate'),
        )
        tip.position.y = -len + 0.012
        strip.add(tip)
        strip.rotation.order = 'YXZ'
        strip.rotation.y = ang
        strip.rotation.x = -(0.36 + 0.06 * Math.abs(Math.sin(ang))) // 下摆往外张（−x 是往外），顺着短裙盖在裙面外
        attach('hips', strip, p0)
      }
      // 前片：阵营色，从腰带垂到垂片下沿，下端略收，金色滚边
      const flapL = len + 0.03
      const flap = new THREE.PlaneGeometry(0.18, flapL, 1, 4)
      const fp = flap.getAttribute('position')
      for (let i = 0; i < fp.count; i++) {
        const y = fp.getY(i)
        fp.setX(i, fp.getX(i) * (0.8 + (y / flapL + 0.5) * 0.4))
        fp.setZ(i, -((y / flapL - 0.5) ** 2) * 0.05)
      }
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
        new THREE.Vector3(0, yTop - flapL / 2 + 0.01, cz + rz + 0.012),
      )
    }
  }

  // ── 右臂：分节护臂（manica）：上臂 3 片 + 前臂 3 片弧形钢片，像瓦片一样往肘部方向叠
  //    （靠肘的那片压在上面），片与片之间有阴影线；前臂最后一片收窄停在腕上，拳头露出来 ──
  if (has('murmillo', 'thraex', 'hoplo')) {
    const fwd = new THREE.Vector3(0, 1, 0) // T-pose 手臂的「前方」取手背（+Y）
    const plates: [
      VRMHumanBoneName,
      THREE.Vector3,
      THREE.Vector3,
      number,
      number,
      number,
      number,
    ][] = [
      // 骨, 起点, 终点, t0, t1, 外扩, 收口
      ['rightUpperArm', rArm, rElbow, 0.18, 0.46, 0.014, 0.04],
      ['rightUpperArm', rArm, rElbow, 0.4, 0.7, 0.017, 0.04],
      ['rightUpperArm', rArm, rElbow, 0.64, 0.96, 0.02, 0.05],
      ['rightLowerArm', rElbow, rHand, 0.0, 0.32, 0.02, 0.0],
      ['rightLowerArm', rElbow, rHand, 0.27, 0.58, 0.017, -0.04],
      ['rightLowerArm', rElbow, rHand, 0.53, 0.82, 0.013, -0.1],
    ]
    for (const [bn, a, b, t0, t1, pad, flare] of plates) {
      const g = loft(pts, a, b, {
        t0,
        t1,
        rings: 2,
        sectors: 28,
        pad,
        rMax: 0.075,
        flare,
        front: fwd,
        ellipse: true,
      })
      attach(bn, part(shell(g, 0.005), STEEL, 1, mailTex()), a)
    }
    // 护肩：三片层叠的弧形甲片，从肩头往下一片压一片，每片一样厚、带描边
    for (let i = 0; i < 3; i++) {
      const g = loft(pts, rArm, rElbow, {
        t0: -0.02 + i * 0.1,
        t1: 0.1 + i * 0.1,
        rings: 2,
        sectors: 18,
        pad: 0.02 - i * 0.003,
        rMax: 0.09,
        flare: 0.22,
        arc: Math.PI * 1.3,
        front: new THREE.Vector3(0, 1, 0),
        ellipse: true,
      })
      attach(
        'rightUpperArm',
        part(shell(g, 0.006), i % 2 ? STEEL : BRONZE, 1.1, plateTex('plate')),
        rArm,
      )
    }
  }

  // ── 腿：铜护胫（ocrea，贴小腿、盖住膝盖、带护膝鼓包）或皮绑腿。
  //    鱼盔只护左腿（前腿）；色雷斯、重装枪两条腿都护，色雷斯再加绗缝大腿护垫；其余流派两腿绑皮条 ──
  for (const side of ['left', 'right'] as const) {
    const knee = at(`${side}LowerLeg`)
    const foot = at(`${side}Foot`)
    const greave = has('thraex', 'hoplo') || (gear === 'murmillo' && side === 'left')
    if (greave) {
      const g = loft(pts, knee, foot, {
        t0: -0.06, // 上端包住膝盖
        t1: 0.88,
        rings: 8,
        sectors: 14,
        pad: 0.014,
        rMax: 0.08,
        arc: Math.PI * 0.85,
        ellipse: true,
      })
      attach(`${side}LowerLeg`, part(shell(g, 0.008), BRONZE, 1.1, plateTex('plate')), knee)
      const kn = new THREE.SphereGeometry(0.036, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)
      kn.rotateX(Math.PI / 2)
      kn.scale(1.15, 1.25, 0.6)
      const ke = measure(
        meshes,
        (p) => Math.abs(p.y - knee.y) < 0.02 && Math.abs(p.x - knee.x) < 0.07,
        S,
      )
      attach(
        `${side}LowerLeg`,
        part(shell(kn, 0.006), BRONZE, 1.1, plateTex('dome')),
        new THREE.Vector3(knee.x, knee.y + 0.01, ke.maxZ + 0.022),
      )
      if (gear === 'thraex') {
        // 绗缝大腿护垫（亚麻，横向几道缝线）
        const hip = at(`${side}UpperLeg`)
        const q = loft(pts, hip, knee, {
          t0: 0.35,
          t1: 0.98,
          rings: 4,
          sectors: 20,
          pad: 0.01,
          rMax: 0.12,
          ellipse: true,
        })
        attach(`${side}UpperLeg`, part(shell(q, 0.006), LINEN, 1, quiltTex()), hip)
      }
    } else if (gear === 'barbarian') {
      // 毛皮裹腿：从小腿中段裹到脚踝，上沿参差
      const w = loft(pts, foot, knee, {
        t0: 0.08,
        t1: 0.6,
        rings: 3,
        sectors: 20,
        pad: 0.012,
        rMax: 0.09,
      })
      jag(w, 20, 3, 0.5)
      attach(`${side}LowerLeg`, part(shell(w, 0.006), FUR_PAINT, 1.2, furTex()), foot)
    } else if (gear !== 'pugil') {
      for (const t of [0.55, 0.7, 0.85]) {
        const w = loft(pts, knee, foot, {
          t0: t,
          t1: t + 0.09,
          rings: 1,
          sectors: 20,
          pad: 0.004,
          rMax: 0.08,
        })
        attach(`${side}LowerLeg`, part(shell(w, 0.004), LEATHER, 0.9), knee)
      }
    }
  }

  // ── 凉鞋：光脚 + 皮带（踝上一圈、脚背一圈、一条从脚背到踝的竖带），男女一致 ──
  for (const side of ['left', 'right'] as const) {
    const knee = at(`${side}LowerLeg`)
    const foot = at(`${side}Foot`)
    const toes = at(`${side}Toes`)
    const ankle = loft(pts, knee, foot, {
      t0: 0.9,
      t1: 0.95,
      rings: 1,
      sectors: 20,
      pad: 0.003,
      rMax: 0.07,
    })
    attach(`${side}LowerLeg`, part(shell(ankle, 0.003), LEATHER, 0.8), knee)
    // 脚背：两道整圈贴着脚的带子（量脚的网格，绕脚一圈，底下那半被鞋底挡住）
    for (const t of [0.5, 0.85]) {
      const g = loft(pts, foot, toes, {
        t0: t,
        t1: t + 0.12,
        rings: 1,
        sectors: 20,
        pad: 0.003,
        rMax: 0.05,
      })
      attach(`${side}Foot`, part(shell(g, 0.003), LEATHER, 0.8), foot)
    }
    // 鞋底：按脚掌投影的外廓做一块薄皮底，垫在脚下
    {
      const fe = measure(
        meshes,
        (p) =>
          Math.abs(p.x - foot.x) < 0.07 &&
          p.y < foot.y &&
          p.z > foot.z - 0.07 &&
          p.z < toes.z + 0.07,
        S,
      )
      const cx = (fe.maxX + fe.minX) / 2
      const cz = (fe.maxZ + fe.minZ) / 2
      const sole = new THREE.CylinderGeometry(1, 1, 0.008, 24)
      sole.scale((fe.maxX - fe.minX) / 2 + 0.006, 1, (fe.maxZ - fe.minZ) / 2 + 0.008)
      attach(`${side}Foot`, part(sole, LEATHER, 0.8), new THREE.Vector3(cx, fe.minY - 0.003, cz))
    }
  }

  // ── 头盔：开面圆盔（脸整个露出来）+ 前窄后宽往后下斜的檐 + 两侧护颊；盔冠按流派换 ──
  if (has('murmillo', 'thraex', 'hoplo')) {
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
    attach(
      'head',
      part(shell(brim, 0.0035), BRONZE, 1, plateTex('dome')),
      new THREE.Vector3(0, baseY, cz),
    )
    // 护颊：贴着脸颊的弧形片（从脸和头发的网格量出来），从檐下垂到下颌，留出整张脸
    {
      const facePts = (() => {
        const out: number[] = []
        const p = new THREE.Vector3()
        for (const m of [...meshes, ...hair]) {
          const pos = m.geometry.getAttribute('position')
          for (let i = 0; i < pos.count; i++) {
            p.fromBufferAttribute(pos, i)
            if (p.y > head.y - 0.06 && p.y < baseY + 0.01) out.push(p.x * S, p.y, p.z * S)
          }
        }
        return new Float32Array(out)
      })()
      const top = new THREE.Vector3(0, baseY + 0.004, cz)
      const bot = new THREE.Vector3(0, head.y - 0.01, cz)
      for (const sx of [-1, 1]) {
        const g = loft(facePts, top, bot, {
          t0: 0,
          t1: 1,
          rings: 4,
          sectors: 8,
          pad: 0.005,
          rMax: 0.2,
          arc: 0.7,
          front: new THREE.Vector3(sx, 0, 0.75),
        })
        attach('head', part(shell(g, 0.0025), BRONZE_FLAT, 1.1, guardTex()), top)
        // 两颗铆钉（取护颊中线上第 1、3 圈的点，往外顶一点）
        const gp = g.getAttribute('position')
        for (const ring of [1, 3]) {
          const v = new THREE.Vector3().fromBufferAttribute(gp, ring * 9 + 4)
          const out = new THREE.Vector3(v.x, 0, v.z - (cz - top.z)).normalize()
          const rv = part(new THREE.SphereGeometry(0.0055, 8, 6), STEEL, 0.6)
          attach('head', rv, v.add(top).addScaledVector(out, 0.003))
        }
      }
    }
    if (gear === 'murmillo') {
      // 马鬃冠：一整块连续的毛团（像二次元头发的一束）。沿盔顶从额前到脑后一条弧；每一站的截面是
      // 一个闭合的「水滴」：根部宽、往梢部收成软尖，梢部往后弯；顶边起伏成 6 个圆钝的尖。
      // 着色走 MToon：根深海军蓝 → 梢亮钴蓝，手挑阴影色，鬃线 + 一道天使环高光。
      const headH = top0 - head.y + 0.05
      const crestH = headH * 0.45
      const maneW = rx * 0.45 // 根部半宽
      const mane = (() => {
        const N = 40 // 沿弧
        const M = 20 // 截面一圈
        const pos: number[] = []
        const uv: number[] = []
        const idx: number[] = []
        const teeth = 6
        for (let i = 0; i <= N; i++) {
          const t = i / N
          const th = THREE.MathUtils.lerp(0.4, Math.PI * 0.95, t)
          const by = ry * Math.sin(th) * 0.97
          const bz = rz * Math.cos(th) * 0.97
          // 前低后高：从额前一点点起，往后越来越高，到尾端收一下（往后飘）
          const env =
            (0.3 + 0.7 * Math.pow(t, 0.85)) * (t < 0.88 ? 1 : 1 - ((t - 0.88) / 0.12) * 0.7)
          const bump = 1 - 0.1 * (1 - Math.cos(2 * Math.PI * t * teeth)) * 0.5
          const hh = crestH * env * bump + 0.004
          const ww = maneW * (0.3 + 0.7 * Math.sqrt(env))
          for (let j = 0; j < M; j++) {
            const sAng = (j / M) * Math.PI * 2
            const v = (1 - Math.cos(sAng)) / 2 // 0 根 → 1 梢
            // 截面：越往梢越窄（软尖），根部略收进盔里
            const x = Math.sin(sAng) * ww * (0.3 + 0.7 * Math.pow(1 - v, 0.6))
            const y = by - 0.008 + hh * v
            const z = bz - hh * 0.95 * v * v - hh * 0.1 * v
            pos.push(x, y, z)
            uv.push(t, v)
          }
        }
        for (let i = 0; i < N; i++)
          for (let j = 0; j < M; j++) {
            const a = i * M + j
            const b = i * M + ((j + 1) % M)
            const c = a + M
            const d = b + M
            idx.push(a, c, b, b, c, d)
          }
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
        g.setIndex(idx)
        g.computeVertexNormals()
        return g
      })()
      const maneTex = (() => {
        const [c, g] = canvas(256, 256)
        const tc = new THREE.Color(TEAM.base)
        const root = tc.clone().multiplyScalar(0.28).lerp(new THREE.Color('#10162e'), 0.4)
        const tip = tc.clone().lerp(new THREE.Color('#ffffff'), 0.1)
        // 哑光：大块平涂的明暗，根（贴图下方）深 → 梢（上方）亮，全身图里也看得出
        const grd = g.createLinearGradient(0, 256, 0, 0)
        grd.addColorStop(0, root.getStyle())
        grd.addColorStop(0.35, root.clone().lerp(tc, 0.5).getStyle())
        grd.addColorStop(0.7, tc.getStyle())
        grd.addColorStop(1, tip.getStyle())
        g.fillStyle = grd
        g.fillRect(0, 0, 256, 256)
        // 鬃线：顺着根 → 梢的细深线
        g.strokeStyle = root.getStyle()
        g.globalAlpha = 0.35
        g.lineWidth = 1.5
        for (let i = 0; i < 14; i++) {
          const x = 9 + i * 18
          g.beginPath()
          g.moveTo(x, 256)
          g.quadraticCurveTo(x + 4, 150, x + 10, 30 + (i % 3) * 12)
          g.stroke()
        }
        // 天使环：扇面上三分之一处一段短而干净的亮带（两端圆头）
        g.globalAlpha = 0.5
        g.strokeStyle = '#ffffff'
        g.lineWidth = 12
        g.lineCap = 'round'
        g.beginPath()
        g.moveTo(104, 76)
        g.lineTo(160, 76)
        g.stroke()
        g.globalAlpha = 1
        return tex(c)
      })()
      // 颜色全在贴图里；阴影色手挑（偏紫的深色），乘在贴图上
      const manePaint: Paint = { base: '#ffffff', shade: '#55508A' }
      attach('head', part(mane, manePaint, 1, maneTex), C)
    }
    if (gear === 'thraex') {
      // 色雷斯的鹰首冠：从脑后沿盔顶隆起、在额前往前下方勾出去的一道弯钩（剪影标志）
      const hook = new THREE.Shape()
      const L = rz * 2.1
      const Hh = ry * 1.25
      hook.moveTo(-L * 0.5, 0)
      hook.quadraticCurveTo(-L * 0.45, Hh * 0.9, L * 0.1, Hh)
      hook.quadraticCurveTo(L * 0.55, Hh * 1.02, L * 0.62, Hh * 0.55)
      hook.lineTo(L * 0.5, Hh * 0.62)
      hook.quadraticCurveTo(L * 0.4, Hh * 0.78, L * 0.1, Hh * 0.7)
      hook.quadraticCurveTo(-L * 0.25, Hh * 0.6, -L * 0.3, 0)
      hook.lineTo(-L * 0.5, 0)
      const hg = new THREE.ExtrudeGeometry(hook, {
        depth: 0.018,
        bevelEnabled: true,
        bevelSize: 0.004,
        bevelThickness: 0.004,
        bevelSegments: 1,
      })
      hg.translate(0, 0, -0.009)
      hg.rotateY(-Math.PI / 2) // Shape 的 x（前后）→ 规范 +Z 朝前
      attach(
        'head',
        part(hg, BRONZE, 1.2, plateTex('plate')),
        new THREE.Vector3(0, baseY + ry * 0.55, cz),
      )
      // 鹰首下挂一小撮阵营色马鬃
      const tuft = new THREE.ConeGeometry(0.03, 0.12, 8)
      tuft.rotateX(Math.PI)
      attach(
        'head',
        part(tuft, TEAM, 1),
        new THREE.Vector3(0, baseY + ry * 0.55 + Hh * 0.45, cz + L * 0.6),
      )
    }
    if (gear === 'hoplo') {
      // 重装枪斗士：盔两侧各一根高高竖起的长羽（阵营色，白尖），剪影像一对角
      for (const sx of [-1, 1]) {
        const f = new THREE.Shape()
        f.moveTo(-0.02, 0)
        f.quadraticCurveTo(-0.075, 0.16, -0.01, 0.34)
        f.quadraticCurveTo(0.06, 0.2, 0.02, 0)
        f.lineTo(-0.02, 0)
        const fg = new THREE.ExtrudeGeometry(f, { depth: 0.006, bevelEnabled: false })
        fg.translate(0, 0, -0.003)
        fg.rotateZ(-sx * 0.28)
        attach('head', part(fg, TEAM, 1), new THREE.Vector3(sx * rx * 0.92, baseY + ry * 0.3, cz))
        const sock = new THREE.CylinderGeometry(0.012, 0.014, 0.05, 8)
        sock.rotateZ(-sx * 0.28)
        attach(
          'head',
          part(sock, BRONZE, 1),
          new THREE.Vector3(sx * rx * 0.95, baseY + ry * 0.3, cz),
        )
      }
    }
    // 冠座：一条铜脊沿着盔顶
    const ridge = new THREE.TorusGeometry(1, 0.012 / ry, 6, 24, Math.PI)
    ridge.rotateY(Math.PI / 2)
    ridge.scale(ry, ry * 1.02, rz * 1.02)
    attach('head', part(ridge, BRONZE, 1), C)
  }

  // ── 不戴开面盔的流派：弓斗士尖顶盔；投枪兵飘带头巾；拳斗士发带；蛮族光头发 + 肩上毛皮披肩 ──
  {
    const top0 = measure(hair, () => true, S).maxY
    const browY = head.y + (top0 - head.y) * 0.5
    const e = measure(hair, (p) => p.y > browY, S)
    const cz = (e.maxZ + e.minZ) / 2
    const rx = (e.maxX - e.minX) / 2 + 0.008
    const rz = (e.maxZ - e.minZ) / 2 + 0.01
    if (gear === 'archer') {
      // 尖顶盔：圆盔身 + 往上收成尖的锥顶（剪影一眼是「尖」），下沿一圈钢箍
      const ry = top0 - browY + 0.02
      const g = new THREE.LatheGeometry(
        [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1].map(
          (t) =>
            new THREE.Vector2(
              Math.max(0.001, Math.cos(t * Math.PI * 0.5) ** 0.7),
              t * (1 + 0.9 * t * t),
            ),
        ),
        32,
      )
      g.scale(rx, ry, rz)
      attach(
        'head',
        part(shell(g, 0.006), BRONZE, 1.2, plateTex('dome', 3)),
        new THREE.Vector3(0, browY, cz),
      )
      const band2 = new THREE.TorusGeometry(1, 0.008 / rx, 6, 40)
      band2.rotateX(Math.PI / 2)
      band2.scale(rx * 1.02, rx, rz * 1.02)
      attach('head', part(band2, STEEL, 0.9), new THREE.Vector3(0, browY + 0.006, cz))
      // 后颈一片锁子护颈（钢）
      const nk = loft(pts, UP(head, -0.02), UP(head, -0.1), {
        t0: 0,
        t1: 1,
        rings: 2,
        sectors: 16,
        pad: 0.03,
        rMax: 0.15,
        arc: Math.PI,
        front: new THREE.Vector3(0, 0, -1),
        ellipse: true,
      })
      attach('head', part(shell(nk, 0.004), STEEL, 1, mailTex()), UP(head, -0.02))
    }
    if (has('veles', 'pugil')) {
      // 发带：额头一圈阵营色布；投枪兵在脑后系结、两条飘带往后飘
      const hb = new THREE.TorusGeometry(1, 0.009 / rx, 6, 40)
      hb.rotateX(Math.PI / 2)
      hb.scale(rx * 0.98, rx * 1.4, rz * 0.98)
      attach('head', part(hb, TEAM, 0.9), new THREE.Vector3(0, browY - 0.005, cz))
      if (gear === 'veles') {
        for (const sx of [-1, 1]) {
          const rp: THREE.Vector3[] = []
          for (let i = 0; i <= 8; i++) {
            const t = i / 8
            rp.push(
              new THREE.Vector3(
                sx * (0.015 + t * 0.06),
                browY - t * 0.16 + Math.sin(t * 6) * 0.012,
                cz - rz - t * 0.22,
              ),
            )
          }
          const rg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rp), 24, 0.011, 4)
          rg.scale(1, 1, 1)
          attach('head', part(rg, TEAM, 0.8), new THREE.Vector3())
        }
      }
    }
    if (gear === 'barbarian') {
      // 左肩搭一小张兽皮：沿肩头（肩关节 → 三角肌外）做一段弧，跟着上臂走，从胸前翻过肩顶垂到背后，前后两边和外沿都是毛簇
      const lsh = at('leftUpperArm')
      const ha = new THREE.Vector3(lsh.x - 0.03, lsh.y - 0.01, lsh.z)
      const hb = new THREE.Vector3(lsh.x + 0.14, lsh.y - 0.03, lsh.z)
      const hide = loft(pts, ha, hb, {
        t0: 0,
        t1: 1,
        rings: 4,
        sectors: 18,
        pad: 0.022,
        rMax: 0.12,
        flare: 0.05,
        arc: Math.PI * 1.2,
        front: new THREE.Vector3(0, 1, 0),
      })
      jag(hide, 18, 4, 0.55, true, true)
      // 毛色二分按「离肩顶多远」走：肩顶是根（深），垂下来的边是梢（亮）
      const huv = hide.getAttribute('uv')
      for (let n = 0; n < huv.count; n++) {
        const u = huv.getX(n)
        huv.setXY(n, huv.getY(n) * 0.6, Math.abs(u * 2 - 1))
      }
      attach('leftUpperArm', part(shell(hide, 0.012), FUR_PAINT, 1.3, furTex()), ha)
      // 脸上的阵营色战纹：两颊各两道斜杠
      const faceZ = (x: number, y: number) => {
        let z = -1
        for (let k = 0; k < pts.length; k += 3)
          if (Math.abs(pts[k] - x) < 0.006 && Math.abs(pts[k + 1] - y) < 0.006)
            z = Math.max(z, pts[k + 2])
        return z
      }
      for (const sx of [-1, 1])
        for (const dy of [0, -0.014]) {
          const line: THREE.Vector3[] = []
          for (let i = 0; i <= 4; i++) {
            const t = i / 4
            const x = sx * (0.028 + t * 0.03)
            const y = head.y + 0.045 + dy - t * 0.012
            line.push(new THREE.Vector3(x, y, faceZ(x, y) + 0.0025))
          }
          if (line.some((v) => v.z < head.z)) continue
          const tg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line), 8, 0.003, 4)
          attach('head', part(tg, TEAM, 0), new THREE.Vector3())
        }
    }
  }

  // ── 背上的东西：投枪兵一捆两支备用投枪；弓斗士箭囊 ──
  if (has('veles', 'archer')) {
    const back = surf(chest.y, Math.PI, 0.05)
    const g = new THREE.Group()
    if (gear === 'veles') {
      for (const dx of [-0.02, 0.02]) {
        const jv = javelin(1.1)
        jv.position.x = dx
        g.add(jv)
      }
      g.rotation.z = 0.5
    } else {
      const q = new THREE.CylinderGeometry(0.05, 0.04, 0.5, 12, 1, true)
      g.add(part(shell(q, 0.004), LEATHER, 1.1))
      for (let i = 0; i < 5; i++) {
        const sh = part(
          new THREE.CylinderGeometry(0.004, 0.004, 0.2, 4),
          { base: '#C9A36A', shade: '#7A5A30' },
          0.6,
        )
        sh.position.set(((i % 3) - 1) * 0.02, 0.32, ((i % 2) - 0.5) * 0.02)
        g.add(sh)
        const fl = part(new THREE.BoxGeometry(0.03, 0.06, 0.002), TEAM, 0.6)
        fl.position.set(((i % 3) - 1) * 0.02, 0.4, ((i % 2) - 0.5) * 0.02)
        g.add(fl)
      }
      g.rotation.z = -0.4
    }
    attach('upperChest', g, back)
  }

  // ── 盾：鱼盔的大弧形长方盾（scutum）。阵营色面 + 铜边 + 中心凸 ──
  // 盾是副手装备，只配单手兵器（规则见 domain/combat/loadout.ts）。画面跟规则走：
  // 只有真的举着盾的人（行头 = 鱼盔）才画盾。色雷斯（短剑、没练盾）和枪斗士（长枪是双手兵器）
  // 以前各挂一面装饰小盾，规则里却挡不了刀 —— 去掉了，下面 thraex / hoplo 的分支留着备用。
  if (has('murmillo')) {
    // 按持盾者身高定尺寸：盾高 = 下巴到大腿中段（静止姿势量），宽 = 高 × 0.6
    const chin = head.y - 0.03
    const midThigh = (hips.y + at('leftLowerLeg').y) / 2
    const H0 = THREE.MathUtils.clamp(chin - midThigh, 0.4, 0.75)
    const H = gear === 'thraex' ? H0 * 0.55 : H0
    const W = gear === 'thraex' ? H * 0.92 : H * 0.6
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
    if (gear === 'hoplo') {
      // 小圆盾：面朝 +Y 的圆片（阵营色面 + 铜边）
      const R = H0 * 0.36
      const disc = new THREE.CylinderGeometry(R, R, 0.016, 40)
      sh.add(part(disc, { base: '#ffffff', shade: '#8A8FA8' }, 2, shieldFace(TEAM.base)))
      const rim = new THREE.TorusGeometry(R, 0.014, 6, 48)
      rim.rotateX(Math.PI / 2)
      sh.add(part(rim, BRONZE, 1.2))
    } else
      sh.add(
        part(shell(face, 0.012), { base: '#ffffff', shade: '#8A8FA8' }, 2, shieldFace(TEAM.base)),
      )
    // 盾背的横把手（铁色，两颗铆点）：拳头正好握在这里
    {
      const bar = part(
        new THREE.CylinderGeometry(0.011, 0.011, 0.13, 8).rotateZ(Math.PI / 2),
        STEEL,
        1,
      )
      bar.position.set(0, -0.06, 0)
      sh.add(bar)
      for (const x of [-0.065, 0.065]) {
        const post = part(new THREE.BoxGeometry(0.014, 0.06, 0.02), STEEL, 1)
        post.position.set(x, -0.03, 0)
        sh.add(post)
        const rv = part(new THREE.SphereGeometry(0.008, 8, 6), STEEL, 0.6)
        rv.position.set(x, 0.012, 0)
        sh.add(rv)
      }
    }
    // 中心凸（umbo）
    const boss = new THREE.SphereGeometry(H * 0.115, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2)
    boss.scale(1, 0.6, 1)
    sh.add(part(boss, BRONZE, 1.6))
    // 铜包边：上下两道沿弧、左右两道直条；中间一道竖脊
    if (gear !== 'hoplo')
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
    if (gear !== 'hoplo')
      for (const x0 of [-W / 2, W / 2]) {
        const [x, y] = curve(x0)
        const bar = part(new THREE.BoxGeometry(0.026, 0.02, H), BRONZE, 1.2)
        bar.position.set(x, y + 0.006, 0)
        bar.rotation.z = -x0 / Rc
        sh.add(bar)
      }
    sh.userData.shield = true
    held.push({ obj: sh, hand: 'leftHand', mode: 'shield' })
  }

  // ── 右手（和弓斗士的左手）拿的东西 ──
  if (gear === 'murmillo')
    held.push({
      obj: sword(0.46, 1, 0.1),
      hand: 'rightHand',
      mode: 'blade',
      hint: [-0.7, -0.35, -0.6],
    })
  if (gear === 'thraex')
    held.push({ obj: sica(), hand: 'rightHand', mode: 'blade', hint: [-0.1, 0.45, 1] })
  if (gear === 'barbarian')
    held.push({
      obj: sword(0.95, 1.7, 0.22),
      hand: 'rightHand',
      mode: 'pole',
      hint: [-0.35, 0.55, -0.75],
    })
  if (gear === 'hoplo')
    held.push({ obj: spear(1.9), hand: 'rightHand', mode: 'pole', hint: [0.05, -0.18, 1] })
  if (gear === 'veles')
    held.push({ obj: javelin(1.25), hand: 'rightHand', mode: 'pole', hint: [0.15, 0.3, 1] })
  if (gear === 'archer') {
    held.push({ obj: bow(), hand: 'leftHand', mode: 'bow', hint: [0.05, 1, 0.05] })
    const arrow = javelin(0.62, true)
    held.push({ obj: arrow, hand: 'rightHand', mode: 'pole', hint: [0.75, 0, 0.66] })
  }
  if (gear === 'pugil') {
    held.push({ obj: glove(TEAM), hand: 'leftHand', mode: 'glove' })
    held.push({ obj: glove(TEAM), hand: 'rightHand', mode: 'glove' })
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
  for (const { obj, hand, mode, hint } of held) {
    const left = hand === 'leftHand'
    const knuckle: VRMHumanBoneName = left ? 'leftMiddleProximal' : 'rightMiddleProximal'
    const wrist = wp(hand)
    const fist = wrist.clone().lerp(wp(knuckle), 0.8)
    const fore = fist
      .clone()
      .sub(wp(left ? 'leftLowerArm' : 'rightLowerArm'))
      .normalize()
    if (mode === 'shield') {
      // 亮相：盾面往持盾一侧转，躯干和脸露出来；法线去掉沿前臂的大部分，前臂贴在盾背后
      const n = dirW(0.64, 0, 0.77)
      n.sub(fore.clone().multiplyScalar(n.dot(fore) * 0.6)).normalize()
      n.y = 0
      n.normalize()
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n)
      // 让盾的「高」（局部 Z）尽量朝上
      const up = new THREE.Vector3(0, 0, 1).applyQuaternion(q)
      const want = new THREE.Vector3(0, 1, 0).sub(n.clone().multiplyScalar(n.y)).normalize()
      const tw = new THREE.Quaternion().setFromUnitVectors(up, want)
      obj.quaternion.copy(tw.multiply(q))
      // 拳头正好握在盾背的横把手上（把手在盾面后 6cm）
      obj.position.copy(fist).add(n.multiplyScalar(0.06))
    } else if (mode === 'blade') {
      // 剑身和前臂成 90°（手腕扣着），方向按提示
      const d = dirW(...hint!)
      d.sub(fore.clone().multiplyScalar(d.dot(fore))).normalize()
      obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)
      obj.position.copy(fist).add(d.multiplyScalar(0.06))
    } else if (mode === 'pole') {
      // 长柄：原点就是握点，轴朝提示方向
      obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dirW(...hint!))
      obj.position.copy(fist)
    } else if (mode === 'bow') {
      // 弓：弓臂竖着，弓背（局部 +Z）朝前
      const d = dirW(...hint!)
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)
      const z = new THREE.Vector3(0, 0, 1).applyQuaternion(q)
      const f = dirW(0.3, 0, 1)
      f.sub(d.clone().multiplyScalar(f.dot(d))).normalize()
      obj.quaternion.copy(new THREE.Quaternion().setFromUnitVectors(z, f).multiply(q))
      obj.position.copy(fist)
    } else {
      // 拳套：顺着前臂套在拳头上
      obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), fore)
      obj.position.copy(fist)
    }
    obj.updateMatrix()
    obj.matrixWorld.copy(obj.matrix)
    bone(hand).attach(obj)
    obj.userData.rest = { p: obj.position.clone(), q: obj.quaternion.clone() }
    // 动画片段用的握法：T-pose 掌心朝下时，握着的东西沿前后方向穿过拳心、刃从拇指一侧朝前伸出。
    // 标准化手骨静止时轴和规范坐标对齐，所以在手骨局部就是 (0, 0, S)。
    if (mode === 'blade' || mode === 'pole') {
      const fwd = new THREE.Vector3(0, 0, S)
      const fl = bone(hand).worldToLocal(fist.clone())
      obj.userData.clipRest = {
        p: mode === 'blade' ? fl.addScaledVector(fwd, 0.06) : fl,
        q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), fwd),
      }
    } else if (mode === 'bow') {
      // 弓：弓臂沿手骨的竖轴，弓背朝手臂伸出去的方向（T-pose 时左手是 +X）。
      // 手垂着时弓横在身侧，手臂平举时弓竖着对准前方。
      obj.userData.clipRest = {
        p: bone(hand).worldToLocal(fist.clone()),
        q: new THREE.Quaternion().setFromRotationMatrix(
          new THREE.Matrix4().makeBasis(
            new THREE.Vector3(0, 0, -S),
            new THREE.Vector3(0, 1, 0),
            new THREE.Vector3(S, 0, 0),
          ),
        ),
      }
    }
  }

  // ── 出招时每帧摆手持物：先回到挂上去时的样子（跟着手腕），再按姿势给的指向转过去 ──
  const bowObj = held.find((e) => e.mode === 'bow')?.obj
  const nockObj = gear === 'archer' ? held.find((e) => e.hand === 'rightHand')?.obj : undefined
  const fistW = (left: boolean) =>
    wp(left ? 'leftHand' : 'rightHand').lerp(
      wp(left ? 'leftMiddleProximal' : 'rightMiddleProximal'),
      0.8,
    )
  const qa = new THREE.Quaternion()
  const qb = new THREE.Quaternion()
  let clipOn = false
  const update = (pose: VrmPose) => {
    vrm.scene.updateMatrixWorld(true)
    const sq = vrm.scene.getWorldQuaternion(new THREE.Quaternion())
    if (S < 0) sq.multiply(new THREE.Quaternion().setFromAxisAngle(Y, Math.PI))
    const w = pose.tipW ?? 0
    for (const { obj, hand } of held) {
      const r = ((clipOn && obj.userData.clipRest) || obj.userData.rest) as {
        p: THREE.Vector3
        q: THREE.Quaternion
      }
      obj.position.copy(r.p)
      obj.quaternion.copy(r.q)
      if (w <= 0) continue
      obj.updateMatrixWorld(true)
      const left = hand === 'leftHand'
      let want: THREE.Vector3 | null = null
      if (obj === nockObj && bowObj) {
        // 箭：从右手指向弓把
        want = bowObj.getWorldPosition(new THREE.Vector3()).sub(fistW(false)).normalize()
      } else {
        const tip = left ? pose.leftTip : pose.rightTip
        if (tip) want = new THREE.Vector3(...tip).normalize().applyQuaternion(sq)
      }
      if (!want) continue
      const fist = fistW(left)
      const pw = obj.getWorldPosition(new THREE.Vector3())
      obj.getWorldQuaternion(qa)
      const axis = Y.clone().applyQuaternion(qa)
      qb.setFromUnitVectors(axis, want)
      const turn = new THREE.Quaternion().slerp(qb, w)
      const nq = turn.clone().multiply(qa)
      const np = pw.sub(fist).applyQuaternion(turn).add(fist)
      // 世界 → 骨骼局部
      const parent = obj.parent!
      parent.getWorldQuaternion(qa)
      obj.quaternion.copy(qa.invert().multiply(nq))
      obj.position.copy(parent.worldToLocal(np))
    }
    if (bowObj) {
      const d = pose.bowDraw ?? 0
      bowObj.updateMatrixWorld(true)
      if (d > 0.01) {
        const st = bowObj.userData.string as { top: THREE.Vector3; bot: THREE.Vector3 }
        const mid = st.top.clone().lerp(st.bot, 0.5)
        const nock = bowObj.worldToLocal(fistW(false))
        setBowString(bowObj, mid.lerp(nock, d))
      } else setBowString(bowObj, null)
    }
  }

  // 主武器（刀光、命中点用）：刃尖在武器局部坐标里的位置
  const main = held.find((e) => e.hand === 'rightHand') ?? held.find((e) => e.mode === 'bow')
  const tipLocal = new THREE.Vector3(0, TIP_Y[gear], 0)
  const kit: VrmKit = {
    update,
    clipGrip: (on: boolean) => {
      clipOn = on
      for (const { obj } of held) {
        const r = (on && obj.userData.clipRest) || obj.userData.rest
        obj.position.copy(r.p)
        obj.quaternion.copy(r.q)
      }
    },
    showWeapon: (on: boolean) => {
      if (main) main.obj.visible = on
    },
    layShield: (w: number) => {
      for (const { obj, mode } of held) {
        if (mode !== 'shield' || !obj.parent) continue
        const r = (clipOn && obj.userData.clipRest) || obj.userData.rest
        obj.quaternion.copy(r.q)
        if (w <= 0) continue
        obj.parent.updateWorldMatrix(true, false)
        const pq = obj.parent.getWorldQuaternion(new THREE.Quaternion())
        const wq = pq.clone().multiply(r.q)
        // 盾面法线是局部 Y：倒向离它近的那一面（朝天或朝地），转得最少
        const n = new THREE.Vector3(0, 1, 0).applyQuaternion(wq)
        const flat = new THREE.Quaternion().setFromUnitVectors(
          n,
          new THREE.Vector3(0, n.y >= 0 ? 1 : -1, 0),
        )
        obj.quaternion.slerp(pq.invert().multiply(flat.multiply(wq)), Math.min(1, w))
      }
    },
    weapon: main?.obj,
    tip: (out: THREE.Vector3) =>
      main ? out.copy(tipLocal).applyMatrix4(main.obj.matrixWorld) : out.set(0, 0, 0),
    grip: (out: THREE.Vector3) => (main ? main.obj.getWorldPosition(out) : out.set(0, 0, 0)),
    missile: gear === 'archer' || gear === 'veles' ? main?.obj : undefined,
  }
  // 合并：贴身零件按骨骼合，手持物各自合（弓有会动的弦，不合）
  for (const pack of wraps.values()) mergeStatic(pack)
  for (const { obj, mode } of held) if (mode !== 'bow') mergeStatic(obj)
  vrm.scene.userData.vrmKit = kit
  return kit
}
