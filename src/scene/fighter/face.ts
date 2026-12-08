// 漫画脸：五官用 Canvas2D 现画成一张贴图，贴在头的正面（rig.ts 的脸部贴花网格）。
//
// 风格：硬派热血漫画 —— 粗墨、大墨块：眉骨下一整块墨影盖住上眼皮，上眼线粗、外眼角拖长，
// 粗眉带尖眉峰，鼻侧和下唇下是实墨块，排线只在墨块边缘过渡。所有墨都是 FACE_INK。
// 另有一层「远侧」贴图（颧骨下、下颌、太阳穴的硬阴影），着色器只让背对镜头的那一侧露出来：
// 3/4 侧看时脸不再是一块平板。
// 不同文化在眼型、鼻型、眉骨上有差别。不复刻任何作品的角色，只用这一类画法的通用手法。
//
// 贴图坐标（和 rig.ts 里脸部网格的 UV 一一对应）：
//   横向 = 绕头竖轴的角度 a（弧度，0 = 正前方，+ = 斗士的左边 = 正对镜头时画面右边）
//   纵向 = 头骨坐标里的高度 y
// 太阳从画面右边来，所以鼻侧、颧骨下的排线画在 a < 0 那一侧更重。

import * as THREE from 'three'

/** 贴图覆盖的角度范围（±FACE_ANG/2）和高度范围 —— rig.ts 用同样的常数算 UV */
export const FACE_ANG = 2.6
export const FACE_Y0 = -0.06
export const FACE_YS = 0.32

const S = 1024

export type EyeShape = 'sharp' | 'narrow' | 'heavy' | 'deep' | 'winged'
export type NoseShape = 'straight' | 'hooked' | 'broad' | 'small'

export interface FaceParams {
  female: boolean
  eye: EyeShape
  nose: NoseShape
  /** 眉骨高低：+ 眉压得更低（眼窝更深） */
  browLow: number
  /** 眉毛颜色 */
  brow: string
  /** 墨线颜色（按肤色挑：深肤色用更深的墨） */
  ink: string
  /** 女性唇色 */
  lip: string
  stubble: boolean
  scar: boolean
  brokenNose: boolean
  /** 战纹颜色；空 = 没有 */
  warpaint?: string
  /** 瞳孔颜色 */
  iris: string
}

/** 文化 → 骨相：眼型、鼻型、眉骨。没列到的按罗马处理 */
const CULTURE_FACE: Record<string, { eye: EyeShape; nose: NoseShape; browLow: number }> = {
  罗马: { eye: 'sharp', nose: 'hooked', browLow: 0.3 },
  希腊: { eye: 'sharp', nose: 'straight', browLow: 0.2 },
  高卢: { eye: 'deep', nose: 'straight', browLow: 0.7 },
  不列颠: { eye: 'deep', nose: 'straight', browLow: 0.5 },
  蛮族: { eye: 'deep', nose: 'broad', browLow: 1 },
  耶阿特: { eye: 'deep', nose: 'straight', browLow: 0.8 },
  斯拉夫: { eye: 'deep', nose: 'broad', browLow: 0.7 },
  哥特: { eye: 'deep', nose: 'hooked', browLow: 0.8 },
  东方: { eye: 'narrow', nose: 'small', browLow: 0.1 },
  汉: { eye: 'narrow', nose: 'small', browLow: 0.15 },
  日本: { eye: 'narrow', nose: 'small', browLow: 0.1 },
  埃及: { eye: 'winged', nose: 'straight', browLow: 0.2 },
  北非: { eye: 'heavy', nose: 'broad', browLow: 0.4 },
  波斯: { eye: 'heavy', nose: 'hooked', browLow: 0.4 },
}

export function faceShapeOf(culture: string | undefined) {
  return CULTURE_FACE[culture ?? ''] ?? CULTURE_FACE['罗马']
}

/** 下颌宽窄（rig.ts 的头型用）：北方人宽、东方人窄 */
export function jawOf(culture: string | undefined): number {
  const c = culture ?? ''
  if (['蛮族', '斯拉夫', '耶阿特', '哥特'].includes(c)) return 1.08
  if (['东方', '汉', '日本', '埃及'].includes(c)) return 0.93
  return 1
}

// ── 画布坐标 ──
// 贴图 1024 见方；下面所有线宽都按 512 的画布写，乘 K
const K = S / 512
const X = (a: number) => (0.5 + a / FACE_ANG) * S
const Y = (y: number) => (1 - (y - FACE_Y0) / FACE_YS) * S
/** 一个单位高度（头骨坐标）= 多少像素 */
const U = S / FACE_YS

/** 所有墨线、排线、墨块的颜色 */
export const FACE_INK = '#1A1420'

/** 眼睛中线的高度：头顶到下巴的一半 */
const EYE_Y = 0.113

type Pt = [number, number]

/** Catmull-Rom 插值：控制点 → 画布像素的一串点（closed = 首尾相接） */
function smooth(pts: Pt[], n = 28, closed = false): Pt[] {
  const P: Pt[] = pts.map(([a, y]) => [X(a), Y(y)])
  if (P.length < 3) {
    const out: Pt[] = []
    for (let i = 0; i <= n; i++) {
      const t = i / n
      out.push([P[0][0] + (P[1][0] - P[0][0]) * t, P[0][1] + (P[1][1] - P[0][1]) * t])
    }
    return out
  }
  const m = P.length
  const at = (i: number) => (closed ? P[(i + m) % m] : P[Math.max(0, Math.min(m - 1, i))])
  const segs = closed ? m : m - 1
  const out: Pt[] = []
  for (let i = 0; i <= n; i++) {
    const f = (i / n) * segs
    const k = Math.min(segs - 1, Math.floor(f))
    const t = f - k
    const p0 = at(k - 1)
    const p1 = at(k)
    const p2 = at(k + 1)
    const p3 = at(k + 2)
    const c = (j: 0 | 1) =>
      0.5 *
      (2 * p1[j] +
        (-p0[j] + p2[j]) * t +
        (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t +
        (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t * t * t)
    out.push([c(0), c(1)])
  }
  return out
}

/** 按 0~1 在一组宽度里插值 */
function widthAt(ws: number[], t: number): number {
  if (ws.length === 1) return ws[0]
  const f = t * (ws.length - 1)
  const k = Math.min(ws.length - 2, Math.floor(f))
  return ws[k] + (ws[k + 1] - ws[k]) * (f - k)
}

/** 墨笔：沿一条光滑曲线走，宽度（512 画布的像素）沿线插值 —— 两头给 0 就是两头尖 */
function brush(g: CanvasRenderingContext2D, pts: Pt[], widths: number[], color = FACE_INK) {
  const c = smooth(pts)
  const n = c.length
  const left: Pt[] = []
  const right: Pt[] = []
  for (let i = 0; i < n; i++) {
    const a = c[Math.max(0, i - 1)]
    const b = c[Math.min(n - 1, i + 1)]
    let tx = b[0] - a[0]
    let ty = b[1] - a[1]
    const l = Math.hypot(tx, ty) || 1
    tx /= l
    ty /= l
    const w = (widthAt(widths, i / (n - 1)) * K) / 2
    left.push([c[i][0] - ty * w, c[i][1] + tx * w])
    right.push([c[i][0] + ty * w, c[i][1] - tx * w])
  }
  g.beginPath()
  g.moveTo(left[0][0], left[0][1])
  for (const p of left.slice(1)) g.lineTo(p[0], p[1])
  for (const p of right.reverse()) g.lineTo(p[0], p[1])
  g.closePath()
  g.fillStyle = color
  g.fill()
}

/** 实心墨块：控制点围成的光滑闭合形（sharp = 直线折角，不插值） */
function blob(g: CanvasRenderingContext2D, pts: Pt[], color = FACE_INK, sharp = false) {
  const c = sharp ? pts.map(([a, y]) => [X(a), Y(y)] as Pt) : smooth(pts, 48, true)
  g.beginPath()
  g.moveTo(c[0][0], c[0][1])
  for (const p of c.slice(1)) g.lineTo(p[0], p[1])
  g.closePath()
  g.fillStyle = color
  g.fill()
}

/**
 * 斜向排线：在一块多边形里画平行斜线。dir = 1 往右上斜，-1 往左上斜；gap 是线距（头骨坐标），
 * width 按 512 画布的像素。线是两头尖的笔触，不是等宽的细线。
 */
function hatch(
  g: CanvasRenderingContext2D,
  region: Pt[],
  { gap = 0.0075, width = 3, dir = 1, color = FACE_INK } = {},
) {
  g.save()
  g.beginPath()
  g.moveTo(X(region[0][0]), Y(region[0][1]))
  for (const p of region.slice(1)) g.lineTo(X(p[0]), Y(p[1]))
  g.closePath()
  g.clip()
  g.strokeStyle = color
  g.lineWidth = width * K
  g.lineCap = 'round'
  const xs = region.map((p) => X(p[0]))
  const ys = region.map((p) => Y(p[1]))
  const x0 = Math.min(...xs)
  const x1 = Math.max(...xs)
  const y0 = Math.min(...ys)
  const y1 = Math.max(...ys)
  const h = y1 - y0
  const step = gap * U
  for (let x = x0 - h; x < x1 + h; x += step) {
    g.beginPath()
    if (dir > 0) {
      g.moveTo(x, y1)
      g.lineTo(x + h, y0)
    } else {
      g.moveTo(x, y0)
      g.lineTo(x + h, y1)
    }
    g.stroke()
  }
  g.restore()
}

/** 一束短排线：从 from 出发、沿 dir 方向画 n 根平行的两头尖短线（眼下、嘴角的几笔） */
function strokes(
  g: CanvasRenderingContext2D,
  from: Pt,
  step: Pt,
  dir: Pt,
  n: number,
  w: number,
  color = FACE_INK,
) {
  for (let i = 0; i < n; i++) {
    const a: Pt = [from[0] + step[0] * i, from[1] + step[1] * i]
    const f = 1 - (i / n) * 0.35
    brush(g, [a, [a[0] + dir[0] * f, a[1] + dir[1] * f]], [w, w * 0.8, 0], color)
  }
}

function eyeShape(p: FaceParams) {
  const F = p.female
  const open =
    (p.eye === 'narrow' ? 0.012 : p.eye === 'heavy' ? 0.0135 : p.eye === 'deep' ? 0.0145 : 0.0155) *
    (F ? 1.3 : 1)
  const tilt = (p.eye === 'narrow' ? 0.016 : p.eye === 'winged' ? 0.014 : 0.011) + (F ? 0.002 : 0)
  // 眼宽 +25%、两眼间距 = 一只眼宽（投影到正面）
  const inA = 0.25
  const outA = 0.86
  return { open, tilt, inA, outA }
}

function paintEye(g: CanvasRenderingContext2D, s: -1 | 1, p: FaceParams) {
  const F = p.female
  const { open, tilt, inA, outA } = eyeShape(p)
  const cy = EYE_Y
  const inner: Pt = [inA * s, cy - 0.002]
  const outer: Pt = [outA * s, cy + tilt]
  const upPk: Pt = [0.5 * s, cy + open + tilt * 0.55]
  const upOut: Pt = [0.72 * s, cy + open * 0.75 + tilt * 0.95]
  const loMid: Pt = [0.55 * s, cy - open * 0.62]
  const loOut: Pt = [0.75 * s, cy - open * 0.2 + tilt * 0.6]
  const upper = [inner, upPk, upOut, outer]
  const lower = [outer, loOut, loMid, inner]

  // 眼窝的大墨块：贴着上眼皮的一道新月，靠鼻梁那头最厚，往外收；盖住整片上眼皮
  const low = p.browLow * 0.004
  const th = F ? 0.45 : 0.7
  blob(g, [
    [(inA - 0.15) * s, cy + 0.004],
    [(inA - 0.11) * s, cy + 0.024 * th + 0.006 - low],
    [0.42 * s, cy + open + 0.02 * th + tilt * 0.4 - low * 0.6],
    [0.7 * s, cy + open * 0.8 + 0.01 * th + tilt - low * 0.3],
    [(outA + 0.03) * s, cy + tilt + 0.004],
    [0.72 * s, cy + open * 0.7 + tilt * 0.95],
    [0.5 * s, cy + open * 0.9 + tilt * 0.55],
    [inA * s, cy],
    [(inA - 0.1) * s, cy - 0.006],
  ])
  // 墨块上沿往眉毛方向拉几根排线（靠鼻梁一侧），墨块和眉毛连成一体的硬派眼窝
  if (!F) {
    hatch(
      g,
      [
        [0.06 * s, cy + 0.02],
        [0.06 * s, cy + 0.04 - low],
        [0.45 * s, cy + 0.048 - low],
        [0.5 * s, cy + 0.03],
      ],
      { gap: 0.0068, width: 3.2, dir: s },
    )
  }

  // 眼白（偏暖灰）
  g.save()
  const eyePts = smooth([...upper, ...lower.slice(1, -1)], 40, true)
  g.beginPath()
  g.moveTo(eyePts[0][0], eyePts[0][1])
  for (const q of eyePts.slice(1)) g.lineTo(q[0], q[1])
  g.closePath()
  g.fillStyle = '#F2EADF'
  g.fill()
  g.clip()
  // 瞳孔：上半截被眼皮压住 —— 眼神凶
  const ia = 0.5 * s
  const iy = cy - open * 0.14 + tilt * 0.45
  const ir = open * (F ? 1.0 : 1.12)
  g.beginPath()
  g.ellipse(X(ia), Y(iy), ir * U * 1.05, ir * U * 1.12, 0, 0, Math.PI * 2)
  g.fillStyle = p.iris
  g.fill()
  g.beginPath()
  g.ellipse(X(ia), Y(iy), ir * U * 0.5, ir * U * 0.72, 0, 0, Math.PI * 2)
  g.fillStyle = FACE_INK
  g.fill()
  // 上眼皮投下的影：一道墨色的带
  blob(g, [
    [inA * s, cy + 0.004],
    [0.5 * s, cy + open + tilt * 0.55 + 0.004],
    [outA * s, cy + tilt + 0.004],
    [0.62 * s, cy + open * 0.35 + tilt * 0.7],
    [0.4 * s, cy + open * 0.3 + tilt * 0.3],
  ])
  g.restore()
  // 高光：一个锐利的小白点
  g.beginPath()
  g.arc(X(ia + 0.045 * s), Y(iy + ir * 0.15), ir * U * 0.3, 0, Math.PI * 2)
  g.fillStyle = '#FFFFFF'
  g.fill()

  // 上眼线：粗（旧版三倍），外眼角往外拖出一截
  const flick: Pt = [(outA + (p.eye === 'winged' ? 0.2 : 0.13)) * s, cy + tilt - 0.002]
  brush(g, [[(inA - 0.03) * s, cy - 0.002], upPk, upOut, outer, flick], [5, 12, 15, 12, 0])
  if (F) {
    // 上眼线外端拖成一撮尖睫毛：一根长的往外上挑，旁边两根短的
    brush(
      g,
      [
        [(outA - 0.04) * s, cy + tilt + 0.004],
        [(outA + 0.08) * s, cy + tilt + 0.016],
        [(outA + 0.2) * s, cy + tilt + 0.034],
      ],
      [9, 5, 0],
    )
    for (let k = 0; k < 2; k++) {
      const at = 0.62 + k * 0.11
      brush(
        g,
        [
          [at * s, cy + open * 0.9 + tilt * (0.5 + k * 0.3)],
          [(at + 0.06) * s, cy + open * 0.9 + tilt + 0.014 + k * 0.004],
        ],
        [5, 0],
      )
    }
  }
  // 下眼睑：外侧一笔短粗线 + 下面三根排线
  brush(g, [[0.5 * s, cy - open * 0.62], loOut, [(outA - 0.01) * s, cy + tilt - 0.002]], [0, 6, 4])
  if (!F) {
    strokes(g, [0.52 * s, cy - open - 0.005], [0.07 * s, 0.0015], [0.04 * s, -0.009], 3, 3.4)
  }
}

function paintBrow(g: CanvasRenderingContext2D, s: -1 | 1, p: FaceParams) {
  const low = p.browLow * 0.006
  const F = p.female
  const cy = EYE_Y
  const t = F ? 0.45 : 1
  // 眉头压低、靠向鼻梁；眉峰在外 2/3，是一个尖角；眉尾往下收成尖
  const headB: Pt = [0.08 * s, cy + 0.024 - low]
  const headT: Pt = [0.07 * s, cy + 0.024 + 0.016 * t - low]
  const peakT: Pt = [0.66 * s, cy + (F ? 0.058 : 0.054) - low * 0.5]
  const peakB: Pt = [0.68 * s, cy + (F ? 0.058 : 0.054) - 0.015 * t - low * 0.5]
  const tail: Pt = [0.98 * s, cy + 0.03 - low * 0.3]
  blob(g, [headB, headT, peakT, tail, peakB], p.brow, true)
  if (!F) {
    // 眉头的毛刺：几根往上翘的短笔
    for (let i = 0; i < 3; i++) {
      const a = (0.1 + i * 0.06) * s
      const y = cy + 0.036 - low + i * 0.004
      brush(
        g,
        [
          [a, y],
          [a + 0.035 * s, y + 0.012],
        ],
        [4, 0],
        p.brow,
      )
    }
  }
}

/** 一张脸的两层贴图：base 永远显示；far 只在脸转开、那一面背对镜头时显示（3/4 侧的远侧硬阴影） */
export interface FaceTextures {
  base: THREE.CanvasTexture
  far: THREE.CanvasTexture
  /** 鼻侧影：按 a < 0 画，镜头从另一边看时着色器镜像，影子永远在远侧 */
  side: THREE.CanvasTexture
}

/** 画一张脸。结果缓存：同样的参数只画一次 */
const cache = new Map<string, FaceTextures>()

function canvas(): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')
  // 没有 2D 画布（测试环境）：不画脸
  if (!g) return null
  return [c, g]
}

function toTexture(c: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.generateMipmaps = true
  return tex
}

/**
 * 远侧层：颧骨下一道斜切的硬阴影、下颌一条、太阳穴一块 —— 两边都画，
 * 着色器只让背对镜头的那一侧露出来，正面看两边都藏着，转到 3/4 远侧就压下一大片墨。
 */
const farCache = new Map<boolean, THREE.CanvasTexture>()
function farTexture(female: boolean): THREE.CanvasTexture | null {
  const hit = farCache.get(female)
  if (hit) return hit
  const cg = canvas()
  if (!cg) return null
  const [c, g] = cg
  for (const s of [-1, 1] as const) {
    // 远侧：顺着颧骨下缘的一道弯月 + 下颌角的一个三角；里面是粗排线，只在最深处留一小块实墨
    const crescent: Pt[] = [
      [0.24 * s, 0.066],
      [0.5 * s, 0.086],
      [0.85 * s, 0.098],
      [1.3 * s, 0.104],
      [1.3 * s, 0.07],
      [0.85 * s, 0.056],
      [0.5 * s, 0.052],
      [0.32 * s, 0.05],
    ]
    hatch(g, crescent, { gap: 0.0062, width: female ? 3 : 4, dir: -s })
    blob(
      g,
      [
        [0.75 * s, 0.09],
        [1.3 * s, 0.1],
        [1.3 * s, 0.076],
        [0.9 * s, 0.07],
      ],
      FACE_INK,
      true,
    )
    const tri: Pt[] = [
      [0.55 * s, -0.012],
      [1.3 * s, 0.03],
      [1.3 * s, -0.06],
      [0.7 * s, -0.06],
    ]
    hatch(g, tri, { gap: 0.0062, width: female ? 3 : 4, dir: s })
    blob(
      g,
      [
        [0.95 * s, -0.01],
        [1.3 * s, 0.01],
        [1.3 * s, -0.06],
        [1.0 * s, -0.06],
      ],
      FACE_INK,
      true,
    )
  }
  const tex = toTexture(c)
  farCache.set(female, tex)
  return tex
}

export function faceTexture(p: FaceParams): FaceTextures | null {
  const key = JSON.stringify(p)
  const hit = cache.get(key)
  if (hit) return hit
  const cg = canvas()
  const sg = canvas()
  const far = farTexture(p.female)
  if (!cg || !sg || !far) return null
  const [c, g] = cg
  const [sc, side] = sg
  const F = p.female
  const ink = FACE_INK
  const low = p.browLow * 0.006

  if (p.warpaint) {
    // 战纹：眼下一道横过鼻梁的颜料（不盖眼睛），两颊各拖出三道爪痕
    g.save()
    g.globalAlpha = 0.92
    blob(
      g,
      [
        [-0.95, EYE_Y - 0.018],
        [-0.3, EYE_Y - 0.022],
        [0, EYE_Y - 0.016],
        [0.3, EYE_Y - 0.022],
        [0.95, EYE_Y - 0.018],
        [0.9, EYE_Y - 0.036],
        [0.3, EYE_Y - 0.04],
        [0, EYE_Y - 0.034],
        [-0.3, EYE_Y - 0.04],
        [-0.9, EYE_Y - 0.036],
      ],
      p.warpaint,
      true,
    )
    for (const s of [-1, 1] as const) {
      for (let i = 0; i < 3; i++) {
        brush(
          g,
          [
            [s * (0.45 + i * 0.13), EYE_Y - 0.035],
            [s * (0.4 + i * 0.13), 0.035 - i * 0.004],
          ],
          [9, 7, 0],
          p.warpaint,
        )
      }
    }
    g.restore()
  }

  // ── 阴影（先画，五官压在上面）──
  // 鼻侧：远侧（a < 0，镜头换边时镜像）一整块实墨，从眼窝内角落到鼻翼
  blob(side, [
    [-0.035, EYE_Y - 0.01],
    [-0.08, EYE_Y - 0.016],
    [-0.12, 0.068],
    [-0.1, 0.058],
    [-0.06, 0.064],
    [-0.042, 0.082],
  ])
  // 鼻底：一小块实墨
  blob(g, [
    [-0.09, 0.056],
    [0.0, 0.052],
    [0.07, 0.054],
    [0.02, 0.046],
    [-0.06, 0.047],
  ])
  // 下唇下面：一道实墨的新月
  brush(
    g,
    [
      [-0.09, 0.004],
      [0, 0.001],
      [0.09, 0.004],
    ],
    F ? [0, 3, 0] : [0, 6, 0],
  )
  // 下巴底下（仰拍看得到）：实墨，上沿是一排排线
  blob(
    g,
    [
      [-1.35, -0.06],
      [-1.35, 0.0],
      [-0.75, -0.024],
      [-0.4, -0.036],
      [0, -0.041],
      [0.4, -0.036],
      [0.75, -0.024],
      [1.35, 0.0],
      [1.35, -0.06],
    ],
    ink,
    true,
  )
  hatch(
    g,
    [
      [-0.75, -0.016],
      [-0.35, -0.03],
      [0.35, -0.03],
      [0.75, -0.016],
      [0.75, -0.03],
      [-0.75, -0.03],
    ],
    { gap: 0.007, width: 3, dir: 1 },
  )

  // ── 五官 ──
  paintBrow(g, -1, p)
  paintBrow(g, 1, p)
  if (!F) {
    // 眉心两道竖纹：皱眉
    for (const s of [-1, 1]) {
      brush(
        g,
        [
          [0.03 * s, EYE_Y + 0.012 - low],
          [0.04 * s, EYE_Y + 0.042 - low],
        ],
        [5, 2],
      )
    }
  }
  paintEye(g, -1, p)
  paintEye(g, 1, p)

  // 鼻梁：背光一侧一道侧影线
  const nl = p.nose
  const bridge: Pt[] =
    nl === 'hooked'
      ? [
          [-0.045, EYE_Y],
          [-0.06, 0.092],
          [-0.05, 0.08],
          [-0.065, 0.066],
        ]
      : nl === 'small'
        ? [
            [-0.05, 0.09],
            [-0.06, 0.07],
          ]
        : [
            [-0.045, EYE_Y],
            [-0.055, 0.09],
            [-0.065, 0.068],
          ]
  brush(side, bridge, F ? [2, 4, 2] : [3, 6, 3])
  // 鼻翼：两边各一笔，背光那边重
  const wing = nl === 'broad' ? 0.14 : nl === 'small' ? 0.09 : 0.11
  brush(
    g,
    [
      [-wing, 0.072],
      [-wing - 0.025, 0.06],
      [-wing * 0.5, 0.054],
    ],
    F ? [2, 4, 1] : [3, 7, 2],
  )
  brush(
    g,
    [
      [wing, 0.07],
      [wing + 0.02, 0.06],
      [wing * 0.55, 0.055],
    ],
    F ? [1, 3, 1] : [2, 5, 1],
  )
  if (p.brokenNose) {
    brush(
      g,
      [
        [0.03, 0.1],
        [-0.03, 0.09],
        [0.01, 0.08],
      ],
      [3, 5, 2],
    )
  }
  if (!F) {
    // 法令纹 + 颧骨下沿的一道硬线（两边都有，是骨相不是腮红）
    for (const s of [-1, 1] as const) {
      brush(
        g,
        [
          [s * (wing + 0.04), 0.062],
          [s * (wing + 0.1), 0.042],
          [s * (wing + 0.09), 0.02],
        ],
        [4, 6, 1],
      )
      brush(
        g,
        [
          [s * 0.78, 0.082],
          [s * 0.6, 0.06],
          [s * 0.48, 0.042],
        ],
        [7, 4, 0],
      )
    }
  }

  // 嘴：一条有力的直线，嘴角往下压；上唇一道细线；女性涂一点暗玫瑰色
  if (F) {
    blob(
      g,
      [
        [-0.17, 0.018],
        [-0.05, 0.03],
        [0, 0.027],
        [0.05, 0.03],
        [0.17, 0.018],
        [0, 0.004],
      ],
      p.lip,
    )
  }
  brush(
    g,
    [
      [-0.27, 0.008],
      [-0.2, 0.017],
      [0, 0.019],
      [0.2, 0.017],
      [0.27, 0.008],
    ],
    F ? [1, 4, 5, 4, 1] : [2, 7, 8, 7, 2],
  )
  brush(
    g,
    [
      [-0.11, 0.031],
      [-0.03, 0.034],
      [0, 0.032],
      [0.03, 0.034],
      [0.11, 0.031],
    ],
    [0, 2, 2, 2, 0],
  )
  if (!F) {
    // 下巴的窝
    brush(
      g,
      [
        [0, -0.008],
        [0, -0.024],
      ],
      [4, 1],
    )
  }

  if (p.stubble) {
    // 胡茬：下颌一圈墨点
    g.fillStyle = ink
    g.globalAlpha = 0.6
    let r = 1
    for (let i = 0; i < 900; i++) {
      r = (r * 16807) % 2147483647
      const u = (r % 10000) / 10000
      r = (r * 16807) % 2147483647
      const v = (r % 10000) / 10000
      const a = (u - 0.5) * 1.7
      const y = -0.04 + v * 0.075
      // 避开嘴唇和嘴上方的中间
      if (Math.abs(a) < 0.22 && y > 0.0 && y < 0.032) continue
      if (y > 0.045 - Math.abs(a) * 0.05 && Math.abs(a) < 0.5) continue
      g.fillRect(X(a), Y(y), 2 * K, 2 * K)
    }
    g.globalAlpha = 1
  }
  if (p.scar) {
    // 刀疤：从眉骨斜劈到颧骨，横着几针缝线
    brush(
      g,
      [
        [0.3, 0.17],
        [0.5, 0.06],
      ],
      [3, 6, 3],
      '#8A2A30',
    )
    for (let i = 0; i < 4; i++) {
      const t = 0.15 + i * 0.22
      const a = 0.3 + 0.2 * t
      const y = 0.17 - 0.11 * t
      brush(
        g,
        [
          [a - 0.04, y - 0.004],
          [a + 0.04, y + 0.004],
        ],
        [3, 3],
      )
    }
  }

  const out = { base: toTexture(c), far, side: toTexture(sc) }
  cache.set(key, out)
  return out
}

/** 络腮胡的排线：贴在胡子体积上（同一套 UV），胡子边缘一圈墨、里面斜排线 */
let beardTex: THREE.CanvasTexture | null = null
export function beardTexture(): THREE.CanvasTexture | null {
  if (beardTex) return beardTex
  const cg = canvas()
  if (!cg) return null
  const [c, g] = cg
  for (const s of [-1, 1] as const) {
    hatch(
      g,
      [
        [0.15 * s, -0.1],
        [0.15 * s, 0.02],
        [0.5 * s, 0.05],
        [1.35 * s, 0.09],
        [1.35 * s, -0.1],
      ],
      { gap: 0.009, width: 3.4, dir: -s },
    )
  }
  // 下巴尖上一束竖线
  for (let i = -2; i <= 2; i++) {
    brush(
      g,
      [
        [i * 0.05, -0.02],
        [i * 0.06, -0.07],
      ],
      [4, 0],
    )
  }
  beardTex = toTexture(c)
  return beardTex
}

// ── 赤膊躯干的肌肉线：胸肌下缘、胸骨、腹肌六块、腹外斜肌的排线 ──
// 贴图坐标：横向 u = 0.5 + x / TORSO_W，纵向 v = y / TORSO_HT（脊柱坐标，y 从腰到脖子根）
const TS = 512
export const TORSO_W = 0.48
export const TORSO_HT = 0.54
const TX = (x: number) => (0.5 + x / TORSO_W) * TS
const TY = (y: number) => (1 - y / TORSO_HT) * TS

const torsoCache = new Map<string, THREE.CanvasTexture>()

export function torsoTexture(ink: string, female: boolean): THREE.CanvasTexture | null {
  const key = ink + female
  const hit = torsoCache.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = c.height = TS
  const g = c.getContext('2d')
  if (!g) return null
  g.strokeStyle = ink
  g.lineCap = 'round'
  g.lineJoin = 'round'
  const ln = (pts: [number, number][], w: number, a = 1) => {
    g.globalAlpha = a
    g.lineWidth = w
    g.beginPath()
    g.moveTo(TX(pts[0][0]), TY(pts[0][1]))
    for (const [x, y] of pts.slice(1)) g.lineTo(TX(x), TY(y))
    g.stroke()
    g.globalAlpha = 1
  }
  const hatchBox = (x0: number, y0: number, x1: number, y1: number, a: number) => {
    g.save()
    g.beginPath()
    g.rect(
      TX(Math.min(x0, x1)),
      TY(Math.max(y0, y1)),
      Math.abs(TX(x1) - TX(x0)),
      Math.abs(TY(y1) - TY(y0)),
    )
    g.clip()
    g.globalAlpha = a
    g.lineWidth = 2
    for (let k = -TS; k < TS * 2; k += 9) {
      g.beginPath()
      g.moveTo(k, TS)
      g.lineTo(k + TS, 0)
      g.stroke()
    }
    g.restore()
  }
  if (!female) {
    // 胸肌下缘：两道往外上挑的弧，下面一排排线
    for (const s of [-1, 1]) {
      g.lineWidth = 4
      g.beginPath()
      g.moveTo(TX(s * 0.012), TY(0.3))
      g.quadraticCurveTo(TX(s * 0.08), TY(0.255), TX(s * 0.15), TY(0.33))
      g.stroke()
      hatchBox(s * 0.02, 0.29, s * 0.12, 0.27, 0.5)
    }
    // 胸骨
    ln(
      [
        [0, 0.4],
        [0, 0.3],
      ],
      2.5,
      0.8,
    )
    // 腹肌：中线 + 三道横线 + 两侧竖线
    ln(
      [
        [0, 0.25],
        [0, 0.06],
      ],
      3,
    )
    for (const y of [0.215, 0.165, 0.115]) {
      for (const s of [-1, 1])
        ln(
          [
            [s * 0.008, y],
            [s * 0.04, y - 0.006],
            [s * 0.055, y + 0.004],
          ],
          2.6,
        )
    }
    for (const s of [-1, 1]) {
      ln(
        [
          [s * 0.065, 0.24],
          [s * 0.062, 0.12],
          [s * 0.045, 0.05],
        ],
        2.6,
      )
      // 腹外斜肌：侧面一排斜线
      hatchBox(s * 0.075, 0.2, s * 0.12, 0.06, 0.45)
    }
    // 人鱼线
    for (const s of [-1, 1])
      ln(
        [
          [s * 0.075, 0.06],
          [s * 0.03, 0.0],
        ],
        2.6,
      )
  } else {
    for (const s of [-1, 1])
      ln(
        [
          [s * 0.05, 0.22],
          [s * 0.045, 0.1],
        ],
        2,
        0.6,
      )
    ln(
      [
        [0, 0.2],
        [0, 0.08],
      ],
      2,
      0.6,
    )
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  torsoCache.set(key, tex)
  return tex
}
