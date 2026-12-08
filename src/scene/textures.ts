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

/**
 * 沙地：干净的底色 + 风吹出来的沙纹（一道亮脊、脊背后一道浅影，微微起伏）+ 极淡的细砂。
 * 没有深色污斑。四方连续：波纹的起伏用整数个周期，左右上下都接得上。
 */
export function sandTexture(): THREE.CanvasTexture {
  return make('sand', 512, (ctx, r) => {
    const S = 512
    ctx.fillStyle = '#EBD6AC'
    ctx.fillRect(0, 0, S, S)
    const rows = 14
    const gap = S / rows
    const ridge = (y0: number, phase: number, amp: number, k: number) => (x: number) =>
      y0 +
      Math.sin((x / S) * Math.PI * 2 * k + phase) * amp +
      Math.sin((x / S) * Math.PI * 2 * (k + 2) + phase * 1.7) * amp * 0.35
    for (let i = 0; i < rows; i++) {
      const y = ridge(
        i * gap + r() * gap * 0.3,
        r() * Math.PI * 2,
        3 + r() * 4,
        2 + Math.floor(r() * 2),
      )
      for (const dy of [-S, 0, S]) {
        // 脊背后（下方）一道浅影
        ctx.beginPath()
        for (let x = 0; x <= S; x += 8) {
          const yy = y(x) + dy
          if (x === 0) ctx.moveTo(x, yy + 2)
          else ctx.lineTo(x, yy + 2)
        }
        for (let x = S; x >= 0; x -= 8) ctx.lineTo(x, y(x) + dy + 2 + gap * 0.42)
        ctx.closePath()
        ctx.fillStyle = 'rgba(206,170,124,0.32)'
        ctx.fill()
        // 亮脊
        ctx.beginPath()
        for (let x = 0; x <= S; x += 8) {
          const yy = y(x) + dy
          if (x === 0) ctx.moveTo(x, yy)
          else ctx.lineTo(x, yy)
        }
        ctx.strokeStyle = 'rgba(255,246,222,0.75)'
        ctx.lineWidth = 2
        ctx.stroke()
      }
    }
    // 细砂：只有亮点，很淡
    for (let i = 0; i < 2500; i++) {
      ctx.fillStyle = `rgba(255,248,232,${0.1 + r() * 0.15})`
      ctx.fillRect(r() * S, r() * S, 1 + r(), 1 + r())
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
