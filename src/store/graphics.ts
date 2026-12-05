import { create } from 'zustand'

// 画面设置是"这台设备的偏好"，和语言一样存 localStorage，不进存档。
//   renderer  3d = 新的 3D 沙场；2d = 原来的 canvas，低端机 / WebGL 不可用时的退路
//   quality   high = 阴影 + 高分辨率；low = 手机默认，关软阴影、限制像素比

export type Renderer = '3d' | '2d'
export type Quality = 'high' | 'low'

const KEY = 'gladiator-tycoon.graphics'

interface Stored {
  renderer?: Renderer
  quality?: Quality
}

function readStored(): Stored {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Stored
  } catch {
    return {}
  }
}

function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'))
  } catch {
    return false
  }
}

/** 手机、触屏、内存小的机器默认低画质 */
export function detectQuality(): Quality {
  if (typeof window === 'undefined') return 'low'
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false
  const nav = navigator as Navigator & { deviceMemory?: number }
  const weak = (nav.deviceMemory ?? 8) <= 4 || (nav.hardwareConcurrency ?? 8) <= 4
  return coarse || weak ? 'low' : 'high'
}

interface GraphicsState {
  renderer: Renderer
  quality: Quality
  /** 这台设备能不能跑 WebGL —— 不能就强制 2D，开关也不给 */
  webgl: boolean
  setRenderer(r: Renderer): void
  setQuality(q: Quality): void
}

export const useGraphicsStore = create<GraphicsState>((set, get) => {
  const stored = readStored()
  const webgl = typeof document !== 'undefined' && webglAvailable()
  const persist = () => {
    try {
      const { renderer, quality } = get()
      localStorage.setItem(KEY, JSON.stringify({ renderer, quality }))
    } catch {
      // 隐私模式 —— 本次会话内仍然生效
    }
  }
  return {
    renderer: webgl ? (stored.renderer ?? '3d') : '2d',
    quality: stored.quality ?? detectQuality(),
    webgl,
    setRenderer(renderer) {
      set({ renderer: get().webgl ? renderer : '2d' })
      persist()
    },
    setQuality(quality) {
      set({ quality })
      persist()
    },
  }
})
