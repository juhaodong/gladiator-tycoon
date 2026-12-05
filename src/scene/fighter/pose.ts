// 斗士的动画 —— 不做骨骼蒙皮，直接算每个关节的角度。
//
// 一帧的姿势 = 武器决定的「架势」
//            + 走路（腿摆、手摆、骨盆起伏）
//            + 当前动作的叠加（出手 / 放箭 / 投掷 / 受击）
//            + 持续状态（失衡摇晃、被击倒、死亡）
//
// 动作曲线沿用 2D 沙场里调好的那几条（蓄力 → 爆发 → 收势），手感一致。
// 这个文件只算数，不读时钟：调用方把进度 t（0~1）传进来，回放和直播就完全一样。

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
      // 投枪举在肩上
      return { ...base, shR: [-0.2, 0, -1.25], elR: -1.6, shL: [-0.5, 0, 0.3], elL: -0.6 }
    case 'Arrow':
      // 弓垂在身侧
      return { ...base, shL: [-0.35, 0, 0.18], elL: -0.35, shR: [-0.15, 0, -0.1], elR: -0.5 }
  }
}

function setArm(arm: Rig['armL'], sh: [number, number, number], el: number): void {
  arm.root.rotation.set(sh[0], sh[1], sh[2], 'XYZ')
  arm.mid.rotation.set(el, 0, 0)
}

/** 把姿势写进模型的关节。每帧调用。 */
export function applyPose(rig: Rig, s: PoseState): void {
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
      // 劈砍：举高 → 斜劈下来，身体跟着拧
      a.shR[0] += -1.3 * Math.max(0, -k) * 5 - 0.4 * k
      a.shR[2] += -0.6 * Math.max(0, -k) * 5 + 0.3 * k
      a.shR[1] += d * 0.5 * k
      a.elR += 0.6 * k
      a.spineY += d * 0.45 * k
      if (two) {
        a.shL[0] += -0.5 * k
        a.shL[1] += d * 0.4 * k
      }
    }
    a.spineX += 0.12 * k
    a.hipL -= 0.15 * k
    a.kneeR += 0.15 * k
  } else if (s.action === 'shoot' && t >= 0 && t <= 1) {
    const k = drawCurve(t)
    const up = clamp01(t * 6) * (t < 0.85 ? 1 : 1 - (t - 0.85) / 0.15)
    // 左臂举弓平伸，右手拉弦到下巴
    a.shL = [-1.5 * up, 0, 0.1]
    a.elL = -0.05
    a.shR = [-1.45 * up, 0.25, -0.1]
    a.elR = -(0.4 + 1.8 * k) * up
    a.spineY = 0.55 * up
    a.headY = -0.5 * up
  } else if (s.action === 'throw' && t >= 0 && t <= 1) {
    const k = strikeCurve(t)
    a.shR = [-2.2 - 0.6 * Math.max(0, -k) * 5 + 1.6 * Math.max(0, k), 0, -0.25]
    a.elR = -1.2 + 1.0 * Math.max(0, k)
    a.spineY += -0.5 * Math.max(0, -k) * 5 + 0.5 * k
    a.spineX += 0.15 * k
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
