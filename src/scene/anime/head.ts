// 二次元头部原型（F1）：光滑高面数头型 + 二次元画法的脸贴图 + 弯曲发片 + 柔和二分着色。
//
// 和 fighter/ 里那套「低模拼装」完全分开：这里只做一个头，用来先让 Nova 点头，再推到全身。
// 坐标：头骨中心在原点，单位 = 头半径（最后整体缩放到 HEAD_R 米）。y 朝上，z 朝前（脸）。
// 所有东西仍然是代码现生成，不加载任何模型或贴图文件。

import * as THREE from 'three'

import { RESOLUTION } from '../toon'

export interface AnimeHeadLook {
  skin: string
  /** 阴影色：偏粉的暖色，不是本色压暗 */
  skinShade: string
  hairRoot: string
  hairTip: string
  hairShade: string
  iris: string
  irisDark: string
  /** 男性：外眼角上挑、眉更直更粗 */
  male: boolean
}

export const BARBARIAN_M: AnimeHeadLook = {
  skin: '#F2C6A0',
  skinShade: '#E39A86',
  hairRoot: '#6A4028',
  hairTip: '#C28650',
  hairShade: '#3E2316',
  iris: '#C98A2E',
  irisDark: '#4A2A10',
  male: true,
}

// ── 着色器：柔和二分明暗（边缘略软）、阴影色手挑、边缘光；可选脸贴图 / 天使环 / 发色渐变 ──

const VERT = /* glsl */ `
attribute float aGrad;
varying vec3 vN;
varying vec3 vViewN;
varying vec3 vObj;
varying vec3 vObjN;
varying vec3 vWorld;
varying float vGrad;
#include <fog_pars_vertex>
void main() {
  vObj = position;
  vObjN = normal;
  vGrad = aGrad;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  vViewN = normalize(normalMatrix * normal);
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`

const FRAG = /* glsl */ `
uniform vec3 uBase;
uniform vec3 uBase2;
uniform vec3 uShade;
uniform vec3 uLight;
uniform float uBias;
uniform float uRing;
uniform sampler2D uFace;
uniform float uHasFace;
uniform float uBlush;
varying vec3 vN;
varying vec3 vViewN;
varying vec3 vObj;
varying vec3 vObjN;
varying vec3 vWorld;
varying float vGrad;
#include <fog_pars_fragment>
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 base = mix(uBase, uBase2, vGrad);
  float d = dot(N, normalize(uLight)) + uBias;
  // 二分，但交界有一点点软（手游的「赛璐璐 + 微渐变」）
  float lit = smoothstep(-0.04, 0.06, d);
  vec3 shade = mix(uShade, uShade * 0.92, vGrad);
  vec3 col = mix(shade, base, lit);
  // 天使环：视空间法线朝上的一圈窄带，只在亮面
  if (uRing > 0.5) {
    float y = normalize(vViewN).y;
    float ring = smoothstep(0.50, 0.56, y) * (1.0 - smoothstep(0.70, 0.78, y));
    float wave = 0.85 + 0.15 * sin(vObj.x * 9.0);
    col = mix(col, base * 1.45 + vec3(0.10), ring * wave * (0.35 + 0.65 * lit));
  }
  // 脸颊红晕
  if (uBlush > 0.0) {
    float b = 0.0;
    for (int s = -1; s <= 1; s += 2) {
      vec2 c = vec2(float(s) * 0.46, -0.3);
      b += exp(-pow(length((vObj.xy - c) * vec2(1.0, 2.2)) / 0.16, 2.0));
    }
    col = mix(col, vec3(0.94, 0.55, 0.52), b * uBlush * step(0.0, vObj.z));
  }
  // 脸贴图：正面平行投影（物体空间 x, y ∈ [-1, 1] → uv），只贴朝前的一面
  if (uHasFace > 0.5 && vObjN.z > 0.15) {
    vec2 uv = vObj.xy * vec2(0.5, 0.5) * vec2(1.0, 1.0 / 1.25) + 0.5;
    uv.y = vObj.y * 0.4 + 0.55;
    uv.x = vObj.x * 0.5 + 0.5;
    vec4 f = texture2D(uFace, uv);
    col = mix(col, f.rgb, f.a * smoothstep(0.15, 0.35, vObjN.z));
  }
  // 边缘光：亮面一侧一道细的暖白
  float fr = 1.0 - clamp(dot(N, V), 0.0, 1.0);
  col = mix(col, vec3(1.0, 0.97, 0.9), step(0.82, fr) * lit * 0.5);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`

const OUT_VERT = /* glsl */ `
uniform float uWidth;
uniform vec2 uRes;
#include <fog_pars_vertex>
void main() {
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  vec4 clip = projectionMatrix * mvPosition;
  vec3 vn = normalize(normalMatrix * normal);
  // 屏幕空间等宽描边（像素）
  vec2 dir = normalize(vn.xy + vec2(1e-5));
  clip.xy += dir * uWidth * clip.w * 2.0 / uRes;
  gl_Position = clip;
  #include <fog_vertex>
}
`
const OUT_FRAG = /* glsl */ `
uniform vec3 uInk;
#include <fog_pars_fragment>
void main() {
  gl_FragColor = vec4(uInk, 1.0);
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`

/** 太阳方向：和 SceneCanvas 的平行光一致（偏右上前） */
const LIGHT = new THREE.Vector3(7.1, 5.7, 4.1).normalize()

export function toonMat(opts: {
  base: string
  base2?: string
  shade: string
  bias?: number
  ring?: boolean
  face?: THREE.Texture
  blush?: number
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uBase: { value: new THREE.Color(opts.base) },
        uBase2: { value: new THREE.Color(opts.base2 ?? opts.base) },
        uShade: { value: new THREE.Color(opts.shade) },
        uLight: { value: LIGHT.clone() },
        uBias: { value: opts.bias ?? 0 },
        uRing: { value: opts.ring ? 1 : 0 },
        uFace: { value: null },
        uHasFace: { value: opts.face ? 1 : 0 },
        uBlush: { value: opts.blush ?? 0 },
      },
    ]),
    vertexShader: VERT,
    fragmentShader: FRAG,
  })
}

export function outlineMat(ink: string, px: number): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    fog: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uInk: { value: new THREE.Color(ink) },
        uWidth: { value: px },
        uRes: { value: new THREE.Vector2() },
      },
    ]),
    vertexShader: OUT_VERT,
    fragmentShader: OUT_FRAG,
  })
  // 绘制缓冲区尺寸：和身体描边共用一个（SceneCanvas 每帧更新）
  m.uniforms.uRes = RESOLUTION
  return m
}

// ── 头型：球 → 鹅蛋脸。后脑饱满、面部平、下巴尖但不过分、下颌线流畅 ──

export function headGeometry(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 72, 56)
  const p = g.attributes.position as THREE.BufferAttribute
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    let { x, y, z } = v
    // 下半张脸：往下拉长、往中间收（下颌线是一条平滑曲线，没有折角）
    if (y < 0) {
      const t = -y // 0~1
      const front = THREE.MathUtils.smoothstep(z, -0.4, 0.6) // 越靠前收得越多（下巴），后面是脖子
      const narrow = 1 - 0.46 * Math.pow(t, 1.5) * (0.55 + 0.45 * front)
      x *= narrow
      z *= 1 - 0.22 * Math.pow(t, 1.5)
      y *= 1 + 0.14 * front * Math.pow(t, 1.2)
      // 下巴尖往前一点点
      z += 0.08 * front * Math.pow(t, 3)
    }
    // 面部平：前半边压扁一点
    if (z > 0) z *= 0.86 + 0.06 * (1 - Math.abs(y))
    // 后脑饱满
    if (z < 0 && y > -0.3) z *= 1.08
    // 两侧太阳穴略收
    x *= 0.93
    v.set(x, y, z)
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}

// ── 脸贴图（画在物体空间的正面投影上：u = x·0.5+0.5，v = y·0.4+0.55）──

function faceTexture(look: AnimeHeadLook): THREE.CanvasTexture {
  const S = 1024
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')!
  // 物体坐标 → 画布像素
  const X = (x: number) => (x * 0.5 + 0.5) * S
  const Y = (y: number) => (1 - (y * 0.4 + 0.55)) * S
  const U = S * 0.5 // x 方向 1 个单位的像素数
  const V = S * 0.4 // y 方向 1 个单位的像素数

  const eyeY = -0.1 // 眼睛中线（头高约 55% 处，比写实低）
  const eyeX = 0.38 // 两眼中心
  const eyeW = 0.4 // 眼宽（脸宽约 1/5）
  const eyeH = eyeW * 0.62

  for (const s of [-1, 1]) {
    const cx = s * eyeX
    const inner = cx - s * eyeW * 0.5
    const outer = cx + s * eyeW * 0.5
    const lift = look.male ? 0.05 : 0.02 // 外眼角上挑
    // 眼眶形状：上缘弧高、下缘平
    const top = (k: number) => eyeY + eyeH * 0.5 * Math.sin(Math.PI * k) + lift * k - 0.01
    const bot = (k: number) =>
      eyeY - eyeH * 0.42 * Math.sin(Math.PI * Math.pow(k, 0.8)) + lift * k * 0.6
    const xAt = (k: number) => inner + (outer - inner) * k
    const eyePath = () => {
      g.beginPath()
      for (let i = 0; i <= 24; i++) {
        const k = i / 24
        const px = X(xAt(k))
        const py = Y(top(k))
        if (i === 0) g.moveTo(px, py)
        else g.lineTo(px, py)
      }
      for (let i = 24; i >= 0; i--) {
        const k = i / 24
        g.lineTo(X(xAt(k)), Y(bot(k)))
      }
      g.closePath()
    }
    // 眼白（暖灰）
    g.save()
    eyePath()
    g.fillStyle = '#F4EEE8'
    g.fill()
    g.clip()
    // 虹膜：高约眼高 80%，竖椭圆；上深下浅
    const ix = X(cx + s * 0.01)
    const iy = Y(eyeY + 0.005)
    const rw = eyeH * 0.42 * U * 0.95
    const rh = eyeH * 0.5 * V * 1.15
    const grad = g.createLinearGradient(0, iy - rh, 0, iy + rh)
    grad.addColorStop(0, look.irisDark)
    grad.addColorStop(0.45, look.iris)
    grad.addColorStop(1, '#F3D27A')
    g.beginPath()
    g.ellipse(ix, iy, rw, rh, 0, 0, Math.PI * 2)
    g.fillStyle = grad
    g.fill()
    g.lineWidth = S * 0.004
    g.strokeStyle = look.irisDark
    g.stroke()
    // 瞳孔
    g.beginPath()
    g.ellipse(ix, iy + rh * 0.05, rw * 0.42, rh * 0.5, 0, 0, Math.PI * 2)
    g.fillStyle = '#1C0F0A'
    g.fill()
    // 上眼皮压下来的一条暗影
    g.fillStyle = 'rgba(60,30,30,0.45)'
    g.fillRect(X(inner) - 20, Y(top(0.5)) - 4, Math.abs(X(outer) - X(inner)) + 40, rh * 0.45)
    // 高光：左上一大一小
    g.fillStyle = '#FFFFFF'
    g.beginPath()
    g.ellipse(ix - rw * 0.38, iy - rh * 0.4, rw * 0.3, rh * 0.22, -0.4, 0, Math.PI * 2)
    g.fill()
    g.beginPath()
    g.ellipse(ix + rw * 0.35, iy + rh * 0.35, rw * 0.12, rh * 0.09, 0, 0, Math.PI * 2)
    g.fill()
    g.restore()

    // 上眼线：粗、向外拖尾
    g.beginPath()
    for (let i = 0; i <= 28; i++) {
      const k = -0.04 + (i / 28) * 1.16
      const px = X(xAt(k))
      const py = Y(top(Math.min(1, Math.max(0, k))) + (k > 1 ? (k - 1) * 0.12 : 0))
      if (i === 0) g.moveTo(px, py)
      else g.lineTo(px, py)
    }
    for (let i = 28; i >= 0; i--) {
      const k = -0.04 + (i / 28) * 1.16
      const kk = Math.min(1, Math.max(0, k))
      // 粗细：中间到外侧最粗，内眼角细
      const w =
        0.006 +
        0.03 *
          Math.pow(Math.sin(Math.PI * Math.min(1, kk * 0.85 + 0.1)), 0.7) *
          (k > 1 ? Math.max(0, 1 - (k - 1) * 7) : 1)
      g.lineTo(X(xAt(k)), Y(top(kk) + (k > 1 ? (k - 1) * 0.12 : 0) - w))
    }
    g.closePath()
    g.fillStyle = '#2A1612'
    g.fill()
    // 下眼线：外侧一小段细线
    g.beginPath()
    for (let i = 0; i <= 12; i++) {
      const k = 0.55 + (i / 12) * 0.45
      const px = X(xAt(k))
      const py = Y(bot(k))
      if (i === 0) g.moveTo(px, py)
      else g.lineTo(px, py)
    }
    g.lineWidth = S * 0.004
    g.strokeStyle = '#5A3026'
    g.stroke()
    // 双眼皮一道细线
    g.beginPath()
    for (let i = 0; i <= 16; i++) {
      const k = 0.2 + (i / 16) * 0.75
      const px = X(xAt(k))
      const py = Y(top(k) + 0.05 + 0.01 * Math.sin(Math.PI * k))
      if (i === 0) g.moveTo(px, py)
      else g.lineTo(px, py)
    }
    g.lineWidth = S * 0.003
    g.strokeStyle = 'rgba(120,60,50,0.7)'
    g.stroke()

    // 眉毛：细而有力，离眼睛近，眉尾上扬（男性更直更粗）
    const by = eyeY + eyeH * 0.5 + 0.12
    g.beginPath()
    const b0 = cx - s * eyeW * 0.55
    const b1 = cx + s * eyeW * 0.62
    const bw = look.male ? 0.026 : 0.016
    for (let i = 0; i <= 20; i++) {
      const k = i / 20
      const x = b0 + (b1 - b0) * k
      const y =
        by +
        0.04 * Math.sin(Math.PI * k * 0.8) +
        (look.male ? 0.05 : 0.02) * k -
        (look.male ? 0.03 : 0) * (1 - k)
      if (i === 0) g.moveTo(X(x), Y(y))
      else g.lineTo(X(x), Y(y))
    }
    for (let i = 20; i >= 0; i--) {
      const k = i / 20
      const x = b0 + (b1 - b0) * k
      const y =
        by +
        0.04 * Math.sin(Math.PI * k * 0.8) +
        (look.male ? 0.05 : 0.02) * k -
        (look.male ? 0.03 : 0) * (1 - k)
      const w = bw * (k < 0.15 ? 0.6 + k * 2.6 : 1 - Math.pow((k - 0.15) / 0.85, 2) * 0.85)
      g.lineTo(X(x), Y(y - w))
    }
    g.closePath()
    g.fillStyle = '#3A2018'
    g.fill()
  }

  // 鼻子：几乎不画 —— 鼻尖下一个小三角阴影 + 鼻梁上一个高光点
  g.fillStyle = 'rgba(200,110,95,0.75)'
  g.beginPath()
  g.moveTo(X(0.0), Y(-0.36))
  g.lineTo(X(0.06), Y(-0.43))
  g.lineTo(X(-0.01), Y(-0.44))
  g.closePath()
  g.fill()
  g.fillStyle = 'rgba(255,255,255,0.8)'
  g.beginPath()
  g.ellipse(X(-0.015), Y(-0.3), 0.012 * U, 0.02 * V, 0, 0, Math.PI * 2)
  g.fill()

  // 嘴：短的一笔，嘴角略带表情（一边微微上扬）
  g.beginPath()
  g.moveTo(X(-0.1), Y(-0.6))
  g.quadraticCurveTo(X(0.0), Y(-0.615), X(0.1), Y(-0.59))
  g.lineWidth = S * 0.006
  g.lineCap = 'round'
  g.strokeStyle = '#7A3A30'
  g.stroke()
  g.beginPath()
  g.moveTo(X(0.09), Y(-0.588))
  g.lineTo(X(0.115), Y(-0.575))
  g.lineWidth = S * 0.004
  g.stroke()

  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

// ── 发片：从发旋往外放射的弯曲厚片，根部深、发梢浅 ──

interface Lock {
  /** 根部在头皮上的方向：[方位角（0 = 正前，+ = 往人的左边）, 仰角] */
  root: [number, number]
  /** 发梢相对根部的去向（物体空间，单位 = 头半径） */
  to: [number, number, number]
  /** 中段往外鼓多少 */
  bulge: number
  width: number
  /** 绕自身轴的弯（发片横截面的弧度） */
  curl?: number
}

function dirOf(az: number, el: number): THREE.Vector3 {
  return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el))
}

function lockGeometry(l: Lock): THREE.BufferGeometry {
  const SEG = 14
  const RAD = 8
  const rootDir = dirOf(l.root[0], l.root[1])
  const root = rootDir.clone().multiplyScalar(0.98)
  const tip = root.clone().add(new THREE.Vector3(...l.to))
  // 中间控制点：往外鼓（离开头皮），不穿进头
  const mid = root.clone().lerp(tip, 0.45)
  mid.add(mid.clone().normalize().multiplyScalar(l.bulge))
  const mid2 = root.clone().lerp(tip, 0.8)
  mid2.add(
    mid2
      .clone()
      .normalize()
      .multiplyScalar(l.bulge * 0.5),
  )
  const curve = new THREE.CatmullRomCurve3([root, mid, mid2, tip])
  const pos: number[] = []
  const grad: number[] = []
  const idx: number[] = []
  const curl = l.curl ?? 0.5
  for (let i = 0; i <= SEG; i++) {
    const u = i / SEG
    const p = curve.getPoint(u)
    const T = curve.getTangent(u)
    // 法线：从头中心往外，去掉沿切线的分量
    const Nn = p.clone().normalize()
    Nn.sub(T.clone().multiplyScalar(Nn.dot(T))).normalize()
    const Bn = T.clone().cross(Nn).normalize()
    // 宽度：根部宽、中段最宽、梢尖
    const w = l.width * 1.6 * (u < 0.25 ? 0.75 + u : 1.0) * Math.pow(1 - u, 0.85) + 0.004
    const th = w * 0.32
    for (let j = 0; j < RAD; j++) {
      const a = (j / RAD) * Math.PI * 2
      const cx = Math.cos(a) * w
      // 横截面弯成月牙：两边往头皮那侧卷
      const cy = Math.sin(a) * th - ((curl * (cx * cx)) / Math.max(w, 1e-3)) * 0.6
      const q = p.clone().addScaledVector(Bn, cx).addScaledVector(Nn, cy)
      pos.push(q.x, q.y, q.z)
      grad.push(u)
    }
  }
  for (let i = 0; i < SEG; i++) {
    for (let j = 0; j < RAD; j++) {
      const a = i * RAD + j
      const b = i * RAD + ((j + 1) % RAD)
      const c2 = (i + 1) * RAD + j
      const d = (i + 1) * RAD + ((j + 1) % RAD)
      idx.push(a, c2, b, b, c2, d)
    }
  }
  // 根部盖帽
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aGrad', new THREE.Float32BufferAttribute(grad, 1))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** 蛮族男：狂野的中长发 —— 刘海 4 片尖端交错、两鬓长片垂到下颌、后面一圈往外翘 */
function barbarianLocks(): Lock[] {
  const L: Lock[] = []
  // 刘海（从前额发际往下、往两边，尖端交错，留出眼睛）
  L.push({ root: [0.0, 0.62], to: [0.05, -0.72, 0.42], bulge: 0.2, width: 0.2 })
  L.push({ root: [0.35, 0.6], to: [0.22, -0.62, 0.36], bulge: 0.18, width: 0.18 })
  L.push({ root: [-0.38, 0.6], to: [-0.25, -0.66, 0.34], bulge: 0.18, width: 0.19 })
  L.push({ root: [0.7, 0.55], to: [0.18, -0.5, 0.25], bulge: 0.16, width: 0.17 })
  L.push({ root: [-0.72, 0.55], to: [-0.2, -0.48, 0.25], bulge: 0.16, width: 0.17 })
  // 鬓角长片：垂到下颌
  for (const s of [-1, 1]) {
    L.push({ root: [s * 1.25, 0.35], to: [s * 0.12, -1.25, 0.05], bulge: 0.12, width: 0.2 })
    L.push({ root: [s * 1.6, 0.4], to: [s * 0.22, -1.3, -0.15], bulge: 0.14, width: 0.22 })
  }
  // 头顶往后放射的大片
  for (let i = 0; i < 11; i++) {
    const az = (i - 5) * 0.3
    L.push({
      root: [az, 0.95],
      to: [Math.sin(az) * 0.6, -0.35, -0.75 - 0.1 * Math.cos(az)],
      bulge: 0.28,
      width: 0.26,
    })
  }
  // 后面一圈往外翘的发梢
  for (let i = 0; i < 8; i++) {
    const az = Math.PI + (i - 3.5) * 0.36
    L.push({
      root: [az, 0.3],
      to: [Math.sin(az) * 0.55, -0.85, Math.cos(az) * 0.5],
      bulge: 0.2,
      width: 0.24,
      curl: 0.8,
    })
  }
  // 头顶两撮翘起来的呆毛（野）
  L.push({ root: [0.2, 1.2], to: [0.25, 0.35, 0.35], bulge: 0.1, width: 0.12 })
  L.push({ root: [-0.4, 1.15], to: [-0.35, 0.3, 0.2], bulge: 0.1, width: 0.11 })
  return L
}

export function buildAnimeHead(look: AnimeHeadLook, scale = 0.12): THREE.Group {
  const root = new THREE.Group()
  root.scale.setScalar(scale)
  const outlinePx = 1.25 * Math.min(2, window.devicePixelRatio || 1)

  // 头
  const headGeo = headGeometry()
  const face = faceTexture(look)
  const skin = toonMat({ base: look.skin, shade: look.skinShade, bias: 0.35, face, blush: 0.28 })
  skin.uniforms.uFace.value = face
  root.add(new THREE.Mesh(headGeo, skin))
  root.add(new THREE.Mesh(headGeo, outlineMat('#8A4A3A', outlinePx)))

  // 耳朵（多半被头发挡住）
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), skin)
    ear.position.set(s * 0.9, -0.12, -0.05)
    ear.scale.set(0.45, 1, 0.75)
    root.add(ear)
  }

  // 脖子
  const neckGeo = new THREE.CylinderGeometry(0.3, 0.36, 1.0, 32, 1, true)
  const neck = new THREE.Mesh(
    neckGeo,
    toonMat({ base: look.skin, shade: look.skinShade, bias: -0.1 }),
  )
  neck.position.set(0, -1.2, -0.15)
  root.add(neck)
  const neckInk = new THREE.Mesh(neckGeo, outlineMat('#8A4A3A', outlinePx))
  neckInk.position.copy(neck.position)
  root.add(neckInk)

  // 头发：底壳（防止头皮漏出来）+ 一片片发片
  const hairMat = toonMat({
    base: look.hairRoot,
    base2: look.hairTip,
    shade: look.hairShade,
    ring: true,
    bias: 0.05,
  })
  const shell = new THREE.SphereGeometry(1.06, 48, 32, 0, Math.PI * 2, 0, Math.PI * 0.62)
  const sm = new THREE.Mesh(shell, hairMat)
  sm.rotation.x = -0.22
  sm.position.set(0, 0.04, -0.04)
  root.add(sm)
  const hairInk = outlineMat(look.hairShade, outlinePx * 0.9)
  for (const l of barbarianLocks()) {
    const g = lockGeometry(l)
    root.add(new THREE.Mesh(g, hairMat))
    root.add(new THREE.Mesh(g, hairInk))
  }
  return root
}

export function countTris(o: THREE.Object3D): number {
  let n = 0
  o.traverse((m) => {
    const mesh = m as THREE.Mesh
    if (!mesh.isMesh) return
    if ((mesh.material as THREE.Material).side === THREE.BackSide) return
    const g = mesh.geometry
    n += (g.index ? g.index.count : g.attributes.position.count) / 3
  })
  return n
}
