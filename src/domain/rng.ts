// Seedable RNG（mulberry32）。同 seed 必复现整场战斗 — 见 docs/02 §13。

export class Rng {
  private state: number

  constructor(seed: number) {
    this.state = seed >>> 0
  }

  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0
    let t = this.state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  // [min, max] inclusive integer
  int(min: number, max: number): number {
    return Math.floor(this.next() * (max - min + 1)) + min
  }

  float(min: number, max: number): number {
    return this.next() * (max - min) + min
  }

  // Random(a, b) in 原型公式：浮点，包含负数也 OK
  range(min: number, max: number): number {
    return this.float(min, max)
  }

  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)]
  }

  // Fisher-Yates 部分洗牌，取前 n 个；不修改原数组
  sampleN<T>(arr: readonly T[], n: number): T[] {
    if (n > arr.length) {
      throw new Error(`sampleN: n=${n} > arr.length=${arr.length}`)
    }
    const copy = arr.slice()
    for (let i = copy.length - 1; i > copy.length - 1 - n; i--) {
      const j = Math.floor(this.next() * (i + 1))
      const tmp = copy[i]
      copy[i] = copy[j]
      copy[j] = tmp
    }
    return copy.slice(copy.length - n).reverse()
  }

  // 加权不重复抽 n 项；权重 0 的项跳过。
  weightedSampleN<T>(arr: readonly T[], weights: readonly number[], n: number): T[] {
    if (arr.length !== weights.length) {
      throw new Error('weightedSampleN: arr/weights length mismatch')
    }
    const indices = arr.map((_, i) => i)
    const w = weights.slice()
    const result: T[] = []
    for (let k = 0; k < n; k++) {
      const total = indices.reduce((acc, idx) => acc + Math.max(0, w[idx]), 0)
      if (total <= 0) {
        throw new Error('weightedSampleN: ran out of positive weight before sampling enough')
      }
      let roll = this.next() * total
      let chosen = -1
      for (const idx of indices) {
        const ww = Math.max(0, w[idx])
        if (roll < ww) {
          chosen = idx
          break
        }
        roll -= ww
      }
      if (chosen < 0) chosen = indices[indices.length - 1]
      result.push(arr[chosen])
      w[chosen] = 0
      const ip = indices.indexOf(chosen)
      indices.splice(ip, 1)
    }
    return result
  }

  // 0..2^32-1 的 uint，方便派生子种子
  uint32(): number {
    return Math.floor(this.next() * 4294967296)
  }
}

// 由可读字符串派生一个 32-bit seed（FNV-1a）。给玩家友好"种子可输入"用。
export function hashSeed(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

export function randomSeed(): number {
  return Math.floor(Math.random() * 0xffffffff) >>> 0
}
