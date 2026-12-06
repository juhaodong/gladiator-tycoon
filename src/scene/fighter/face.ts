// 漫画脸：五官用 Canvas2D 现画成一张贴图，贴在头的正面（rig.ts 的脸部贴花网格）。
//
// 风格：硬派热血漫画 —— 细长上挑的眼、粗的上眼线、小而锐的瞳孔带一个高光；粗眉压低、眉头紧皱；
// 鼻梁一道侧影；唇线上下各一条。招牌是排线阴影：眉骨下、颧骨下、鼻侧、下巴下用斜向排线代替平涂。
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

const S = 512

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
const X = (a: number) => (0.5 + a / FACE_ANG) * S
const Y = (y: number) => (1 - (y - FACE_Y0) / FACE_YS) * S
/** 一个单位高度（头骨坐标）= 多少像素 */
const U = S / FACE_YS

type Pt = [number, number]

function path(g: CanvasRenderingContext2D, pts: Pt[]) {
  g.beginPath()
  g.moveTo(X(pts[0][0]), Y(pts[0][1]))
  for (let i = 1; i < pts.length; i++) g.lineTo(X(pts[i][0]), Y(pts[i][1]))
}

/** 一条曲线：二次贝塞尔，三个点 */
function curve(g: CanvasRenderingContext2D, a: Pt, c: Pt, b: Pt) {
  g.beginPath()
  g.moveTo(X(a[0]), Y(a[1]))
  g.quadraticCurveTo(X(c[0]), Y(c[1]), X(b[0]), Y(b[1]))
}

/** 两头尖、中间粗的一笔（眉毛、眼线）：沿上下两条贝塞尔包出一块 */
function stroke(
  g: CanvasRenderingContext2D,
  a: Pt,
  c: Pt,
  b: Pt,
  w0: number,
  w1: number,
  color: string,
) {
  // 上沿往上偏 w，下沿往下偏 w（按头骨坐标的高度）
  g.beginPath()
  g.moveTo(X(a[0]), Y(a[1] + w0 * 0.15))
  g.quadraticCurveTo(X(c[0]), Y(c[1] + (w0 + w1) / 2), X(b[0]), Y(b[1] + w1 * 0.15))
  g.quadraticCurveTo(X(c[0]), Y(c[1] - (w0 + w1) * 0.1), X(a[0]), Y(a[1] - w0 * 0.15))
  g.closePath()
  g.fillStyle = color
  g.fill()
}

/**
 * 斜向排线：在一块多边形里画平行斜线，2~4 条一组。
 * dir = 1 往右上斜，-1 往左上斜；gap 是线距（头骨坐标）。
 */
function hatch(
  g: CanvasRenderingContext2D,
  region: Pt[],
  ink: string,
  { gap = 0.0065, width = 2.2, dir = 1, alpha = 0.85 } = {},
) {
  g.save()
  path(g, region)
  g.closePath()
  g.clip()
  g.strokeStyle = ink
  g.globalAlpha = alpha
  g.lineWidth = width
  g.lineCap = 'round'
  const xs = region.map((p) => X(p[0]))
  const ys = region.map((p) => Y(p[1]))
  const x0 = Math.min(...xs) - 40
  const x1 = Math.max(...xs) + 40
  const y0 = Math.min(...ys)
  const y1 = Math.max(...ys)
  const step = gap * U
  for (let x = x0 - (y1 - y0); x < x1 + (y1 - y0); x += step) {
    g.beginPath()
    if (dir > 0) {
      g.moveTo(x, y1)
      g.lineTo(x + (y1 - y0), y0)
    } else {
      g.moveTo(x, y0)
      g.lineTo(x + (y1 - y0), y1)
    }
    g.stroke()
  }
  g.restore()
}

function line(g: CanvasRenderingContext2D, pts: Pt[], ink: string, width: number) {
  path(g, pts)
  g.strokeStyle = ink
  g.lineWidth = width
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.stroke()
}

function paintEye(g: CanvasRenderingContext2D, side: -1 | 1, p: FaceParams) {
  const s = side
  const F = p.female
  // 眼型：内眼角低、外眼角高（上挑）；narrow 更细、heavy 上眼皮压得更低、winged 外眼线拖出一道翼
  const open =
    (p.eye === 'narrow' ? 0.0085 : p.eye === 'heavy' ? 0.01 : p.eye === 'deep' ? 0.011 : 0.012) *
    (F ? 1.15 : 1)
  const tilt = (p.eye === 'narrow' ? 0.011 : 0.008) + (F ? 0.002 : 0)
  const cy = 0.1
  const inA = 0.13 * s
  const outA = (F ? 0.6 : 0.58) * s
  const midA = 0.35 * s
  const inner: Pt = [inA, cy - 0.001]
  const outer: Pt = [outA, cy + tilt]
  const upperMid: Pt = [midA, cy + open + tilt * 0.6]
  const lowerMid: Pt = [midA * 1.02, cy - open * 0.55]

  // 眼白（偏暖灰，不要纯白）
  g.save()
  g.beginPath()
  g.moveTo(X(inner[0]), Y(inner[1]))
  g.quadraticCurveTo(X(upperMid[0]), Y(upperMid[1]), X(outer[0]), Y(outer[1]))
  g.quadraticCurveTo(X(lowerMid[0]), Y(lowerMid[1]), X(inner[0]), Y(inner[1]))
  g.closePath()
  g.fillStyle = '#EFE6DA'
  g.fill()
  g.clip()
  // 瞳孔：小而锐，往内眼角偏一点（盯人）
  const ia = 0.32 * s
  const iy = cy + open * 0.15 + tilt * 0.4
  const ir = open * (F ? 1.05 : 0.9)
  g.beginPath()
  g.ellipse(X(ia), Y(iy), ir * U * 0.95, ir * U * 1.15, 0, 0, Math.PI * 2)
  g.fillStyle = p.iris
  g.fill()
  g.beginPath()
  g.ellipse(X(ia), Y(iy), ir * U * 0.42, ir * U * 0.75, 0, 0, Math.PI * 2)
  g.fillStyle = '#120A0C'
  g.fill()
  // 上眼皮投下的一道影
  g.beginPath()
  g.moveTo(X(inner[0]), Y(inner[1] + 0.003))
  g.quadraticCurveTo(X(upperMid[0]), Y(upperMid[1] + 0.001), X(outer[0]), Y(outer[1] + 0.002))
  g.quadraticCurveTo(X(upperMid[0]), Y(upperMid[1] - open * 0.55), X(inner[0]), Y(inner[1]))
  g.fillStyle = 'rgba(60,30,40,0.35)'
  g.fill()
  g.restore()
  // 高光点
  g.beginPath()
  g.arc(X(ia + 0.025 * s * -1 + 0.03), Y(iy + ir * 0.45), ir * U * 0.32, 0, Math.PI * 2)
  g.fillStyle = '#FFFFFF'
  g.fill()

  // 上眼线：粗，外眼角拖出去一截
  const flick: Pt = [(outA + 0.06 * s) as number, cy + tilt + (p.eye === 'winged' ? 0.012 : 0.006)]
  stroke(g, [inA - 0.01 * s, cy + 0.0], upperMid, outer, F ? 0.009 : 0.008, 0.011, p.ink)
  stroke(
    g,
    [outA - 0.12 * s, cy + tilt + 0.004],
    [outA, cy + tilt + 0.003],
    flick,
    0.006,
    0.0,
    p.ink,
  )
  if (F) {
    // 睫毛：外眼角两笔
    for (const k of [0, 1]) {
      line(
        g,
        [
          [outA - (0.04 + k * 0.06) * s, cy + tilt + 0.006],
          [outA - (0.0 + k * 0.05) * s + 0.02 * s, cy + tilt + 0.013 + k * 0.002],
        ],
        p.ink,
        2.4,
      )
    }
  }
  // 下眼线：只画外侧一半，细
  curve(g, [midA * 0.9, cy - open * 0.5], [outA * 0.9, cy - open * 0.35], outer)
  g.strokeStyle = p.ink
  g.lineWidth = 2
  g.stroke()
  // 双眼皮线 / 眼窝：上眼线上面一条细线
  if (!F || p.eye !== 'narrow') {
    curve(
      g,
      [inA + 0.06 * s, cy + open + 0.006],
      [midA, cy + open + tilt * 0.6 + 0.008],
      [outA - 0.06 * s, cy + tilt + 0.01],
    )
    g.lineWidth = 1.6
    g.stroke()
  }
}

function paintBrow(g: CanvasRenderingContext2D, side: -1 | 1, p: FaceParams) {
  const s = side
  const low = p.browLow * 0.006
  const F = p.female
  // 眉头低、压向鼻梁（皱眉），眉峰在外 2/3，眉尾往下收
  const a: Pt = [0.07 * s, 0.121 - low]
  const c: Pt = [0.38 * s, F ? 0.146 : 0.142 - low * 0.5]
  const b: Pt = [0.66 * s, (F ? 0.132 : 0.13) - low * 0.4]
  stroke(g, a, c, b, F ? 0.011 : 0.022, F ? 0.005 : 0.011, p.brow)
  if (!F) {
    // 眉毛的毛刺：眉头上沿几根短线
    for (let i = 0; i < 4; i++) {
      const u = 0.1 + i * 0.07
      line(
        g,
        [
          [(0.07 + u) * s, 0.125 - low + u * 0.04],
          [(0.07 + u + 0.025) * s, 0.132 - low + u * 0.045],
        ],
        p.brow,
        2.2,
      )
    }
  }
}

/** 画一张脸。结果缓存：同样的参数只画一次 */
const cache = new Map<string, THREE.CanvasTexture>()

export function faceTexture(p: FaceParams): THREE.CanvasTexture | null {
  const key = JSON.stringify(p)
  const hit = cache.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')
  // 没有 2D 画布（测试环境）：不画脸
  if (!g) return null
  const ink = p.ink
  const F = p.female
  const low = p.browLow * 0.006

  if (p.warpaint) {
    // 战纹：一道横过双眼的颜料，边缘拖出毛刷的齿
    g.save()
    g.globalAlpha = 0.9
    g.fillStyle = p.warpaint
    path(g, [
      [-0.78, 0.09],
      [-0.6, 0.12],
      [0.6, 0.12],
      [0.78, 0.09],
      [0.7, 0.083],
      [0.5, 0.088],
      [0.3, 0.084],
      [0, 0.088],
      [-0.3, 0.084],
      [-0.5, 0.088],
      [-0.7, 0.083],
    ])
    g.closePath()
    g.fill()
    g.restore()
  }

  // ── 排线阴影（先画，五官压在上面）──
  // 眉骨下、眼窝靠鼻梁的一块
  for (const s of [-1, 1] as const) {
    const heavy = s < 0 ? 1 : 0.7
    hatch(
      g,
      [
        [0.06 * s, 0.118 - low],
        [0.2 * s, 0.121 - low],
        [0.17 * s, 0.104],
        [0.08 * s, 0.098],
      ],
      ink,
      { gap: 0.006, width: 2.1, dir: s, alpha: 0.75 * heavy * (0.6 + p.browLow * 0.5) },
    )
    if (p.eye === 'deep' || p.browLow > 0.6) {
      // 眼窝深：眉下整条再压一排
      hatch(
        g,
        [
          [0.15 * s, 0.125 - low],
          [0.6 * s, 0.128 - low],
          [0.56 * s, 0.117 - low],
          [0.18 * s, 0.112 - low],
        ],
        ink,
        { gap: 0.005, width: 2, dir: s, alpha: 0.6 * heavy },
      )
    }
    // 颧骨下：一道斜着往嘴角去的排线带
    hatch(
      g,
      [
        [0.78 * s, 0.07],
        [0.58 * s, 0.062],
        [0.36 * s, 0.035],
        [0.42 * s, 0.026],
        [0.66 * s, 0.045],
        [0.82 * s, 0.05],
      ],
      ink,
      { gap: F ? 0.008 : 0.006, width: 2.1, dir: -s, alpha: (F ? 0.4 : 0.8) * heavy },
    )
  }
  // 鼻侧（背光那边）：鼻梁到鼻翼的一块
  hatch(
    g,
    [
      [-0.04, 0.12],
      [-0.12, 0.09],
      [-0.13, 0.062],
      [-0.06, 0.06],
    ],
    ink,
    { gap: 0.006, width: 2, dir: 1, alpha: F ? 0.45 : 0.8 },
  )
  // 鼻底的影：一小块
  hatch(
    g,
    [
      [-0.08, 0.058],
      [0.06, 0.058],
      [0.02, 0.048],
      [-0.06, 0.048],
    ],
    ink,
    { gap: 0.0055, width: 2, dir: 1, alpha: 0.7 },
  )
  // 下唇下面的一块影
  hatch(
    g,
    [
      [-0.1, 0.006],
      [0.08, 0.006],
      [0.05, -0.006],
      [-0.07, -0.006],
    ],
    ink,
    { gap: 0.0055, width: 2, dir: -1, alpha: F ? 0.35 : 0.75 },
  )
  // 下巴下面（仰拍时看得到）、下颌线背光的一侧
  hatch(
    g,
    [
      [-0.9, 0.03],
      [-0.55, -0.005],
      [-0.25, -0.03],
      [0.25, -0.03],
      [0.3, -0.06],
      [-0.9, -0.06],
    ],
    ink,
    { gap: 0.005, width: 1.6, dir: 1, alpha: F ? 0.35 : 0.7 },
  )

  // ── 五官 ──
  paintBrow(g, -1, p)
  paintBrow(g, 1, p)
  if (!F) {
    // 眉心的竖纹：皱眉
    for (const s of [-1, 1]) {
      line(
        g,
        [
          [0.022 * s, 0.112 - low],
          [0.03 * s, 0.132 - low],
        ],
        ink,
        2.2,
      )
    }
  }
  paintEye(g, -1, p)
  paintEye(g, 1, p)

  // 鼻子：背光一侧一道侧影线 + 鼻翼 + 鼻尖下沿
  const nl = p.nose
  const bridge: Pt[] =
    nl === 'hooked'
      ? [
          [-0.05, 0.118],
          [-0.065, 0.1],
          [-0.058, 0.088],
          [-0.07, 0.07],
        ]
      : nl === 'small'
        ? [
            [-0.05, 0.095],
            [-0.058, 0.075],
          ]
        : [
            [-0.05, 0.118],
            [-0.058, 0.095],
            [-0.066, 0.072],
          ]
  line(g, bridge, ink, F ? 2 : 3)
  const wing = nl === 'broad' ? 0.13 : nl === 'small' ? 0.08 : 0.1
  // 鼻翼两笔：背光那边重
  curve(g, [-wing, 0.07], [-wing - 0.02, 0.058], [-wing * 0.45, 0.056])
  g.strokeStyle = ink
  g.lineWidth = F ? 2 : 3
  g.stroke()
  curve(g, [wing, 0.068], [wing + 0.015, 0.058], [wing * 0.5, 0.057])
  g.lineWidth = 1.8
  g.stroke()
  if (p.brokenNose) {
    line(
      g,
      [
        [0.02, 0.1],
        [-0.03, 0.09],
        [0.0, 0.08],
      ],
      ink,
      2.2,
    )
  }
  if (!F) {
    // 法令纹：鼻翼到嘴角外的一笔（硬派画风的标志之一）
    for (const s of [-1, 1]) {
      curve(g, [s * (wing + 0.03), 0.062], [s * (wing + 0.08), 0.04], [s * (wing + 0.075), 0.022])
      g.lineWidth = s < 0 ? 2.6 : 1.8
      g.stroke()
    }
  }

  // 嘴：上唇一条（两头往下压，表情冷硬），下唇短短一条
  if (F) {
    g.beginPath()
    g.moveTo(X(-0.14), Y(0.022))
    g.quadraticCurveTo(X(0), Y(0.03), X(0.14), Y(0.022))
    g.quadraticCurveTo(X(0), Y(0.006), X(-0.14), Y(0.022))
    g.fillStyle = p.lip
    g.fill()
  }
  path(g, [
    [-0.17, 0.018],
    [-0.12, 0.022],
    [-0.03, 0.023],
    [0, 0.021],
    [0.03, 0.023],
    [0.12, 0.022],
    [0.17, 0.018],
  ])
  g.strokeStyle = ink
  g.lineWidth = F ? 2.4 : 3.2
  g.stroke()
  line(
    g,
    [
      [-0.07, 0.009],
      [0.07, 0.009],
    ],
    ink,
    F ? 1.6 : 2.2,
  )
  if (!F) {
    // 下巴的窝：一道短竖线
    line(
      g,
      [
        [0, -0.004],
        [0, -0.016],
      ],
      ink,
      2,
    )
  }

  if (p.stubble) {
    // 胡茬：下颌一圈细点
    g.fillStyle = ink
    g.globalAlpha = 0.5
    let r = 1
    for (let i = 0; i < 520; i++) {
      r = (r * 16807) % 2147483647
      const u = (r % 10000) / 10000
      r = (r * 16807) % 2147483647
      const v = (r % 10000) / 10000
      const a = (u - 0.5) * 1.5
      const y = -0.035 + v * 0.07
      // 避开嘴唇
      if (Math.abs(a) < 0.2 && y > 0.002 && y < 0.03) continue
      if (y > 0.045 - Math.abs(a) * 0.05 && Math.abs(a) < 0.5) continue
      g.fillRect(X(a), Y(y), 1.6, 1.6)
    }
    g.globalAlpha = 1
  }
  if (p.scar) {
    // 刀疤：从眉骨斜劈到颧骨，横着几针缝线
    line(
      g,
      [
        [0.3, 0.15],
        [0.48, 0.06],
      ],
      '#8A3A3A',
      3,
    )
    for (let i = 0; i < 4; i++) {
      const t = 0.15 + i * 0.22
      const a = 0.3 + (0.48 - 0.3) * t
      const y = 0.15 + (0.06 - 0.15) * t
      line(
        g,
        [
          [a - 0.035, y - 0.004],
          [a + 0.035, y + 0.004],
        ],
        ink,
        1.6,
      )
    }
  }

  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.generateMipmaps = true
  cache.set(key, tex)
  return tex
}

// ── 赤膊躯干的肌肉线：胸肌下缘、胸骨、腹肌六块、腹外斜肌的排线 ──
// 贴图坐标：横向 u = 0.5 + x / TORSO_W，纵向 v = y / TORSO_HT（脊柱坐标，y 从腰到脖子根）
export const TORSO_W = 0.48
export const TORSO_HT = 0.54
const TX = (x: number) => (0.5 + x / TORSO_W) * S
const TY = (y: number) => (1 - y / TORSO_HT) * S

const torsoCache = new Map<string, THREE.CanvasTexture>()

export function torsoTexture(ink: string, female: boolean): THREE.CanvasTexture | null {
  const key = ink + female
  const hit = torsoCache.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = c.height = S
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
    for (let k = -S; k < S * 2; k += 9) {
      g.beginPath()
      g.moveTo(k, S)
      g.lineTo(k + S, 0)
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
