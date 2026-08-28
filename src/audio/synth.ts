// WebAudio 底座：一个 AudioContext、一条主音量、几个合成原语。
//
// 为什么是合成而不是音频文件：斗士、武器、观众规模都是随机生成的，
// 固定几个采样很快就会听腻，而且要处理授权与体积。合成出来的声音可以**跟着数值变**——
// 同一个"命中"，砍在满血身上和砍在濒死的人身上听起来不一样。
//
// 浏览器要求音频必须由用户手势启动。玩家是点了「开战」才进战斗页的，
// 同一个文档里已经有过手势，所以正常路径下能直接出声；被挡住时静默失败，不报错、不弹窗。

const MUTE_KEY = 'gt.audio.muted'

let ctx: AudioContext | null = null
let master: GainNode | null = null
let muted = readMuted()

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1'
  } catch {
    return false
  }
}

export function isMuted(): boolean {
  return muted
}

export function setMuted(next: boolean): void {
  muted = next
  try {
    localStorage.setItem(MUTE_KEY, next ? '1' : '0')
  } catch {
    // 隐私模式下写不了 —— 本次会话内仍然生效
  }
  if (master && ctx) {
    master.gain.setTargetAtTime(next ? 0 : 1, ctx.currentTime, 0.02)
  }
}

/** 拿到（必要时创建）音频上下文。被浏览器策略挡住时返回 null。 */
export function audio(): { ctx: AudioContext; master: GainNode } | null {
  if (ctx && master) {
    if (ctx.state === 'suspended') void ctx.resume()
    return { ctx, master }
  }
  try {
    const AC =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AC) return null
    ctx = new AC()
    master = ctx.createGain()
    master.gain.value = muted ? 0 : 1
    master.connect(ctx.destination)
    return { ctx, master }
  } catch {
    return null
  }
}

/** 关掉音频上下文。离开战斗页时调用，别让底噪跟着玩家回主页。 */
export function shutdown(): void {
  if (!ctx) return
  try {
    void ctx.close()
  } catch {
    // 已经关了
  }
  ctx = null
  master = null
}

// ============ 合成原语 ============

let noiseBuf: AudioBuffer | null = null

/** 两秒白噪声，循环用。所有"沙沙""哄哄"的声音都从它长出来。 */
export function noise(c: AudioContext): AudioBuffer {
  if (noiseBuf && noiseBuf.sampleRate === c.sampleRate) return noiseBuf
  const len = c.sampleRate * 2
  const buf = c.createBuffer(1, len, c.sampleRate)
  const d = buf.getChannelData(0)
  // 粉噪比白噪更像人群与风，低频多一点
  let b0 = 0
  let b1 = 0
  let b2 = 0
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1
    b0 = 0.99765 * b0 + w * 0.099046
    b1 = 0.963 * b1 + w * 0.2965164
    b2 = 0.57 * b2 + w * 1.0526913
    d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.22
  }
  noiseBuf = buf
  return buf
}

export interface EnvOptions {
  /** 起音秒数 */
  attack?: number
  /** 衰减到 0 的秒数 */
  decay: number
  /** 峰值增益 */
  peak: number
  /** 相对 currentTime 的延迟 */
  at?: number
}

/** 一段"敲一下就衰减"的包络。返回可以往里接东西的 GainNode。 */
export function env(c: AudioContext, dest: AudioNode, o: EnvOptions): GainNode {
  const g = c.createGain()
  const t = c.currentTime + (o.at ?? 0)
  const a = o.attack ?? 0.003
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.peak), t + a)
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + o.decay)
  g.connect(dest)
  return g
}

/** 一个会自己停的振荡器。 */
export function tone(
  c: AudioContext,
  dest: AudioNode,
  o: {
    type?: OscillatorType
    from: number
    to?: number
    dur: number
    at?: number
    detune?: number
  },
): void {
  const osc = c.createOscillator()
  const t = c.currentTime + (o.at ?? 0)
  osc.type = o.type ?? 'sine'
  osc.frequency.setValueAtTime(o.from, t)
  if (o.to !== undefined && o.to !== o.from) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.to), t + o.dur)
  }
  if (o.detune) osc.detune.setValueAtTime(o.detune, t)
  osc.connect(dest)
  osc.start(t)
  osc.stop(t + o.dur + 0.05)
}

/** 一段噪声。band 给了就过带通，用来做金属声/嘘声。 */
export function noiseBurst(
  c: AudioContext,
  dest: AudioNode,
  o: {
    dur: number
    at?: number
    band?: { freq: number; q: number; sweepTo?: number }
    lowpass?: number
  },
): void {
  const src = c.createBufferSource()
  src.buffer = noise(c)
  src.loop = true
  const t = c.currentTime + (o.at ?? 0)
  let node: AudioNode = src
  if (o.band) {
    const bp = c.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(o.band.freq, t)
    bp.Q.value = o.band.q
    if (o.band.sweepTo) {
      bp.frequency.exponentialRampToValueAtTime(Math.max(40, o.band.sweepTo), t + o.dur)
    }
    node.connect(bp)
    node = bp
  }
  if (o.lowpass) {
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = o.lowpass
    node.connect(lp)
    node = lp
  }
  node.connect(dest)
  src.start(t)
  src.stop(t + o.dur + 0.05)
}
