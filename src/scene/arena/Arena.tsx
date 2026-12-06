// J1：竞技场场景。全部代码现做（几何 + canvas 纹理），不加载文件。
//
// 尺度：一个战斗格子 = 1 米。场地形状就是 domain/combat/shape.ts 的可站区域（超椭圆，
// 参数在 data/arena.ts），格子 (x, y) 的中心在世界 (x + 0.5 − W/2, 0, y + 0.5 − H/2)。
//
//   沙地      —— 超椭圆，颜色和风纹沿用工坊沙地；格子层默认藏着
//   围墙      —— 一圈弧形石墙（约 1.5 个人高），赛璐璐二分明暗 + 手挑阴影色 + 描边；墙头挂长旗，
//               蓝队占 −X 半边、红队占 +X 半边
//   出场门    —— 两端各一座深色拱门，门上挂阵营色帘子
//   看台      —— 墙后三层台阶往上退；观众是一张实例化的公告板小人（一次绘制），大块色块，
//               随情绪 mood（0..1）站起来挥手
//   遮阳布    —— 米白 + 阵营色条纹的 velarium，罩住看台，投下大块影子（真阴影）
//   远景      —— 神庙、拱廊的剪影，颜色往天空色靠
//
// 纯表现层：只读 data/ 的常数，不碰 store / services / domain 的逻辑。

import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { MToonMaterial } from '@pixiv/three-vrm'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

import { ARENA_SHAPE } from '../../data/arena'
import { GAME_CONSTANTS } from '../../data/constants'
import { outlineMat } from '../anime/head'
import { HORIZON_COLOR } from '../Sky'
import { sandTexture } from '../textures'
import { TEAM_BLUE, TEAM_RED } from './layout'

const INK = '#2E211C'

const [GW, GH] = GAME_CONSTANTS.GRID_SIZE_DEFAULT
/** 超椭圆半径（米） */
const RX = (GW / 2) * ARENA_SHAPE.radiusScale
const RZ = (GH / 2) * ARENA_SHAPE.radiusScale
const N_EXP = ARENA_SHAPE.exponent

/** 墙：内面离沙地边多远、多厚、多高（约 1.5 个人高） */
const WALL_IN = 0.5
const WALL_T = 0.6
const WALL_H = 2.6
/** 看台：每层多深、多高 */
const TIER_D = 2.0
const TIER_Y = [3.1, 4.3, 5.5]
const BACK_H = 7.2
/** 出场门所在的参数角（t = 0 → +X 红队，t = π → −X 蓝队） */
const GATES = [0, Math.PI]

const sgnPow = (v: number, p: number) => Math.sign(v) * Math.pow(Math.abs(v), p)

/** 超椭圆上参数 t 的点，两个半径各加 off（米） */
function ring(t: number, off: number): THREE.Vector2 {
  const c = Math.cos(t)
  const s = Math.sin(t)
  return new THREE.Vector2(sgnPow(c, 2 / N_EXP) * (RX + off), sgnPow(s, 2 / N_EXP) * (RZ + off))
}
/** 往外的法线（xz） */
function ringNormal(t: number, off: number): THREE.Vector2 {
  const a = ring(t - 1e-3, off)
  const b = ring(t + 1e-3, off)
  const d = b.sub(a)
  return new THREE.Vector2(d.y, -d.x).normalize()
}

const SEG = 240

// ── 纹理 ──────────────────────────────────────────────────────────────

function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!] as const
}
function tex(c: HTMLCanvasElement, wrap = true) {
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 4
  return t
}
function hash(i: number) {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

let STONE: THREE.Texture | null = null
/**
 * 石块：平涂的暖灰石色，错缝砌，墨色细缝；每块石头右下角手挑一块冷紫阴影（赛璐璐的二分明暗），
 * 左上一道亮边。一张贴图 = 横 2 米 × 高 1 米（4 块 × 2 层）。
 */
function stoneTex(): THREE.Texture {
  if (STONE) return STONE
  const [c, g] = canvas(512, 256)
  g.fillStyle = '#E2D2B4'
  g.fillRect(0, 0, 512, 256)
  const rows = 2
  const bh = 256 / rows
  for (let r = 0; r < rows; r++) {
    const bw = 128
    const off = r % 2 ? bw / 2 : 0
    for (let k = -1; k < 5; k++) {
      const x0 = k * bw + off
      const y0 = r * bh
      const i = r * 10 + k
      // 每块石头颜色略有不同（平涂）
      const tone = ['#E2D2B4', '#D9C7A6', '#E8DABF', '#D4C2A0'][Math.floor(hash(i) * 4)]
      g.fillStyle = tone
      g.fillRect(x0, y0, bw, bh)
      // 手挑阴影：右下一块折线形冷紫
      g.fillStyle = 'rgba(122,96,128,0.32)'
      g.beginPath()
      g.moveTo(x0 + bw, y0 + bh * 0.25)
      g.lineTo(x0 + bw, y0 + bh)
      g.lineTo(x0 + bw * 0.2, y0 + bh)
      g.lineTo(x0 + bw * (0.55 + hash(i + 3) * 0.2), y0 + bh * (0.62 + hash(i + 5) * 0.15))
      g.closePath()
      g.fill()
      // 左上亮边
      g.fillStyle = 'rgba(255,250,238,0.55)'
      g.fillRect(x0 + 4, y0 + 4, bw - 10, 5)
      g.fillRect(x0 + 4, y0 + 4, 5, bh - 12)
      // 墨色缝
      g.strokeStyle = '#5A4A44'
      g.lineWidth = 3
      g.strokeRect(x0, y0, bw, bh)
    }
  }
  STONE = tex(c)
  return STONE
}

let SEAT: THREE.Texture | null = null
/** 看台台阶面：浅石色 + 一道深色前沿（一级一级读得出来） */
function seatTex(): THREE.Texture {
  if (SEAT) return SEAT
  const [c, g] = canvas(256, 64)
  g.fillStyle = '#D8C6A6'
  g.fillRect(0, 0, 256, 64)
  for (let x = 0; x < 256; x += 64) {
    g.fillStyle = 'rgba(122,96,128,0.22)'
    g.fillRect(x + 40, 0, 24, 64)
    g.strokeStyle = '#6A5850'
    g.lineWidth = 2
    g.beginPath()
    g.moveTo(x, 0)
    g.lineTo(x, 64)
    g.stroke()
  }
  SEAT = tex(c)
  return SEAT
}

const BANNER = new Map<string, THREE.Texture>()
/** 长旗：阵营色底、金边、中间一个金色桂冠圈 + 竖条，下端燕尾（透明） */
function bannerTex(team: string): THREE.Texture {
  let t = BANNER.get(team)
  if (t) return t
  const [c, g] = canvas(128, 320)
  const W = 128
  const H = 320
  g.beginPath()
  g.moveTo(0, 0)
  g.lineTo(W, 0)
  g.lineTo(W, H)
  g.lineTo(W / 2, H - 46)
  g.lineTo(0, H)
  g.closePath()
  g.fillStyle = team
  g.fill()
  // 左边一条暗色（旗面卷过来的阴影，手挑的）
  g.save()
  g.clip()
  g.fillStyle = 'rgba(20,10,40,0.28)'
  g.fillRect(0, 0, 26, H)
  g.restore()
  g.lineWidth = 8
  g.strokeStyle = '#E8B84A'
  g.stroke()
  g.lineWidth = 3
  g.strokeStyle = INK
  g.stroke()
  // 桂冠圈
  g.strokeStyle = '#F2C95A'
  g.lineWidth = 7
  g.beginPath()
  g.arc(W / 2, 92, 30, Math.PI * 0.65, Math.PI * 2.35)
  g.stroke()
  g.fillStyle = '#F2C95A'
  g.fillRect(W / 2 - 5, 140, 10, 110)
  t = tex(c, false)
  BANNER.set(team, t)
  return t
}

const CURTAIN = new Map<string, THREE.Texture>()
/** 门帘：阵营色，竖向褶子（亮暗交替的硬边条），下沿波浪（透明） */
function curtainTex(team: string): THREE.Texture {
  let t = CURTAIN.get(team)
  if (t) return t
  const [c, g] = canvas(256, 160)
  g.beginPath()
  g.moveTo(0, 0)
  g.lineTo(256, 0)
  for (let x = 256; x >= 0; x -= 32) g.quadraticCurveTo(x - 16, 150, x - 32, 128)
  g.closePath()
  g.save()
  g.clip()
  g.fillStyle = team
  g.fillRect(0, 0, 256, 160)
  for (let x = 0; x < 256; x += 32) {
    g.fillStyle = 'rgba(15,8,30,0.32)'
    g.fillRect(x + 20, 0, 12, 160)
    g.fillStyle = 'rgba(255,255,255,0.18)'
    g.fillRect(x + 4, 0, 6, 160)
  }
  // 上沿一道金边
  g.fillStyle = '#E8B84A'
  g.fillRect(0, 0, 256, 14)
  g.restore()
  t = tex(c, false)
  CURTAIN.set(team, t)
  return t
}

// ── 材质 ──────────────────────────────────────────────────────────────

/** 赛璐璐二分明暗：亮面 base、暗面手挑的 shade，硬边 */
function toon(
  base: string,
  shade: string,
  map?: THREE.Texture,
  side: THREE.Side = THREE.FrontSide,
) {
  const m = new MToonMaterial({
    color: new THREE.Color(base),
    shadeColorFactor: new THREE.Color(shade),
    shadingToonyFactor: 0.95,
    shadingShiftFactor: -0.1,
    map,
    shadeMultiplyTexture: map,
    side,
  })
  return m
}

// ── 几何 ──────────────────────────────────────────────────────────────

/** 竖直面：沿超椭圆偏移 off，从 y0 到 y1；normalIn = 法线朝场内 */
function wallFace(off: number, y0: number, y1: number, normalIn: boolean, uScale = 3.2) {
  const pos: number[] = []
  const uv: number[] = []
  let arc = 0
  let prev = ring(0, off)
  for (let i = 0; i <= SEG; i++) {
    const t = (i / SEG) * Math.PI * 2
    const p = ring(t, off)
    arc += p.distanceTo(prev)
    prev = p
    pos.push(p.x, y0, p.y, p.x, y1, p.y)
    uv.push(arc / uScale, y0 / 1.4, arc / uScale, y1 / 1.4)
  }
  const idx: number[] = []
  for (let i = 0; i < SEG; i++) {
    const a = i * 2
    if (normalIn) idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
    else idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** 环形带：内圈 off0 高 y0 → 外圈 off1 高 y1（台阶面、墙顶、遮阳布）。法线朝上 */
function ringBand(off0: number, y0: number, off1: number, y1: number, uScale = 2, sag = 0) {
  const R = sag ? 4 : 1
  const pos: number[] = []
  const uv: number[] = []
  let arc = 0
  let prev = ring(0, off0)
  for (let i = 0; i <= SEG; i++) {
    const t = (i / SEG) * Math.PI * 2
    const p0 = ring(t, off0)
    arc += p0.distanceTo(prev)
    prev = p0
    for (let r = 0; r <= R; r++) {
      const k = r / R
      const p = ring(t, off0 + (off1 - off0) * k)
      const y = y0 + (y1 - y0) * k - Math.sin(k * Math.PI) * sag
      pos.push(p.x, y, p.y)
      uv.push(arc / uScale, k)
    }
  }
  const idx: number[] = []
  const C = R + 1
  for (let i = 0; i < SEG; i++)
    for (let r = 0; r < R; r++) {
      const a = i * C + r
      idx.push(a, a + C, a + 1, a + 1, a + C, a + C + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** 超椭圆平面（沙地）：UV 按世界坐标 / 5 米，和工坊沙地一样的纹理密度 */
function floorGeometry(off: number) {
  const shape = new THREE.Shape()
  for (let i = 0; i <= SEG; i++) {
    const p = ring((i / SEG) * Math.PI * 2, off)
    if (i === 0) shape.moveTo(p.x, -p.y)
    else shape.lineTo(p.x, -p.y)
  }
  const g = new THREE.ShapeGeometry(shape, 1)
  g.rotateX(-Math.PI / 2)
  const p = g.getAttribute('position')
  const uv: number[] = []
  for (let i = 0; i < p.count; i++) uv.push(p.getX(i) / 5, p.getZ(i) / 5)
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  return g
}

/** 格子层：可站区域里每个格子的四条边（去重） */
function gridGeometry(inside: (x: number, y: number) => boolean) {
  const seen = new Set<string>()
  const pos: number[] = []
  const edge = (x0: number, z0: number, x1: number, z1: number) => {
    const k = `${x0},${z0},${x1},${z1}`
    if (seen.has(k)) return
    seen.add(k)
    pos.push(x0 - GW / 2, 0, z0 - GH / 2, x1 - GW / 2, 0, z1 - GH / 2)
  }
  for (let y = 0; y < GH; y++)
    for (let x = 0; x < GW; x++) {
      if (!inside(x, y)) continue
      edge(x, y, x + 1, y)
      edge(x, y + 1, x + 1, y + 1)
      edge(x, y, x, y + 1)
      edge(x + 1, y, x + 1, y + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  return g
}

/** 拱形（矩形 + 半圆顶），底边中点在原点 */
function archShape(w: number, h: number) {
  const s = new THREE.Shape()
  const r = w / 2
  s.moveTo(-r, 0)
  s.lineTo(-r, h - r)
  s.absarc(0, h - r, r, Math.PI, 0, true)
  s.lineTo(r, 0)
  s.closePath()
  return s
}

// ── 观众：实例化公告板小人 ─────────────────────────────────────────────

let CROWD: THREE.Texture | null = null
/**
 * 观众图集：4 种体型 × 3 种状态（坐着 / 站着 / 站着举手）。衣服画成灰白（shader 里按实例染色），
 * 皮肤、头发直接画色，外圈墨色描边；右侧一道手挑阴影。
 */
function crowdTex(): THREE.Texture {
  if (CROWD) return CROWD
  const CW = 96
  const CH = 144
  const [c, g] = canvas(CW * 4, CH * 3)
  const hair = ['#3A2A22', '#6A4A2E', '#1E1A1C', '#8A6A3E']
  for (let v = 0; v < 4; v++)
    for (let st = 0; st < 3; st++) {
      g.save()
      g.translate(v * CW + CW / 2, st * CH)
      const sit = st === 0
      const up = st === 2
      const top = sit ? 44 : 14
      const wide = [30, 34, 27, 32][v]
      const body = () => {
        g.beginPath()
        g.moveTo(-wide * 0.55, top + 34)
        g.quadraticCurveTo(-wide, top + 40, -wide * 0.95, CH - 2)
        g.lineTo(wide * 0.95, CH - 2)
        g.quadraticCurveTo(wide, top + 40, wide * 0.55, top + 34)
        g.closePath()
      }
      const arms = (fill: string) => {
        g.fillStyle = fill
        for (const sx of [-1, 1]) {
          g.beginPath()
          if (up) {
            g.moveTo(sx * wide * 0.7, top + 44)
            g.lineTo(sx * (wide * 0.95 + 8), top - 10)
            g.lineTo(sx * (wide * 0.95 - 4), top - 14)
            g.lineTo(sx * wide * 0.35, top + 44)
          } else {
            g.moveTo(sx * wide * 0.75, top + 42)
            g.lineTo(sx * wide * 1.05, top + 86)
            g.lineTo(sx * wide * 0.85, top + 88)
            g.lineTo(sx * wide * 0.5, top + 46)
          }
          g.closePath()
          g.fill()
          g.lineWidth = 4
          g.strokeStyle = INK
          g.stroke()
        }
      }
      if (up) arms('#D9A57A')
      // 身体（衣服：灰白，染色在 shader 里）
      body()
      g.lineWidth = 7
      g.strokeStyle = INK
      g.stroke()
      g.fillStyle = '#FFFFFF'
      g.fill()
      g.save()
      body()
      g.clip()
      g.fillStyle = '#B8B8B8'
      g.fillRect(wide * 0.25, top, wide, CH)
      g.restore()
      if (!up) arms('#D9A57A')
      // 头
      g.beginPath()
      g.arc(0, top + 18, 17, 0, Math.PI * 2)
      g.lineWidth = 7
      g.strokeStyle = INK
      g.stroke()
      g.fillStyle = '#D9A57A'
      g.fill()
      g.fillStyle = '#B9805E'
      g.beginPath()
      g.arc(0, top + 18, 17, -Math.PI * 0.35, Math.PI * 0.45)
      g.lineTo(0, top + 18)
      g.fill()
      g.fillStyle = hair[v]
      g.beginPath()
      g.arc(0, top + 14, 17, Math.PI, Math.PI * 2)
      g.fill()
      g.restore()
    }
  CROWD = tex(c, false)
  CROWD.wrapS = CROWD.wrapT = THREE.ClampToEdgeWrapping
  return CROWD
}

const CROWD_VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
attribute vec3 iPos;
attribute vec3 iCol;
attribute vec2 iRnd;
uniform float uTime;
uniform float uMood;
varying vec2 vUv;
varying vec3 vCol;
void main() {
  // 情绪越高，站起来的人越多；站着的人举手 / 放下交替（每人相位不同）
  float stand = step(iRnd.x, uMood);
  float wave = stand * step(0.5, fract(uTime * 1.7 + iRnd.y * 7.0));
  float row = stand > 0.5 ? (wave > 0.5 ? 2.0 : 1.0) : 0.0;
  float variant = floor(iRnd.y * 4.0);
  vUv = vec2((variant + uv.x) / 4.0, 1.0 - (row + 1.0 - uv.y) / 3.0);
  vCol = iCol;
  // 圆柱公告板：只绕竖轴转向镜头
  vec3 right = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]));
  float hop = stand * max(0.0, sin(uTime * 9.0 + iRnd.y * 40.0)) * 0.06;
  vec3 wp = iPos + right * position.x * 0.62 + vec3(0.0, position.y * 0.93 + hop, 0.0);
  vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`
const CROWD_FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform sampler2D uMap;
uniform float uShade;
varying vec2 vUv;
varying vec3 vCol;
void main() {
  vec4 t = texture2D(uMap, vUv);
  if (t.a < 0.5) discard;
  vec3 c = t.rgb;
  // 灰白的地方是衣服：按实例染色（保留明暗）
  float sat = max(max(c.r, c.g), c.b) - min(min(c.r, c.g), c.b);
  float lum = dot(c, vec3(0.333));
  if (sat < 0.04 && lum > 0.4) c = vCol * lum;
  gl_FragColor = vec4(c * uShade, 1.0);
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`

/** 大块色块：每一片（约 5 米）一种主色，片内小抖动；靠近两端出场门的片偏阵营色（各自的拥趸） */
const CROWD_COLORS = ['#EFE4CC', '#C9573E', '#D9A441', '#7A5A8E', '#6E9A5E', '#E8DCC4', '#B0623E']

function crowdGeometry() {
  const plane = new THREE.PlaneGeometry(1, 1)
  plane.translate(0, 0.5, 0)
  const g = new THREE.InstancedBufferGeometry()
  g.index = plane.index
  g.setAttribute('position', plane.getAttribute('position'))
  g.setAttribute('uv', plane.getAttribute('uv'))
  const pos: number[] = []
  const col: number[] = []
  const rnd: number[] = []
  const blue = new THREE.Color(TEAM_BLUE)
  const red = new THREE.Color(TEAM_RED)
  const c = new THREE.Color()
  let n = 0
  TIER_Y.forEach((y, k) => {
    for (const rowOff of [0.55, 1.4]) {
      const off = WALL_IN + WALL_T + k * TIER_D + rowOff
      let arc = 0
      let prev = ring(0, off)
      let next = 0
      for (let i = 0; i <= 2000; i++) {
        const t = (i / 2000) * Math.PI * 2
        const p = ring(t, off)
        arc += p.distanceTo(prev)
        prev = p
        if (arc < next) continue
        next = arc + 0.5 + hash(n) * 0.12
        // 出场门正上方那一段空着（门楼）
        if (
          k === 0 &&
          GATES.some((g) => Math.abs(Math.atan2(Math.sin(t - g), Math.cos(t - g))) < 0.07)
        )
          continue
        const sector = Math.floor(arc / 5) + k * 31 + (rowOff > 1 ? 7 : 0)
        c.set(CROWD_COLORS[Math.floor(hash(sector * 3.1) * CROWD_COLORS.length)])
        // 两端的拥趸：x 越靠端头越偏阵营色
        const side = p.x / (RX + off)
        if (Math.abs(side) > 0.55 && hash(sector * 5.7) < 0.75)
          c.copy(side < 0 ? blue : red).offsetHSL(0, -0.05, hash(n) * 0.1)
        c.offsetHSL(0, 0, (hash(n * 1.3) - 0.5) * 0.12)
        pos.push(p.x, y, p.y)
        col.push(c.r, c.g, c.b)
        rnd.push(hash(n * 2.7), hash(n * 4.1))
        n++
      }
    }
  })
  g.setAttribute('iPos', new THREE.InstancedBufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('iCol', new THREE.InstancedBufferAttribute(new Float32Array(col), 3))
  g.setAttribute('iRnd', new THREE.InstancedBufferAttribute(new Float32Array(rnd), 2))
  g.instanceCount = n
  return g
}

/** 写 uniform（模块函数：React 的 lint 不让在组件里直接改 memo 出来的对象） */
function setUniform(m: THREE.ShaderMaterial, k: string, v: unknown) {
  m.uniforms[k].value = v
}

function Crowd({ mood, time }: { mood: number; time?: () => number }) {
  const geo = useMemo(() => crowdGeometry(), [])
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CROWD_VERT,
        fragmentShader: CROWD_FRAG,
        fog: true,
        uniforms: THREE.UniformsUtils.merge([
          THREE.UniformsLib.fog,
          {
            uMap: { value: null },
            uTime: { value: 0 },
            uMood: { value: 0.3 },
            // 看台在遮阳布底下：整体压暗一点
            uShade: { value: 0.82 },
          },
        ]),
      }),
    [],
  )
  useEffect(() => {
    setUniform(mat, 'uMap', crowdTex())
    return () => {
      mat.dispose()
      geo.dispose()
    }
  }, [mat, geo])
  useFrame(({ clock }) => {
    setUniform(mat, 'uTime', time ? time() : clock.elapsedTime)
    setUniform(mat, 'uMood', mood)
  })
  return <mesh geometry={geo} material={mat} frustumCulled={false} />
}

// ── 远景：神庙、拱廊的剪影 ─────────────────────────────────────────────

function templeShape(w: number, h: number) {
  const s = new THREE.Shape()
  const base = h * 0.12
  const col = h * 0.55
  s.moveTo(-w / 2, 0)
  s.lineTo(w / 2, 0)
  s.lineTo(w / 2, base)
  s.lineTo(w / 2 - w * 0.04, base)
  s.lineTo(w / 2 - w * 0.04, base + col)
  s.lineTo(w / 2 + w * 0.02, base + col)
  s.lineTo(0, h)
  s.lineTo(-w / 2 - w * 0.02, base + col)
  s.lineTo(-w / 2 + w * 0.04, base + col)
  s.lineTo(-w / 2 + w * 0.04, base)
  s.lineTo(-w / 2, base)
  s.closePath()
  // 柱间空隙
  const n = 6
  const span = w * 0.92
  for (let i = 0; i < n - 1; i++) {
    const x = -span / 2 + (span / (n - 1)) * (i + 0.5)
    const hole = new THREE.Path()
    const hw = (span / (n - 1)) * 0.28
    hole.moveTo(x - hw, base + h * 0.02)
    hole.lineTo(x + hw, base + h * 0.02)
    hole.lineTo(x + hw, base + col - h * 0.04)
    hole.lineTo(x - hw, base + col - h * 0.04)
    hole.closePath()
    s.holes.push(hole)
  }
  return s
}
function arcadeShape(w: number, h: number) {
  const s = new THREE.Shape()
  s.moveTo(-w / 2, 0)
  s.lineTo(w / 2, 0)
  s.lineTo(w / 2, h)
  s.lineTo(-w / 2, h)
  s.closePath()
  const n = 7
  const bw = w / n
  for (let row = 0; row < 2; row++)
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + bw * (i + 0.5)
      const y0 = row * h * 0.48 + h * 0.06
      const ah = h * 0.34
      const r = bw * 0.3
      const hole = new THREE.Path()
      hole.moveTo(x - r, y0)
      hole.lineTo(x - r, y0 + ah - r)
      hole.absarc(x, y0 + ah - r, r, Math.PI, 0, true)
      hole.lineTo(x + r, y0)
      hole.closePath()
      s.holes.push(hole)
    }
  return s
}

function Skyline() {
  const parts = useMemo(() => {
    const far = new THREE.Color('#7E8FB4').lerp(new THREE.Color(HORIZON_COLOR), 0.45)
    const farther = new THREE.Color('#8C9CC0').lerp(new THREE.Color(HORIZON_COLOR), 0.62)
    const list: {
      geo: THREE.ShapeGeometry
      pos: [number, number, number]
      rot: number
      col: THREE.Color
    }[] = []
    const add = (s: THREE.Shape, az: number, dist: number, col: THREE.Color, y = 0) => {
      list.push({
        geo: new THREE.ShapeGeometry(s, 6),
        pos: [Math.sin(az) * dist, y, Math.cos(az) * dist],
        rot: az + Math.PI,
        col,
      })
    }
    add(templeShape(46, 34), -2.5, 120, far, 6)
    add(arcadeShape(70, 30), 2.3, 135, farther, 4)
    add(templeShape(30, 24), 0.9, 140, farther, 8)
    add(arcadeShape(50, 22), -0.6, 150, farther, 4)
    return list
  }, [])
  return (
    <group>
      {parts.map((p, i) => (
        <mesh key={i} geometry={p.geo} position={p.pos} rotation-y={p.rot}>
          <meshBasicMaterial color={p.col} fog={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  )
}

// ── 整个竞技场 ─────────────────────────────────────────────────────────

export interface ArenaProps {
  /** 显示格子层（选中 / 移动时） */
  grid?: boolean
  /** 看台情绪 0..1：越高站起来挥手的人越多 */
  mood?: number
  /** 观众动画的时钟（工坊逐帧截图时钉住） */
  time?: () => number
  /** 格子在不在可站区域（domain/combat/shape.ts 的 insideArena，从上层传进来） */
  inside: (x: number, y: number) => boolean
}

export function Arena({ grid = false, mood = 0.3, time, inside }: ArenaProps) {
  const built = useMemo(() => {
    const stone = stoneTex()
    const ink = outlineMat(INK, 1.4)
    const wallMat = toon('#FFFFFF', '#B7A2B8', stone)
    const copingMat = toon('#C9B48E', '#8E7690')
    const seatMat = toon('#FFFFFF', '#A890A8', seatTex())
    const riserMat = toon('#FFFFFF', '#9C849E', stone)
    const off0 = WALL_IN
    const off1 = WALL_IN + WALL_T
    const meshes: { geo: THREE.BufferGeometry; mat: THREE.Material; outline?: boolean }[] = []
    // 围墙：内面、外面、墙顶压顶（略宽、深一点的石色）
    meshes.push({ geo: wallFace(off0, 0, WALL_H, true), mat: wallMat, outline: true })
    meshes.push({ geo: wallFace(off1, 0, TIER_Y[0], false), mat: wallMat })
    meshes.push({
      geo: ringBand(off0 - 0.12, WALL_H + 0.22, off1, WALL_H + 0.22),
      mat: copingMat,
      outline: true,
    })
    meshes.push({
      geo: wallFace(off0 - 0.12, WALL_H, WALL_H + 0.22, true),
      mat: copingMat,
      outline: true,
    })
    // 墙顶到第一层看台之间的护栏面
    meshes.push({ geo: ringBand(off0, WALL_H, off1, TIER_Y[0]), mat: seatMat })
    // 三层看台：每层一个台阶面 + 后面一道立面
    TIER_Y.forEach((y, k) => {
      const a = off1 + k * TIER_D
      meshes.push({ geo: ringBand(a, y, a + TIER_D, y), mat: seatMat, outline: true })
      const yNext = TIER_Y[k + 1] ?? BACK_H
      meshes.push({ geo: wallFace(a + TIER_D, y, yNext, true), mat: riserMat, outline: true })
    })
    // 最外圈的后墙顶
    const outer = off1 + TIER_Y.length * TIER_D
    meshes.push({
      geo: ringBand(outer, BACK_H, outer + 0.6, BACK_H),
      mat: copingMat,
      outline: true,
    })
    meshes.push({ geo: wallFace(outer + 0.6, 0, BACK_H, false), mat: riserMat })
    return { meshes, ink, outer }
  }, [])

  // 遮阳布：从后墙上方斜着罩到第一层看台前沿上空，中间微微下垂；米白和阵营色条纹交替
  const velarium = useMemo(() => {
    const { outer } = built
    const inner = WALL_IN + 0.4
    const yIn = BACK_H + 1.4
    const yOut = BACK_H + 2.6
    const N = 72
    const groups: Record<'cream' | 'blue' | 'red', number[]> = { cream: [], blue: [], red: [] }
    const R = 4
    for (let i = 0; i < N; i++) {
      const t0 = (i / N) * Math.PI * 2
      const t1 = ((i + 1) / N) * Math.PI * 2
      const mid = ring((t0 + t1) / 2, 0)
      const key = i % 2 ? 'cream' : mid.x < 0 ? 'blue' : 'red'
      for (let r = 0; r < R; r++) {
        const k0 = r / R
        const k1 = (r + 1) / R
        const P = (t: number, k: number) => {
          const p = ring(t, inner + (outer - inner) * k)
          const y = yIn + (yOut - yIn) * k - Math.sin(k * Math.PI) * 0.55
          return [p.x, y, p.y]
        }
        const a = P(t0, k0)
        const b = P(t1, k0)
        const c = P(t0, k1)
        const d = P(t1, k1)
        groups[key].push(...a, ...c, ...b, ...b, ...c, ...d)
      }
    }
    const geo = (arr: number[]) => {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3))
      g.computeVertexNormals()
      return g
    }
    // 桅杆：后墙上一圈木杆，撑着布的外沿
    const mastParts: THREE.BufferGeometry[] = []
    for (let i = 0; i < 36; i++) {
      const p = ring((i / 36) * Math.PI * 2, outer + 0.3)
      mastParts.push(new THREE.CylinderGeometry(0.09, 0.11, 3, 6).translate(p.x, BACK_H + 1.5, p.y))
    }
    // 36 根杆合成一个网格：手机上少 36 次绘制（阴影图再少 36 次）
    const masts = mergeGeometries(mastParts)!
    return {
      cream: geo(groups.cream),
      blue: geo(groups.blue),
      red: geo(groups.red),
      masts,
      creamMat: toon('#F4EBDA', '#C9B5B8', undefined, THREE.DoubleSide),
      blueMat: toon(TEAM_BLUE, '#1E3C8C', undefined, THREE.DoubleSide),
      redMat: toon(TEAM_RED, '#8A1E3A', undefined, THREE.DoubleSide),
      mastMat: toon('#8A6440', '#5A3E30'),
    }
  }, [built])

  // 出场门 + 门帘 + 墙头长旗
  const deco = useMemo(() => {
    const gates = GATES.map((t) => {
      const p = ring(t, WALL_IN - 0.01)
      const n = ringNormal(t, WALL_IN)
      const team = Math.cos(t) < 0 ? TEAM_BLUE : TEAM_RED
      return { pos: [p.x, 0, p.y] as [number, number, number], rot: Math.atan2(-n.x, -n.y), team }
    })
    const banners: { pos: [number, number, number]; rot: number; team: string }[] = []
    let arc = 0
    let prev = ring(0, WALL_IN)
    let next = 1.6
    for (let i = 0; i <= 1000; i++) {
      const t = (i / 1000) * Math.PI * 2
      const p = ring(t, WALL_IN - 0.04)
      arc += p.distanceTo(prev)
      prev = p
      if (arc < next) continue
      next = arc + 3.2
      if (GATES.some((g) => Math.abs(Math.atan2(Math.sin(t - g), Math.cos(t - g))) < 0.32)) continue
      const n = ringNormal(t, WALL_IN)
      banners.push({
        pos: [p.x, WALL_H + 0.1, p.y],
        rot: Math.atan2(-n.x, -n.y),
        team: p.x < 0 ? TEAM_BLUE : TEAM_RED,
      })
    }
    const arch = new THREE.ShapeGeometry(archShape(2.2, 2.3), 12)
    const frameShape = archShape(3.0, 2.75)
    frameShape.holes.push(archShape(2.2, 2.3) as unknown as THREE.Path)
    const frame = new THREE.ExtrudeGeometry(frameShape, {
      depth: 0.16,
      bevelEnabled: false,
      curveSegments: 12,
    })
    // 门帘：中间微微鼓出来的一片
    const curtain = new THREE.PlaneGeometry(2.2, 1.35, 8, 1)
    const cp = curtain.getAttribute('position')
    for (let i = 0; i < cp.count; i++)
      cp.setZ(i, Math.sin(((cp.getX(i) + 1.1) / 2.2) * Math.PI * 4) * 0.03)
    curtain.computeVertexNormals()
    const flag = new THREE.PlaneGeometry(0.72, 1.8, 1, 6)
    const fp = flag.getAttribute('position')
    // 旗面往前鼓一点（风）
    for (let i = 0; i < fp.count; i++) fp.setZ(i, 0.04 + ((0.9 - fp.getY(i)) / 1.8) * 0.08)
    flag.translate(0, -0.9, 0)
    flag.computeVertexNormals()
    // 同一阵营的旗合成一个网格（共用一张贴图），十几面旗只要两次绘制
    const flags = [TEAM_BLUE, TEAM_RED].map((team) => {
      const list = banners
        .filter((b) => b.team === team)
        .map((b) =>
          flag
            .clone()
            .rotateY(b.rot)
            .translate(...b.pos),
        )
      return { team, geo: mergeGeometries(list)! }
    })
    return { gates, flags, arch, frame, curtain }
  }, [])

  const floor = useMemo(() => {
    const t = sandTexture().clone()
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.needsUpdate = true
    return { geo: floorGeometry(WALL_IN + 0.02), tex: t }
  }, [])
  const gridGeo = useMemo(() => gridGeometry(inside), [inside])
  const stoneFrame = useMemo(() => toon('#FFFFFF', '#B7A2B8', stoneTex()), [])
  const darkArch = useMemo(() => new THREE.MeshBasicMaterial({ color: '#241C2A' }), [])

  return (
    <group>
      {/* 沙地：不吃光照（颜色直出），影子是叠在上面的一层冷紫 */}
      <mesh geometry={floor.geo}>
        <meshBasicMaterial map={floor.tex} />
      </mesh>
      <mesh geometry={floor.geo} position-y={0.003} receiveShadow>
        <shadowMaterial color="#5A3E6A" opacity={0.42} />
      </mesh>
      {grid && (
        <lineSegments geometry={gridGeo} position-y={0.012}>
          <lineBasicMaterial color={INK} transparent opacity={0.22} />
        </lineSegments>
      )}
      {built.meshes.map((m, i) => (
        <group key={i}>
          <mesh geometry={m.geo} material={m.mat} castShadow receiveShadow />
          {m.outline && <mesh geometry={m.geo} material={built.ink} />}
        </group>
      ))}
      {/* 遮阳布 + 桅杆 */}
      <mesh geometry={velarium.cream} material={velarium.creamMat} castShadow receiveShadow />
      <mesh geometry={velarium.blue} material={velarium.blueMat} castShadow receiveShadow />
      <mesh geometry={velarium.red} material={velarium.redMat} castShadow receiveShadow />
      <mesh geometry={velarium.masts} material={velarium.mastMat} castShadow />
      {/* 出场门 */}
      {deco.gates.map((g, i) => (
        <group key={i} position={g.pos} rotation-y={g.rot}>
          <mesh geometry={deco.arch} material={darkArch} position-z={0.02} />
          <mesh geometry={deco.frame} material={stoneFrame} position-z={0.0} castShadow />
          <mesh geometry={deco.frame} material={built.ink} position-z={0.0} />
          <mesh geometry={deco.curtain} position={[0, 2.3 - 0.67, 0.08]}>
            <meshBasicMaterial
              map={curtainTex(g.team)}
              transparent
              alphaTest={0.5}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      ))}
      {/* 墙头长旗 */}
      {deco.flags.map((f) => (
        <mesh key={f.team} geometry={f.geo} castShadow>
          <meshBasicMaterial
            map={bannerTex(f.team)}
            transparent
            alphaTest={0.5}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
      <Crowd mood={mood} time={time} />
      <Skyline />
    </group>
  )
}
