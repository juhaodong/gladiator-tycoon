// 鱼盔斗士（murmillo）装备：代码生成，挂在 VRM 的标准化骨骼上。
//
// 标准化骨骼静止时是 T-pose、轴和世界对齐，所以零件按「T-pose 世界坐标」摆，
// 再减去骨骼的世界位置当局部偏移。身体尺寸（胸围、臂粗、腿粗、头发外廓）从底模网格里量，
// 换底模时装备自己贴合。
//
// 材质用二次元头部原型那套二分着色 + 屏幕等宽描边，和 VRM 的 MToon 观感一致。

import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { VRM, VRMHumanBoneName } from '@pixiv/three-vrm'

import { MToonMaterial } from '@pixiv/three-vrm'
import { outlineMat } from '../anime/head'
import { applyVrmPose, type VrmPose } from './pose'

const INK = '#1C1420'

interface Paint {
  base: string
  shade: string
  bias?: number
}
const BRONZE: Paint = { base: '#B4976A', shade: '#5A4028', bias: 0.15 }
const STEEL: Paint = { base: '#C4D4EC', shade: '#46556E', bias: 0.3 }
// 亚麻偏冷白、阴影偏蓝灰：和暖色皮肤拉开
const LINEN: Paint = { base: '#F4F1EA', shade: '#9C9AAE' }
const LEATHER: Paint = { base: '#7A4A2A', shade: '#40220F' }

function teamPaint(team: string): Paint {
  const c = new THREE.Color(team)
  const hsl = { h: 0, s: 0, l: 0 }
  c.getHSL(hsl)
  const shade = new THREE.Color().setHSL((hsl.h + 0.97) % 1, Math.min(1, hsl.s * 1.05), hsl.l * 0.5)
  return { base: `#${c.getHexString()}`, shade: `#${shade.getHexString()}` }
}

// 材质：和底模同一套 MToon（同样吃场景灯光、同样的二分明暗），金属再叠一张代码画的 matcap 高光
let METAL_CAP: THREE.Texture | null = null
function metalCap(): THREE.Texture {
  if (METAL_CAP) return METAL_CAP
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = '#000'
  g.fillRect(0, 0, 128, 128)
  // 上方一道硬边亮带 + 下方一道弱反光：二次元金属的「两道光」
  g.fillStyle = '#fff'
  g.beginPath()
  g.ellipse(64, 40, 46, 13, -0.2, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#6a6a6a'
  g.beginPath()
  g.ellipse(64, 104, 40, 6, 0, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#fff'
  g.beginPath()
  g.arc(44, 34, 6, 0, Math.PI * 2)
  g.fill()
  METAL_CAP = new THREE.CanvasTexture(c)
  METAL_CAP.colorSpace = THREE.SRGBColorSpace
  return METAL_CAP
}

const matCache = new Map<string, THREE.Material>()
function paintMat(p: Paint, map?: THREE.Texture) {
  const k = `${p.base}|${p.shade}|${p.bias ?? 0}|${map?.uuid ?? ''}`
  let m = matCache.get(k)
  if (!m) {
    const metal = (p.bias ?? 0) > 0
    const mt = new MToonMaterial({
      color: new THREE.Color(p.base),
      shadeColorFactor: new THREE.Color(p.shade),
      shadingToonyFactor: 0.92,
      shadingShiftFactor: -0.1 - (p.bias ?? 0) * 0.6,
      parametricRimColorFactor: new THREE.Color(metal ? '#fff6dc' : '#fff2e6'),
      parametricRimFresnelPowerFactor: metal ? 3 : 5,
      parametricRimLiftFactor: 0,
      rimLightingMixFactor: 1,
      matcapFactor: metal ? new THREE.Color(0.6, 0.56, 0.48) : new THREE.Color(0, 0, 0),
      matcapTexture: metal ? metalCap() : undefined,
      map,
    })
    if (metal) mt.parametricRimColorFactor.multiplyScalar(0.5)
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
function part(geo: THREE.BufferGeometry, paint: Paint, px = 1.6, map?: THREE.Texture): THREE.Group {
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

/** 把开口的薄面（环带、盾面、帽檐）加上厚度：外层 + 沿法线往里缩的反向内层，描边壳才不会糊成黑块 */
function shell(geo: THREE.BufferGeometry, t = 0.006): THREE.BufferGeometry {
  // 先在共享顶点上算平滑法线，再拆成独立三角形（否则是一块块的平面）
  if (geo.index) geo.computeVertexNormals()
  const a = geo.index ? geo.toNonIndexed() : geo.clone()
  if (!geo.index) a.computeVertexNormals()
  const b = a.clone()
  const pos = b.getAttribute('position')
  const nor = b.getAttribute('normal')
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(
      i,
      pos.getX(i) - nor.getX(i) * t,
      pos.getY(i) - nor.getY(i) * t,
      pos.getZ(i) - nor.getZ(i) * t,
    )
  }
  // 反转三角形绕序 + 法线
  for (let i = 0; i < pos.count; i += 3) {
    for (const at of [pos, nor]) {
      const x = at.getX(i + 1),
        y = at.getY(i + 1),
        z = at.getZ(i + 1)
      at.setXYZ(i + 1, at.getX(i + 2), at.getY(i + 2), at.getZ(i + 2))
      at.setXYZ(i + 2, x, y, z)
    }
  }
  for (let i = 0; i < nor.count; i++) nor.setXYZ(i, -nor.getX(i), -nor.getY(i), -nor.getZ(i))
  return mergeGeometries([a, b])!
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
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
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

export function buildMurmilloKit(vrm: VRM, team: string, pose: VrmPose) {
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

  // ── 胸：亚麻裹胸，贴着胸形走；斜挎皮带 ──
  {
    const a = UP(chest, -0.12)
    const g = loft(pts, a, UP(chest, 0.04), { t0: 0, t1: 0.88, rings: 6, pad: 0.01, rMax: 0.17 })
    attach('upperChest', part(shell(g, 0.006), LINEN, 1.4), a)
    // 上下两道收边
    for (const t of [0.005, 0.135]) {
      const e = loft(pts, a, UP(chest, 0.04), {
        t0: t / 0.16 - 0.04,
        t1: t / 0.16 + 0.04,
        rings: 1,
        pad: 0.016,
        rMax: 0.17,
      })
      attach('upperChest', part(shell(e, 0.006), LEATHER, 1), a)
    }
  }

  // ── 腰：宽铜腰带（balteus）+ 亚麻缠腰布（subligaculum）+ 阵营色前片 ──
  {
    const a = UP(hips, -0.03)
    const belt = loft(pts, a, UP(hips, 0.09), { t0: 0, t1: 1, rings: 3, pad: 0.016, rMax: 0.22 })
    attach('hips', part(shell(belt, 0.008), BRONZE, 1.6), a)
    // 铆钉一排
    const e = measure(
      meshes,
      (p) => Math.abs(p.y - (hips.y + 0.03)) < 0.02 && Math.abs(p.x) < 0.2,
      S,
    )
    const rx = (e.maxX - e.minX) / 2 + 0.02
    const rz = (e.maxZ - e.minZ) / 2 + 0.022
    const cz = (e.maxZ + e.minZ) / 2
    for (const ang of [-0.9, -0.45, 0, 0.45, 0.9]) {
      const rv = part(new THREE.SphereGeometry(0.011, 8, 6), STEEL, 0)
      attach(
        'hips',
        rv,
        new THREE.Vector3(Math.sin(ang) * rx, hips.y + 0.03, cz + Math.cos(ang) * rz),
      )
    }
    // 缠腰布：从腰带下沿到大腿根，下摆外张
    const skirt = loft(pts, UP(hips, -0.02), UP(hips, -0.2), {
      t0: 0,
      t1: 1,
      rings: 4,
      pad: 0.012,
      rMax: 0.24,
      flare: 0.22,
    })
    attach('hips', part(shell(skirt, 0.006), LINEN, 1.4), UP(hips, -0.02))
    // 前片：从腰带垂到大腿中段，下端略收；阵营色
    const flap = new THREE.PlaneGeometry(0.15, 0.3, 1, 4)
    const fp = flap.getAttribute('position')
    for (let i = 0; i < fp.count; i++) {
      const y = fp.getY(i)
      fp.setX(i, fp.getX(i) * (0.8 + (y + 0.15) * 0.7))
      fp.setZ(i, -((y - 0.15) ** 2) * 0.2)
    }
    attach(
      'hips',
      part(shell(flap, 0.005), TEAM, 1.4),
      new THREE.Vector3(0, hips.y - 0.13, cz + rz + 0.01),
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
        pad: 0.012 + k * 0.001,
        rMax: 0.075,
        flare: 0.08,
        front: fwd,
      })
      attach(
        lower ? 'rightLowerArm' : 'rightUpperArm',
        part(shell(g, 0.005), i % 2 ? BRONZE : STEEL, 1.3),
        a,
      )
    }
    // 护肩：三片叠甲，盖住肩头
    for (let i = 0; i < 3; i++) {
      const sh = new THREE.SphereGeometry(0.08 - i * 0.008, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2.4)
      sh.scale(1.1, 0.55, 1.1)
      sh.rotateZ(0.35)
      attach(
        'rightUpperArm',
        part(shell(sh, 0.005), i % 2 ? STEEL : BRONZE, 1.4),
        new THREE.Vector3(rArm.x - 0.05 - i * 0.035, rArm.y + 0.025 - i * 0.012, rArm.z),
      )
    }
  }

  // ── 左腿：铜护胫（ocrea）前半圈贴着小腿 + 护膝；右腿：皮绑腿 ──
  {
    const g = loft(pts, lKnee, lFoot, {
      t0: 0.02,
      t1: 0.92,
      rings: 6,
      sectors: 14,
      pad: 0.012,
      rMax: 0.08,
      arc: Math.PI * 1.25,
    })
    attach('leftLowerLeg', part(shell(g, 0.007), BRONZE, 1.6), lKnee)
    const knee = new THREE.SphereGeometry(0.04, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)
    knee.rotateX(Math.PI / 2)
    knee.scale(1, 1.1, 0.6)
    const ke = measure(meshes, (p) => Math.abs(p.y - lKnee.y) < 0.02 && p.x > 0.02 && p.x < 0.16, S)
    attach(
      'leftLowerLeg',
      part(shell(knee, 0.006), BRONZE, 1.6),
      new THREE.Vector3(lKnee.x, lKnee.y + 0.01, ke.maxZ + 0.008),
    )
    const rKnee = at('rightLowerLeg')
    const rFoot = at('rightFoot')
    for (const t of [0.55, 0.7, 0.85]) {
      const w = loft(pts, rKnee, rFoot, {
        t0: t,
        t1: t + 0.09,
        rings: 1,
        sectors: 14,
        pad: 0.008,
        rMax: 0.08,
      })
      attach('rightLowerLeg', part(shell(w, 0.004), LEATHER, 1.1), rKnee)
    }
  }

  // ── 头盔：贴头的开面圆盔 + 前窄后宽的檐（后面下翻成护颈）+ 阵营色鱼鳍冠 ──
  {
    const top0 = measure(hair, () => true, S).maxY
    const baseY = head.y + (top0 - head.y) * 0.52 // 眉毛上沿
    const e = measure(hair, (p) => p.y > baseY, S)
    const cz = (e.maxZ + e.minZ) / 2
    const rx = (e.maxX - e.minX) / 2 + 0.006
    const rz = (e.maxZ - e.minZ) / 2 + 0.008
    const ry = top0 - baseY + 0.012
    const R = rx
    const dome = new THREE.SphereGeometry(1, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2)
    dome.scale(rx, ry, rz)
    const C = new THREE.Vector3(0, baseY, cz)
    attach('head', part(shell(dome, 0.006), BRONZE, 1.8), C)
    const cy = baseY
    const baseR = rx
    // 额箍：一道钢圈
    const band = new THREE.TorusGeometry(1, 0.006 / rx, 6, 48)
    band.rotateX(Math.PI / 2)
    band.scale(rx, rx, rz)
    attach('head', part(band, STEEL, 1.2), new THREE.Vector3(0, baseY + 0.004, cz))
    // 檐
    const brim = new THREE.RingGeometry(baseR * 0.98, baseR * 1.5, 48, 2)
    brim.rotateX(-Math.PI / 2)
    const bp = brim.getAttribute('position')
    for (let i = 0; i < bp.count; i++) {
      const x = bp.getX(i)
      const z = bp.getZ(i)
      const r = Math.hypot(x, z)
      const k = (r - baseR * 0.98) / (baseR * 0.52)
      const back = Math.max(0, -z / r)
      const front = Math.max(0, z / r)
      const w = 0.25 + back * 0.75 - front * 0.12
      const rr = baseR * 0.98 + (r - baseR * 0.98) * w
      bp.setXYZ(i, (x / r) * rr, -k * (0.006 + back * back * 0.05), (z / r) * rr * (rz / rx))
    }
    attach('head', part(shell(brim, 0.007), BRONZE, 1.6), new THREE.Vector3(0, baseY, cz))
    // 鳍冠（侧面轮廓）：额前陡起、顶点靠前、往后长长地扫下去，背上三道锯齿
    const fin = new THREE.Shape()
    fin.moveTo(R * 0.75, 0)
    fin.quadraticCurveTo(R * 0.85, R * 0.75, R * 0.35, R * 1.15)
    fin.lineTo(R * 0.05, R * 0.95)
    fin.lineTo(-R * 0.25, R * 1.02)
    fin.lineTo(-R * 0.5, R * 0.8)
    fin.lineTo(-R * 0.85, R * 0.86)
    fin.lineTo(-R * 1.05, R * 0.58)
    fin.lineTo(-R * 1.45, R * 0.52)
    fin.quadraticCurveTo(-R * 1.1, R * 0.15, -R * 0.75, 0)
    fin.lineTo(R * 0.75, 0)
    const fg = new THREE.ExtrudeGeometry(fin, {
      depth: 0.012,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 1,
      curveSegments: 8,
    })
    fg.translate(0, 0, -0.006)
    fg.rotateY(-Math.PI / 2) // 形状 x → 规范 +Z（前）
    attach('head', part(fg, TEAM, 1.6), new THREE.Vector3(0, cy + ry * 0.82, cz))
    // 冠座：一条铜脊沿着盔顶
    const ridge = new THREE.TorusGeometry(1, 0.01 / ry, 6, 24, Math.PI)
    ridge.rotateY(Math.PI / 2)
    ridge.scale(ry, ry * 1.02, rz * 1.02)
    attach('head', part(ridge, BRONZE, 1.2), C)
    // 两侧太阳穴的圆饰
    for (const sx of [-1, 1]) {
      const ros = new THREE.CylinderGeometry(0.022, 0.022, 0.01, 16)
      ros.rotateZ(Math.PI / 2)
      attach(
        'head',
        part(ros, STEEL, 1.2),
        new THREE.Vector3(sx * baseR * 0.98, baseY + 0.014, cz + rz * 0.2),
      )
    }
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
      const n = dirW(1, 0, 0.75)
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n)
      // 让盾的「高」（局部 Z）尽量朝上
      const up = new THREE.Vector3(0, 0, 1).applyQuaternion(q)
      const want = new THREE.Vector3(0, 1, 0).sub(n.clone().multiplyScalar(n.y)).normalize()
      const tw = new THREE.Quaternion().setFromUnitVectors(up, want)
      obj.quaternion.copy(tw.multiply(q))
      obj.position.copy(fist).add(n.multiplyScalar(0.07))
    } else {
      // 剑尖指向前上方，剑身平面朝镜头
      const d = dirW(0.12, 0.35, 1)
      obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)
      obj.position.copy(fist).add(d.multiplyScalar(0.06))
    }
    obj.updateMatrix()
    obj.matrixWorld.copy(obj.matrix)
    bone(hand).attach(obj)
  }
}
