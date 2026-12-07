// 现成动画片段（Quaternius Universal Animation Library，CC0，见 CREDITS.md）。
//
// public/anim/ual.json 由 scripts/anim/bake.py 烘焙：每个片段 30fps，每帧每根骨骼一个
// 「VRM 标准化骨骼的局部旋转」（规范坐标：面朝 +Z、左手 +X），外加臀部位移和脚踝最低点
// （都按臀高归一）。这里只负责加载、按时间取样、片段之间混合；怎么摆到人身上在 vrm/pose.ts。
// 不读时钟、没有状态：同一个时间取出来的姿势永远一样（逐帧截图、重看都稳定）。
import type { VRMHumanBoneName } from '@pixiv/three-vrm'

export interface ClipPose {
  /** 骨骼顺序同 clipBones()；每根 4 个数 xyzw */
  q: Float32Array
  /** 臀部相对 T-pose 的位移（臀高的倍数，规范坐标） */
  hips: [number, number, number]
  /** 两个脚踝里较低那个，相对 T-pose 脚踝高度（臀高的倍数）：用来把脚落回地面 */
  low: number
}

interface Clip {
  n: number
  q: Int16Array
  h: Int16Array
  f: Int16Array
}
interface Lib {
  fps: number
  bones: VRMHumanBoneName[]
  clips: Map<string, Clip>
}

let lib: Lib | null = null
let loading: Promise<Lib> | null = null

function bytes(b64: string) {
  const s = atob(b64)
  const u = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i)
  return new Int16Array(u.buffer)
}

export function loadClips(): Promise<Lib> {
  loading ??= fetch(`${import.meta.env.BASE_URL}anim/ual.json`)
    .then((r) => r.json())
    .then(
      (j: {
        fps: number
        bones: VRMHumanBoneName[]
        clips: Record<string, { n: number; q: string; h: string; f: string }>
      }) => {
        const clips = new Map<string, Clip>()
        for (const [name, c] of Object.entries(j.clips))
          clips.set(name, { n: c.n, q: bytes(c.q), h: bytes(c.h), f: bytes(c.f) })
        lib = { fps: j.fps, bones: j.bones, clips }
        return lib
      },
    )
  return loading
}

export const clipsReady = () => lib !== null
export const clipBones = () => lib?.bones ?? []
/** 片段时长（秒）；没加载好或没有这个片段返回 0 */
export function clipDuration(name: string) {
  const c = lib?.clips.get(name)
  return c && lib ? (c.n - 1) / lib.fps : 0
}

/**
 * 加一个代码里摆出来的片段（anim/authored.ts）：frames 按库的帧率一帧一个姿势。
 * 库里没有的动作（拉弓、长枪直刺）用这个补，之后和现成片段一样取样、混合。
 */
export function addClip(name: string, frames: readonly ClipPose[]) {
  if (!lib || !frames.length) return
  const B = lib.bones.length
  const q = new Int16Array(frames.length * B * 4)
  const h = new Int16Array(frames.length * 3)
  const f = new Int16Array(frames.length)
  frames.forEach((p, i) => {
    for (let k = 0; k < B * 4; k++) q[i * B * 4 + k] = Math.round(p.q[k] * 32767)
    for (let k = 0; k < 3; k++) h[i * 3 + k] = Math.round(p.hips[k] * 8192)
    f[i] = Math.round(p.low * 8192)
  })
  lib.clips.set(name, { n: frames.length, q, h, f })
}
export const clipFps = () => lib?.fps ?? 30

export function emptyPose(): ClipPose {
  return { q: new Float32Array((lib?.bones.length ?? 0) * 4), hips: [0, 0, 0], low: 0 }
}

/**
 * 取片段 name 在 t 秒的姿势写进 out。loop = 循环播（首尾帧相同），否则停在最后一帧。
 * travel：臀部前后位移（规范 z）保留多少——出招的大跨步在格子战斗里要收着点。
 */
export function sampleClip(out: ClipPose, name: string, t: number, loop = false, travel = 1) {
  const c = lib?.clips.get(name)
  if (!c || !lib) return false
  const B = lib.bones.length
  const last = c.n - 1
  let f = t * lib.fps
  f = loop ? ((f % last) + last) % last : Math.min(last, Math.max(0, f))
  const i0 = Math.floor(f)
  const i1 = Math.min(last, i0 + 1)
  const w = f - i0
  for (let b = 0; b < B; b++) {
    const a = (i0 * B + b) * 4
    const d = (i1 * B + b) * 4
    let x = c.q[a] + (c.q[d] - c.q[a]) * w
    let y = c.q[a + 1] + (c.q[d + 1] - c.q[a + 1]) * w
    let z = c.q[a + 2] + (c.q[d + 2] - c.q[a + 2]) * w
    let s = c.q[a + 3] + (c.q[d + 3] - c.q[a + 3]) * w
    const k = 1 / (Math.hypot(x, y, z, s) || 1)
    x *= k
    y *= k
    z *= k
    s *= k
    out.q.set([x, y, z, s], b * 4)
  }
  const H = 1 / 8192
  const z0 = c.h[2] * H
  for (let k = 0; k < 3; k++)
    out.hips[k] = (c.h[i0 * 3 + k] + (c.h[i1 * 3 + k] - c.h[i0 * 3 + k]) * w) * H
  out.hips[2] = z0 + (out.hips[2] - z0) * travel
  out.low = (c.f[i0] + (c.f[i1] - c.f[i0]) * w) * H
  return true
}

/** out = a 向 b 混 w（0..1）：旋转走最短弧的归一化线性插值 */
export function mixPose(out: ClipPose, a: ClipPose, b: ClipPose, w: number) {
  const n = a.q.length
  for (let i = 0; i < n; i += 4) {
    const dot =
      a.q[i] * b.q[i] + a.q[i + 1] * b.q[i + 1] + a.q[i + 2] * b.q[i + 2] + a.q[i + 3] * b.q[i + 3]
    const s = dot < 0 ? -w : w
    const x = a.q[i] * (1 - w) + b.q[i] * s
    const y = a.q[i + 1] * (1 - w) + b.q[i + 1] * s
    const z = a.q[i + 2] * (1 - w) + b.q[i + 2] * s
    const r = a.q[i + 3] * (1 - w) + b.q[i + 3] * s
    const k = 1 / (Math.hypot(x, y, z, r) || 1)
    out.q[i] = x * k
    out.q[i + 1] = y * k
    out.q[i + 2] = z * k
    out.q[i + 3] = r * k
  }
  for (let k = 0; k < 3; k++) out.hips[k] = a.hips[k] + (b.hips[k] - a.hips[k]) * w
  out.low = a.low + (b.low - a.low) * w
}

/** 一段演出：从 at 秒开始播 clip，fade 秒内从前一段混过来 */
export interface Cue {
  at: number
  clip: string
  loop?: boolean
  fade?: number
  travel?: number
  /** 播放速度（默认 1） */
  rate?: number
}

const tmpA: ClipPose[] = []
/**
 * 按节目单取 t 秒的姿势：当前这段和前面还没混完的几段逐层叠起来。
 * cues 按 at 升序。纯函数（只用模块里的临时缓冲）。
 */
export function sampleCues(out: ClipPose, cues: readonly Cue[], t: number) {
  let i = -1
  for (let k = 0; k < cues.length; k++) if (cues[k].at <= t) i = k
  if (i < 0) i = 0
  // 往前找到一个已经完全混入的段作为底
  let from = i
  while (from > 0 && t - cues[from].at < (cues[from].fade ?? 0.15)) from--
  let buf = tmpA[0]
  if (!buf || buf.q.length !== out.q.length) buf = tmpA[0] = emptyPose()
  let first = true
  for (let k = from; k <= i; k++) {
    const c = cues[k]
    const ok = sampleClip(buf, c.clip, Math.max(0, t - c.at) * (c.rate ?? 1), c.loop, c.travel ?? 1)
    if (!ok) continue
    if (first) {
      out.q.set(buf.q)
      out.hips = [...buf.hips]
      out.low = buf.low
      first = false
    } else {
      const w = Math.min(1, (t - c.at) / (c.fade ?? 0.15))
      mixPose(out, out, buf, w * w * (3 - 2 * w))
    }
  }
  return !first
}
