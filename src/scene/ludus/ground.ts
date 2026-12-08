// 院子地面的程序纹理：压实的土 + 稀疏碎石 + 几道车辙似的浅痕。canvas 现画，不存图片。

import * as THREE from 'three'

const cache = new Map<string, THREE.CanvasTexture>()

function rand(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function textureOf(kind: 'dirt'): THREE.CanvasTexture {
  const hit = cache.get(kind)
  if (hit) return hit
  const S = 256
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')!
  const r = rand(1337)
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, S, S)
  // 大块深浅
  for (let i = 0; i < 40; i++) {
    const x = r() * S
    const y = r() * S
    const rad = 14 + r() * 34
    const grd = g.createRadialGradient(x, y, 0, x, y, rad)
    const a = 0.05 + r() * 0.07
    grd.addColorStop(0, `rgba(120,100,80,${a})`)
    grd.addColorStop(1, 'rgba(120,100,80,0)')
    g.fillStyle = grd
    // 四方连续：边上的斑也画到对面
    for (const dx of [-S, 0, S])
      for (const dy of [-S, 0, S]) g.fillRect(x - rad + dx, y - rad + dy, rad * 2, rad * 2)
  }
  // 碎石
  for (let i = 0; i < 160; i++) {
    const x = r() * S
    const y = r() * S
    const s = 1 + r() * 2.2
    g.fillStyle = r() < 0.5 ? 'rgba(90,75,60,.35)' : 'rgba(255,250,235,.5)'
    g.fillRect(x, y, s, s)
  }
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  cache.set(kind, tex)
  return tex
}
