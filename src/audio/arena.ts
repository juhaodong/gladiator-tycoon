// 沙场的声音。每一种都由 synth.ts 的原语现搭，不用任何音频文件。
//
// 两层：
//   一次性     出手、命中、格挡、闪避、技能、击倒、死亡、开场号角、终场铜锣
//   持续       看台人声底噪 —— 音量与亮度跟着观众情绪走（0-100），气氛越热越吵
//
// 强度参数（0-1）一路传到合成器里：轻刮和重击不是同一个声音，
// 不是同一个声音音量大小的区别。

import { audio, env, noise, noiseBurst, tone } from './synth'

export type Cue =
  | 'swing' // 挥空 / 起手
  | 'clash' // 兵器交击
  | 'hit' // 命中血肉
  | 'block' // 盾牌格挡
  | 'parry' // 兵器架开：金属对金属，比盾挡更脆更亮
  | 'dodge' // 闪开
  | 'skill' // 技能触发
  | 'stun' // 被击倒
  | 'death' // 阵亡
  | 'horn' // 开场号角
  | 'gong' // 终场
  | 'cheer' // 观众叫好
  | 'roar' // 观众沸腾
  | 'boo' // 观众喝倒彩

/** 各音效的相对音量。想整体调轻重改这里，别去改合成参数。 */
const MIX: Record<Cue, number> = {
  swing: 0.16,
  clash: 0.3,
  hit: 0.42,
  block: 0.28,
  parry: 0.26,
  dodge: 0.14,
  skill: 0.24,
  stun: 0.3,
  death: 0.5,
  horn: 0.34,
  gong: 0.4,
  cheer: 0.22,
  roar: 0.36,
  boo: 0.24,
}

/**
 * 放一个音。`power` 0-1 表示这一下有多重（伤害占目标血量的比例），
 * 影响音高、时长与低频成分 —— 重击更闷更长，轻擦更脆更短。
 */
export function play(cue: Cue, power = 0.5): void {
  const a = audio()
  if (!a) return
  const { ctx: c, master } = a
  const p = Math.max(0, Math.min(1, power))
  const vol = MIX[cue]

  switch (cue) {
    case 'swing': {
      // 布与空气：一段快速下扫的带通噪声
      const g = env(c, master, { decay: 0.16, peak: vol })
      noiseBurst(c, g, { dur: 0.16, band: { freq: 1800, q: 0.8, sweepTo: 500 } })
      break
    }
    case 'clash': {
      // 两片金属：高频带通噪声 + 两个失谐方波做"叮"
      const g = env(c, master, { decay: 0.22, peak: vol })
      noiseBurst(c, g, { dur: 0.09, band: { freq: 3200, q: 1.4, sweepTo: 2200 } })
      const ring = env(c, master, { decay: 0.3, peak: vol * 0.5 })
      tone(c, ring, { type: 'square', from: 2100 + p * 400, dur: 0.3 })
      tone(c, ring, { type: 'square', from: 3130 + p * 500, dur: 0.26, detune: 12 })
      break
    }
    case 'hit': {
      // 钝击：低频下坠 + 一小撮噪声。越重越低越长
      const dur = 0.18 + p * 0.22
      const g = env(c, master, { decay: dur, peak: vol * (0.6 + p * 0.6) })
      tone(c, g, { type: 'sine', from: 190 - p * 60, to: 48, dur })
      const n = env(c, master, { decay: 0.1 + p * 0.1, peak: vol * (0.4 + p * 0.5) })
      noiseBurst(c, n, { dur: 0.12 + p * 0.1, lowpass: 900 - p * 300 })
      if (p > 0.6) {
        // 重击加一记胸腔里的闷响
        const boom = env(c, master, { attack: 0.01, decay: 0.5, peak: vol * 0.5 })
        tone(c, boom, { type: 'sine', from: 70, to: 34, dur: 0.5 })
      }
      break
    }
    case 'block': {
      const g = env(c, master, { decay: 0.26, peak: vol })
      noiseBurst(c, g, { dur: 0.1, band: { freq: 1500, q: 2.2 } })
      const ring = env(c, master, { decay: 0.34, peak: vol * 0.45 })
      tone(c, ring, { type: 'triangle', from: 780, to: 620, dur: 0.34 })
      break
    }
    case 'parry': {
      const g = env(c, master, { decay: 0.12, peak: vol })
      noiseBurst(c, g, { dur: 0.05, band: { freq: 3200, q: 3 } })
      const ring = env(c, master, { decay: 0.5, peak: vol * 0.5 })
      tone(c, ring, { type: 'triangle', from: 1760, to: 1580, dur: 0.5 })
      const ring2 = env(c, master, { decay: 0.4, peak: vol * 0.25 })
      tone(c, ring2, { type: 'sine', from: 2630, to: 2500, dur: 0.4 })
      break
    }
    case 'dodge': {
      const g = env(c, master, { attack: 0.02, decay: 0.2, peak: vol })
      noiseBurst(c, g, { dur: 0.2, band: { freq: 900, q: 0.7, sweepTo: 2400 } })
      break
    }
    case 'skill': {
      // 一串泛音，像铜铃 —— 技能是"高光时刻"，给它一点亮色
      const g = env(c, master, { attack: 0.008, decay: 0.7, peak: vol })
      for (const [f, d] of [
        [880, 0],
        [1320, 0.03],
        [1760, 0.06],
      ] as const) {
        tone(c, g, { type: 'sine', from: f, dur: 0.7 - d, at: d })
      }
      break
    }
    case 'stun': {
      // 木头砸地
      const g = env(c, master, { decay: 0.22, peak: vol })
      tone(c, g, { type: 'triangle', from: 150, to: 60, dur: 0.22 })
      noiseBurst(c, env(c, master, { decay: 0.08, peak: vol * 0.5 }), {
        dur: 0.08,
        lowpass: 600,
      })
      break
    }
    case 'death': {
      // 低音一沉，接一记铜锣的尾巴 —— 有人真的没了
      const g = env(c, master, { attack: 0.01, decay: 0.9, peak: vol })
      tone(c, g, { type: 'sine', from: 110, to: 28, dur: 0.9 })
      const shimmer = env(c, master, { attack: 0.02, decay: 1.4, peak: vol * 0.35 })
      noiseBurst(c, shimmer, { dur: 1.4, band: { freq: 420, q: 0.6, sweepTo: 180 } })
      break
    }
    case 'horn': {
      // 罗马号角：锯齿叠加，慢起音
      const g = env(c, master, { attack: 0.09, decay: 0.9, peak: vol })
      tone(c, g, { type: 'sawtooth', from: 196, dur: 0.9 })
      tone(c, g, { type: 'sawtooth', from: 294, dur: 0.85, detune: -8 })
      tone(c, g, { type: 'sawtooth', from: 392, dur: 0.8, at: 0.12 })
      break
    }
    case 'gong': {
      const g = env(c, master, { attack: 0.01, decay: 2.2, peak: vol })
      noiseBurst(c, g, { dur: 2.2, band: { freq: 620, q: 0.8, sweepTo: 240 } })
      tone(c, g, { type: 'sine', from: 168, to: 82, dur: 2.2 })
      break
    }
    case 'cheer':
    case 'roar':
    case 'boo': {
      // 人群：一大团噪声，形状不同 ——
      // 叫好是短促上扬，沸腾是又长又亮，倒彩是低沉下沉
      const shape =
        cue === 'roar'
          ? { dur: 1.6, freq: 700, sweep: 1200, peak: vol * (0.8 + p * 0.5) }
          : cue === 'cheer'
            ? { dur: 0.9, freq: 600, sweep: 900, peak: vol }
            : { dur: 1.1, freq: 320, sweep: 170, peak: vol }
      const g = env(c, master, {
        attack: cue === 'boo' ? 0.12 : 0.05,
        decay: shape.dur,
        peak: shape.peak,
      })
      noiseBurst(c, g, {
        dur: shape.dur,
        band: { freq: shape.freq, q: 0.6, sweepTo: shape.sweep },
      })
      break
    }
  }
}

/**
 * 看台底噪。一直响着，音量与亮度跟着观众情绪走。
 *
 * 这是把「观众是第三个角色」做成可听见的那一步：死寂时几乎无声，
 * 沸腾时是一片压过兵器声的人浪。
 */
export class CrowdBed {
  private src: AudioBufferSourceNode | null = null
  private gain: GainNode | null = null
  private lp: BiquadFilterNode | null = null

  start(): void {
    if (this.src) return
    const a = audio()
    if (!a) return
    const { ctx: c, master } = a
    const src = c.createBufferSource()
    src.buffer = noise(c) // 与一次性音效共用同一份粉噪缓冲
    src.loop = true
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 400
    const g = c.createGain()
    g.gain.value = 0.0001
    src.connect(lp)
    lp.connect(g)
    g.connect(master)
    src.start()
    this.src = src
    this.gain = g
    this.lp = lp
  }

  /** mood 0-100。平滑过渡，别让气氛条一跳声音就跳。 */
  setMood(mood: number): void {
    const a = audio()
    if (!a || !this.gain || !this.lp) return
    const m = Math.max(0, Math.min(100, mood)) / 100
    const t = a.ctx.currentTime
    // 死寂时几乎听不见，沸腾时明显但仍压在兵器声之下
    this.gain.gain.setTargetAtTime(0.006 + m * m * 0.075, t, 0.6)
    // 越热越亮：人声里的高频成分变多
    this.lp.frequency.setTargetAtTime(300 + m * 1500, t, 0.8)
  }

  stop(): void {
    try {
      this.src?.stop()
    } catch {
      // 已经停了
    }
    this.src = null
    this.gain = null
    this.lp = null
  }
}
