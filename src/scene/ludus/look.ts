// 训练所小院的共用数据与小工具：材质、配色、地块布局。
// 单独一个 .ts（不是组件文件），热更新才不打架；useFrame 里要改的东西也走这里的函数。

import * as THREE from 'three'

import type { FacilityKey } from '../../data/facilities'

/** 三档硬边明暗 */
let gradient: THREE.DataTexture | null = null
function toonGradient() {
  if (gradient) return gradient
  const data = new Uint8Array([90, 90, 90, 255, 170, 170, 170, 255, 255, 255, 255, 255])
  gradient = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat)
  gradient.minFilter = gradient.magFilter = THREE.NearestFilter
  gradient.needsUpdate = true
  return gradient
}

const mats = new Map<string, THREE.Material>()
/** 同色共用一份材质（整个院子也就二三十种颜色） */
export function toon(color: string, emissive?: string, glow = 1): THREE.Material {
  const key = `${color}|${emissive ?? ''}|${glow}`
  let m = mats.get(key)
  if (!m) {
    m = new THREE.MeshToonMaterial({
      color,
      gradientMap: toonGradient(),
      emissive: emissive ?? '#000000',
      emissiveIntensity: emissive ? glow : 0,
    })
    mats.set(key, m)
  }
  return m
}

/** 夜景的院子配色：灰泥白墙、陶红瓦、旧木、石头 —— 月光一照自然偏冷 */
export const C = {
  plaster: '#efe2c6',
  plasterDark: '#cdb998',
  tile: '#c4553a',
  tileDark: '#8f3524',
  wood: '#7a5233',
  woodDark: '#553620',
  stone: '#bcb2a0',
  stoneDark: '#8d8272',
  paving: '#a89c88',
  dirt: '#8a7458',
  dirtDark: '#6c583f',
  sand: '#d9c08c',
  straw: '#d8b25a',
  cloth: '#e9e4d8',
  red: '#b8323a',
  blue: '#2f5fd0',
  gold: '#e8b54a',
  iron: '#7d8590',
  ember: '#ff7a2a',
  window: '#ffb85c',
  green: '#4f7a3a',
  greenDark: '#355a2a',
  pink: '#e2708e',
} as const

/** 每块地在院子里的位置（地面中心，米）和占地（宽 × 深）。镜头从 +z 方向斜俯看 */
export const PLOTS: Record<
  FacilityKey,
  { x: number; z: number; w: number; d: number; top: number }
> = {
  arena: { x: 0, z: 0.5, w: 12, d: 8, top: 2.2 },
  seating: { x: 0, z: -9.2, w: 15, d: 4.6, top: 3.6 },
  training: { x: -12, z: -4.2, w: 8, d: 6, top: 3.8 },
  infirmary: { x: 12, z: -4.2, w: 8, d: 6, top: 4 },
  kitchen: { x: -12, z: 5.6, w: 8, d: 6, top: 3.6 },
  smithy: { x: 12, z: 5.6, w: 8, d: 6, top: 3.6 },
  brothel: { x: -5.2, z: 9.6, w: 5.4, d: 3.6, top: 3.4 },
}

/** 院墙内侧的范围（米） */
export const YARD = { x: 17.5, zBack: -12.6, zFront: 12.6 }

/** 没建的地上浮着什么样的蓝图（大致是 L1 的体量） */
export const GHOST: Record<FacilityKey, { w: number; d: number; h: number }> = {
  arena: { w: 10, d: 6.5, h: 0.9 },
  seating: { w: 10, d: 2.6, h: 1.4 },
  training: { w: 6, d: 2.2, h: 2.4 },
  infirmary: { w: 5, d: 3, h: 2.4 },
  kitchen: { w: 4.2, d: 3, h: 2.2 },
  smithy: { w: 3.4, d: 2.8, h: 2.3 },
  brothel: { w: 4.2, d: 2.4, h: 2.4 },
}

/** 材质透明度往目标值缓动（悬停金框用） */
export function easeOpacity(m: THREE.Material, target: number, k = 0.2) {
  m.opacity += (target - m.opacity) * k
}

export function setOpacity(m: THREE.Material, v: number) {
  m.opacity = v
}

/** 烟：每团沿一条弯曲的路往上飘、越飘越大，循环 */
export function driftSmoke(g: THREE.Group | null, t: number, n: number) {
  g?.children.forEach((c, i) => {
    const u = (t * 0.25 + i / n) % 1
    c.position.set(Math.sin(u * 5 + i) * 0.2 + u * 0.6, u * 2.4, 0)
    c.scale.setScalar(0.18 + u * 0.4)
  })
}

/** 火星：从砧子上往四周蹦 */
export function popSparks(g: THREE.Group | null, t: number) {
  g?.children.forEach((c, i) => {
    const u = (t * 1.3 + i * 0.37) % 1
    const a = i * 2.4
    c.position.set(Math.cos(a) * u * 0.7, Math.sin(u * Math.PI) * 0.8, Math.sin(a) * u * 0.7)
    c.visible = u < 0.85
  })
}

/** 把标牌钉到屏幕上的某一点（px），再按自身尺寸偏移 */
export function pinTag(el: HTMLElement, x: number, y: number, dy: number) {
  el.style.transform = `translate(${x}px, ${y}px) translate(-50%, ${dy}%)`
  el.style.visibility = 'visible'
}

/** 雾按镜头距离：院子里清楚，墙外远处融进夜色 */
export function fogFor(scene: THREE.Scene, dist: number) {
  scene.fog = new THREE.Fog('#0c1130', dist * 0.95, dist * 1.9)
}
