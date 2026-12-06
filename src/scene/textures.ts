// 程序纹理 —— 在 canvas 上用噪声画出来，不存任何图片文件。
// 同一个 key 只画一次，全局缓存。

import * as THREE from 'three'

const cache = new Map<string, THREE.CanvasTexture>()

/** 便宜的确定性噪声：同样的参数永远画出同样的图 */
function rand(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function make(
  key: string,
  size: number,
  paint: (ctx: CanvasRenderingContext2D, r: () => number) => void,
) {
  const hit = cache.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')!
  paint(ctx, rand(size * 7919 + key.length))
  const tex = new THREE.CanvasTexture(c)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  cache.set(key, tex)
  return tex
}

/** 沙地：底色 + 大块深浅斑 + 细砂点 + 几道耙痕 */
export function sandTexture(): THREE.CanvasTexture {
  return make('sand', 512, (ctx, r) => {
    const S = 512
    // 降饱和的沙色：给人物让出色相空间
    ctx.fillStyle = '#E9D3A8'
    ctx.fillRect(0, 0, S, S)
    // 大斑：踩实的地方深一点
    for (let i = 0; i < 40; i++) {
      const x = r() * S
      const y = r() * S
      const rad = 30 + r() * 90
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad)
      const dark = r() < 0.5
      g.addColorStop(0, dark ? 'rgba(140,112,96,0.16)' : 'rgba(244,228,196,0.18)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      // 四方连续：在八个邻位各画一次
      for (const dx of [-S, 0, S])
        for (const dy of [-S, 0, S]) {
          ctx.save()
          ctx.translate(dx, dy)
          ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2)
          ctx.restore()
        }
    }
    // 细砂
    for (let i = 0; i < 9000; i++) {
      const v = r()
      ctx.fillStyle =
        v < 0.5 ? `rgba(160,120,110,${0.06 + r() * 0.1})` : `rgba(255,246,226,${0.08 + r() * 0.14})`
      ctx.fillRect(r() * S, r() * S, 1 + r() * 1.5, 1 + r() * 1.5)
    }
  })
}

/** 石块：给墙和看台用 */
export function stoneTexture(): THREE.CanvasTexture {
  return make('stone', 256, (ctx, r) => {
    const S = 256
    ctx.fillStyle = '#b8a88c'
    ctx.fillRect(0, 0, S, S)
    const rows = 6
    const h = S / rows
    for (let row = 0; row < rows; row++) {
      let x = row % 2 ? -h * 0.8 : 0
      while (x < S) {
        const w = h * (1.4 + r() * 1.2)
        const shade = 150 + Math.floor(r() * 50)
        ctx.fillStyle = `rgb(${shade + 20},${shade + 8},${shade - 18})`
        ctx.fillRect(x + 2, row * h + 2, w - 4, h - 4)
        x += w
      }
    }
    for (let i = 0; i < 3000; i++) {
      ctx.fillStyle = `rgba(60,48,30,${r() * 0.12})`
      ctx.fillRect(r() * S, r() * S, 1, 1)
    }
  })
}
