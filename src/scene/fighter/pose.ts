// 斗士的动画 —— 不做骨骼蒙皮，直接算每个关节的角度。
//
// 一帧的姿势 = 武器决定的「架势」
//            + 走路（腿摆、手摆、骨盆起伏）
//            + 当前动作的叠加（出手 / 放箭 / 投掷 / 受击）
//            + 持续状态（失衡摇晃、被击倒、死亡）
//
// 动作曲线沿用 2D 沙场里调好的那几条（蓄力 → 爆发 → 收势），手感一致。
// 这个文件只算数，不读时钟：调用方把进度 t（0~1）传进来，回放和直播就完全一样。

import * as THREE from 'three'

import type { WeaponType } from '../../data/weapons'
import type { Rig } from './rig'

export type ActionKind = 'none' | 'strike' | 'shoot' | 'throw' | 'hit'

export interface PoseState {
  /** 呼吸相位（秒），让站着的人也在动 */
  time: number
  /** 0~1：走路的权重。0 = 站定，1 = 迈步 */
  walk: number
  /** 走路的步相位（弧度），调用方随移动距离推进 */
  stride: number
  action: ActionKind
  /** 当前动作的进度 0~1；超出范围视为没有动作 */
  actionT: number
  /** 挥砍方向 ±1：连续两刀不总往同一边抡 */
  swingDir: number
  /** 受击进度 0~1（和出手可以同时发生） */
  hitT: number
  /** 失衡 0~1：站不稳，摇晃 */
  unsteady: number
  /** 被击倒 0~1：仰面倒地 */
  down: number
  /** 死亡 0~1：倒下并留在沙上 */
  dead: number
  /** 受击泛红 0~1 */
  flash?: number
  /** 淡出 0~1：死者留在沙上，但退到背景里，不和活人抢眼 */
  fade?: number
}

export const IDLE_POSE: PoseState = {
  time: 0,
  walk: 0,
  stride: 0,
  action: 'none',
  actionT: -1,
  swingDir: 1,
  hitT: -1,
  unsteady: 0,
  down: 0,
  dead: 0,
}

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)
const clamp01 = (t: number) => Math.min(1, Math.max(0, t))

/** 近战出手：蓄力（-0.2）→ 爆发前冲（1）→ 慢慢收势（0） */
export function strikeCurve(t: number): number {
  if (t < 0 || t > 1) return 0
  if (t < 0.22) return -0.2 * easeOut(t / 0.22)
  if (t < 0.4) {
    const k = (t - 0.22) / 0.18
    return -0.2 + 1.2 * k * k
  }
  return 1 - easeOut((t - 0.4) / 0.6)
}

/** 放箭：拉弓（0→1 慢）然后松弦一下弹回 */
function drawCurve(t: number): number {
  if (t < 0 || t > 1) return 0
  if (t < 0.55) return easeOut(t / 0.55)
  if (t < 0.62) return 1 - (t - 0.55) / 0.07
  return 0
}

/** 受击：一顿，然后慢慢站回来 */
export function recoilCurve(t: number): number {
  if (t < 0 || t > 1) return 0
  if (t < 0.12) return easeOut(t / 0.12)
  return 1 - easeOut((t - 0.12) / 0.88)
}

interface Angles {
  hipsY: number
  hipsTwist: number
  spineX: number
  spineY: number
  spineZ: number
  headX: number
  headY: number
  shL: [number, number, number]
  shR: [number, number, number]
  elL: number
  elR: number
  hipL: number
  hipR: number
  kneeL: number
  kneeR: number
  /** 双脚开立：髋关节外展 */
  spread: number
  /** 手腕前压：武器尖往前倒 */
  wrL: number
  wrR: number
}

type V3 = [number, number, number]
interface ArmKey {
  sh: V3
  el: number
  wr: number
}

/** 劈砍（短剑、双手剑）的蓄力与命中姿势 */
const SWING: Record<'W' | 'C', ArmKey> = {
  // 剑举过右肩，剑尖朝后
  W: { sh: [-2.75, 0.15, -0.35], el: -1.35, wr: -0.5 },
  // 手臂前伸、略过身体中线，手腕下压 —— 剑尖指向对手胸口
  C: { sh: [-1.4, -0.3, 0.12], el: -0.15, wr: 0.75 },
}

/** 投掷：手拉到脑后 → 甩臂出手 */
const THROW: Record<'W' | 'C', ArmKey> = {
  W: { sh: [-2.75, 0.3, -0.6], el: -2.3, wr: 0.1 },
  // 手腕反压，抵消前臂的翻转 —— 出手前枪身一直平指前方
  C: { sh: [-2.0, -0.2, -0.1], el: -0.35, wr: -2.5 },
}

/** 盾后突刺：收肘 → 直臂捅出 */
const STAB: Record<'W' | 'C', ArmKey> = {
  W: { sh: [0.3, 0, -0.3], el: -1.95, wr: 0.3 },
  C: { sh: [-1.5, 0.1, -0.05], el: -0.05, wr: 0.85 },
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** 出手的三段：0~22% 蓄力（G→W），22~40% 爆发（W→C，越来越快），40~100% 收势（C→G） */
function strikePhase(t: number): ['G' | 'W' | 'C', 'G' | 'W' | 'C', number] {
  if (t < 0.22) return ['G', 'W', easeOut(t / 0.22)]
  if (t < 0.4) {
    const k = (t - 0.22) / 0.18
    return ['W', 'C', k * k]
  }
  return ['C', 'G', easeOut((t - 0.4) / 0.6)]
}

/** 每种武器的架势（站定时的姿势） */
function stance(w: WeaponType): Angles {
  const base: Angles = {
    hipsY: 0,
    hipsTwist: 0,
    spineX: 0.06,
    spineY: 0,
    spineZ: 0,
    headX: -0.04,
    headY: 0,
    shL: [-0.3, 0, 0.12],
    shR: [-0.4, 0, -0.12],
    elL: -0.9,
    elR: -0.9,
    hipL: -0.18,
    hipR: 0.12,
    kneeL: 0.3,
    kneeR: 0.22,
    spread: 0.1,
    wrL: 0,
    wrR: 0,
  }
  switch (w) {
    case 'BareHand':
      // 拳击架：双拳在下巴前
      return {
        ...base,
        shL: [-0.65, 0, 0.32],
        shR: [-0.55, 0, -0.32],
        elL: -1.9,
        elR: -1.9,
        spineX: 0.12,
      }
    case 'Single':
      return { ...base, shR: [-0.55, 0, -0.18], elR: -0.75, shL: [-0.45, 0, 0.3], elL: -1.2 }
    case 'Double':
      // 双手握剑，剑斜指向前上
      return {
        ...base,
        shR: [-0.75, 0, -0.32],
        elR: -0.9,
        shL: [-0.85, 0, 0.62],
        elL: -1.15,
        spineY: -0.2,
      }
    case 'Shield':
      // 左臂横盾在身前，右手短剑藏在盾后
      return {
        ...base,
        shL: [-0.45, 0.25, 0.1],
        elL: -1.05,
        shR: [-0.45, 0, -0.22],
        elR: -0.65,
        spineX: 0.1,
      }
    case 'Long':
      // 长枪平端在腰间
      return {
        ...base,
        shR: [-0.25, 0, -0.2],
        elR: -1.25,
        shL: [-0.85, 0, 0.45],
        elL: -0.5,
        spineY: -0.25,
      }
    case 'Spire':
      // 投枪举过肩，手在耳边，枪尖朝前
      return {
        ...base,
        shR: [-2.45, 0.1, -0.45],
        elR: -2.0,
        wrR: -0.3,
        shL: [-0.6, 0, 0.3],
        elL: -0.6,
      }
    case 'Arrow':
      // 弓垂在身侧
      return { ...base, shL: [-0.35, 0, 0.18], elL: -0.35, shR: [-0.15, 0, -0.1], elR: -0.5 }
  }
}

function setArm(arm: Rig['armL'], sh: [number, number, number], el: number): void {
  arm.root.rotation.set(sh[0], sh[1], sh[2], 'XYZ')
  arm.mid.rotation.set(el, 0, 0)
}

const FLASH = new THREE.Color('#ff2a10')
const BLACK = new THREE.Color(0, 0, 0)

/** 受击泛红、死者淡出 —— 改的是这个斗士独占的材质，值没变就不碰 */
function applyTint(rig: Rig, flash: number, fade: number): void {
  if (rig.tint.flash !== flash) {
    for (const m of rig.materials) {
      m.emissive.copy(BLACK).lerp(FLASH, flash)
      m.emissiveIntensity = flash * 0.55
    }
    rig.tint.flash = flash
  }
  if (rig.tint.fade !== fade) {
    for (const m of rig.materials) {
      m.transparent = fade > 0
      m.opacity = 1 - fade
      m.depthWrite = fade === 0
    }
    rig.tint.fade = fade
  }
}

/** 把姿势写进模型的关节。每帧调用。 */
export function applyPose(rig: Rig, s: PoseState): void {
  applyTint(rig, s.flash ?? 0, s.fade ?? 0)
  const a = stance(rig.weapon)

  // ── 呼吸：极轻的胸口起伏 ──
  const breath = Math.sin(s.time * 2.6)
  a.spineX += breath * 0.012
  a.shL[2] += breath * 0.02
  a.shR[2] -= breath * 0.02

  // ── 走路 ──
  if (s.walk > 0) {
    const w = s.walk
    const sw = Math.sin(s.stride)
    a.hipL += -sw * 0.55 * w
    a.hipR += sw * 0.55 * w
    a.kneeL += Math.max(0, Math.cos(s.stride)) * 0.7 * w
    a.kneeR += Math.max(0, -Math.cos(s.stride)) * 0.7 * w
    a.hipsY += Math.abs(Math.cos(s.stride)) * 0.03 * w
    a.hipsTwist += sw * 0.08 * w
    // 手摆得比腿小，拿着武器的手几乎不摆
    a.shL[0] += sw * 0.25 * w
    a.shR[0] -= sw * 0.12 * w
    a.spineX += 0.06 * w
  }

  // ── 动作 ──
  const t = s.actionT
  /** 手里的武器是否可见（投枪出手后为空手） */
  let held = true
  if (s.action === 'strike' && t >= 0 && t <= 1) {
    const k = strikeCurve(t)
    const d = s.swingDir
    const two = rig.weapon === 'Double' || rig.weapon === 'Long'
    if (rig.weapon === 'Long') {
      // 长枪是捅：双臂一起往前送
      a.shR[0] -= 0.6 * k
      a.elR += 0.9 * k
      a.shL[0] -= 0.3 * k
      a.elL += 0.4 * k
      a.spineX += 0.18 * k
    } else if (rig.weapon === 'BareHand') {
      // 直拳：左右交替
      const arm = d > 0 ? 'R' : 'L'
      if (arm === 'R') {
        a.shR[0] -= 0.9 * k
        a.elR += 1.6 * k
      } else {
        a.shL[0] -= 0.9 * k
        a.elL += 1.6 * k
      }
      a.spineY += -d * 0.35 * k
    } else {
      // 剑：关键帧插值 —— 架势 → 蓄力 → 命中 → 收回
      const keys = rig.weapon === 'Shield' ? STAB : SWING
      const [from, to, u] = strikePhase(t)
      const pick = (p: 'G' | 'W' | 'C'): ArmKey =>
        p === 'G' ? { sh: a.shR, el: a.elR, wr: a.wrR } : keys[p]
      const A = pick(from)
      const B = pick(to)
      // 反手那一刀：命中时手臂往另一边带
      const side = (p: 'G' | 'W' | 'C') => (p === 'C' ? d : p === 'W' ? -d * 0.3 : 0)
      a.shR = [
        lerp(A.sh[0], B.sh[0], u),
        lerp(A.sh[1], B.sh[1], u) + lerp(side(from), side(to), u) * 0.35,
        lerp(A.sh[2], B.sh[2], u),
      ]
      a.elR = lerp(A.el, B.el, u)
      a.wrR = lerp(A.wr, B.wr, u)
      // 身体拧：蓄力时往后拧，命中时转回来压向对手
      const twist = (p: 'G' | 'W' | 'C') => (p === 'W' ? -0.45 : p === 'C' ? 0.35 : 0)
      a.spineY += lerp(twist(from), twist(to), u)
      if (two) {
        // 双手剑：左手跟着右手走，握在剑柄下端
        a.shL = [a.shR[0] + 0.1, -a.shR[1] * 0.5, 0.62]
        a.elL = a.elR - 0.25
      }
    }
    a.spineX += 0.12 * k
    a.hipL -= 0.15 * k
    a.kneeR += 0.15 * k
  } else if (s.action === 'shoot' && t >= 0 && t <= 1) {
    const k = drawCurve(t)
    const up = clamp01(t * 6) * (t < 0.85 ? 1 : 1 - (t - 0.85) / 0.15)
    // 左臂举弓平伸，右手拉弦到下巴
    // 侧身开弓：上身拧过去让左肩对着目标，手臂再拧回来指向前方
    a.shL = [-1.5 * up, -0.55 * up, 0.1]
    a.elL = -0.05
    a.shR = [-1.45 * up, -0.3 * up, -0.1]
    a.elR = -(0.4 + 1.8 * k) * up
    a.spineY = 0.55 * up
    a.headY = -0.5 * up
  } else if (s.action === 'throw' && t >= 0 && t <= 1) {
    // 投掷：往后拉满 → 甩臂。出手那一刻起手里就空了，枪在天上（飞行由沙场特效画），
    // 收势到最后才从背后的枪袋里摸出下一支
    const [from, to, u] = strikePhase(t)
    const pick = (p: 'G' | 'W' | 'C'): ArmKey =>
      p === 'G' ? { sh: a.shR, el: a.elR, wr: a.wrR } : THROW[p]
    const A = pick(from)
    const B = pick(to)
    a.shR = [lerp(A.sh[0], B.sh[0], u), lerp(A.sh[1], B.sh[1], u), lerp(A.sh[2], B.sh[2], u)]
    a.elR = lerp(A.el, B.el, u)
    a.wrR = lerp(A.wr, B.wr, u)
    const lean = (p: 'G' | 'W' | 'C') => (p === 'W' ? -0.2 : p === 'C' ? 0.3 : 0)
    const twist = (p: 'G' | 'W' | 'C') => (p === 'W' ? -0.5 : p === 'C' ? 0.4 : 0)
    a.spineX += lerp(lean(from), lean(to), u)
    a.spineY += lerp(twist(from), twist(to), u)
    a.shL[0] += lerp(0, -0.8, from === 'G' ? u : to === 'G' ? 1 - u : 1)
    held = t < 0.36 || t > 0.9
  }

  // ── 受击：上身后仰，头一甩 ──
  const r = recoilCurve(s.hitT)
  if (r > 0) {
    a.spineX -= 0.45 * r
    a.headX -= 0.35 * r
    a.shL[2] += 0.4 * r
    a.shR[2] -= 0.4 * r
    a.kneeL += 0.2 * r
    a.kneeR += 0.2 * r
  }

  // ── 失衡：前后左右晃 ──
  if (s.unsteady > 0) {
    a.spineZ += Math.sin(s.time * 5.3) * 0.16 * s.unsteady
    a.spineX += Math.sin(s.time * 3.7) * 0.08 * s.unsteady
    a.headX += 0.2 * s.unsteady
  }

  // ── 写关节 ──
  rig.hips.position.y = rig.hipsY + a.hipsY - Math.max(a.kneeL, a.kneeR) * 0.03
  rig.hips.rotation.set(0, a.hipsTwist, 0)
  rig.spine.rotation.set(a.spineX, a.spineY, a.spineZ, 'YXZ')
  rig.head.rotation.set(a.headX, a.headY - a.spineY * 0.6, -a.spineZ * 0.5, 'YXZ')
  setArm(rig.armL, a.shL, a.elL)
  setArm(rig.armR, a.shR, a.elR)
  if (rig.held) rig.held.visible = held
  rig.armL.end.rotation.set(a.wrL, 0, 0)
  rig.armR.end.rotation.set(a.wrR, 0, 0)
  rig.legL.root.rotation.set(a.hipL, 0, a.spread)
  rig.legR.root.rotation.set(a.hipR, 0, -a.spread)
  rig.legL.mid.rotation.set(a.kneeL, 0, 0)
  rig.legR.mid.rotation.set(a.kneeR, 0, 0)
  // 脚掌保持贴地
  rig.legL.end.rotation.set(-(a.hipL + a.kneeL), 0, 0)
  rig.legR.end.rotation.set(-(a.hipR + a.kneeR), 0, 0)

  // ── 倒地：整个人绕脚底向后躺下（击倒）/ 向侧后倒（死亡） ──
  const fall = Math.max(easeOut(clamp01(s.down)), easeOut(clamp01(s.dead)))
  if (fall > 0) {
    const side = s.dead > s.down ? 0.35 : 0
    rig.body.rotation.set((-Math.PI / 2) * 0.96 * fall, 0, side * fall)
    // 躺下时身体中心往后挪，让人躺在原来那一格里而不是倒出格子
    rig.body.position.set(0, 0.12 * fall, 0.8 * fall)
    rig.legL.root.rotation.x = a.hipL * (1 - fall) - 0.15 * fall
    rig.legR.root.rotation.x = a.hipR * (1 - fall) + 0.1 * fall
    rig.legL.mid.rotation.x = a.kneeL * (1 - fall) + 0.25 * fall
    rig.legR.mid.rotation.x = a.kneeR * (1 - fall) + 0.05 * fall
    rig.armL.root.rotation.set(
      -0.2 * fall + a.shL[0] * (1 - fall),
      0,
      0.9 * fall + a.shL[2] * (1 - fall),
    )
    rig.armR.root.rotation.set(
      -0.2 * fall + a.shR[0] * (1 - fall),
      0,
      -0.9 * fall + a.shR[2] * (1 - fall),
    )
    rig.armL.mid.rotation.x = a.elL * (1 - fall) - 0.2 * fall
    rig.armR.mid.rotation.x = a.elR * (1 - fall) - 0.2 * fall
  } else {
    rig.body.rotation.set(0, 0, 0)
    rig.body.position.set(0, 0, 0)
  }
}
