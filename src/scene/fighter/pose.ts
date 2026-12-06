// 斗士的动画 —— 不做骨骼蒙皮，直接算每个关节的角度。
//
// 一帧的姿势由下往上叠：
//   1. 架势      每种武器一套站法（拳手弹跳、盾手缩在盾后、枪手压低重心……）
//   2. 待机的「活气」 呼吸、重心左右换、东张西望、武器尖小幅画圈；
//                幅度和快慢由个人的「精神头」决定 —— 蛮族站不住，东方人稳如山
//   3. 走路      腿用两段式 IK 踩在地上，骨盆起伏、手臂摆动
//   4. 出手      每种武器一套关键帧：架势 → 蓄力 → 命中 → 过冲 → 收回。
//                蓄力要夸张、命中前最快、命中后顿一下（hit-stop），整个人扑出去
//   5. 受击 / 失衡 / 击倒 / 死亡
//   6. 次级动作  盔缨、披风、长发用弹簧跟着甩
//
// 1~5 是纯函数：同样的 PoseState 永远摆出同样的关节角度（回放与直播一致）。
// 6 是唯一带状态的部分，只影响装饰件，不影响任何可读信息。

import * as THREE from 'three'

import type { WeaponType } from '../../data/weapons'
import type { Rig } from './rig'

export type ActionKind = 'none' | 'strike' | 'shoot' | 'throw' | 'hit'

export interface PoseState {
  /** 时钟（秒）：驱动呼吸、弹跳这些不停的小动作 */
  time: number
  /** 0~1：走路的权重。0 = 站定，1 = 迈步 */
  walk: number
  /** 走路的步相位（弧度），调用方随移动距离推进 */
  stride: number
  action: ActionKind
  /** 当前动作的进度 0~1；超出范围视为没有动作 */
  actionT: number
  /** 挥砍方向 ±1：连续两下不总往同一边抡；拳手用它决定出左拳还是右拳 */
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
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const clamp01 = (t: number) => Math.min(1, Math.max(0, t))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** 受击：一顿，然后慢慢站回来（略带回弹） */
function recoilCurve(t: number): number {
  if (t < 0 || t > 1) return 0
  if (t < 0.1) return easeOut(t / 0.1)
  const k = (t - 0.1) / 0.9
  return (1 - easeOut(k)) * (1 + 0.25 * Math.sin(k * Math.PI * 2.5))
}

type V3 = [number, number, number]

/** 一帧里所有可动的量 */
interface Angles {
  spineX: number
  spineY: number
  spineZ: number
  headX: number
  headY: number
  headZ: number
  shL: V3
  shR: V3
  elL: number
  elR: number
  wrL: number
  wrR: number
  /** 骨盆下沉（米）：蹲得越低越有架势 */
  drop: number
  /** 骨盆前后（米）：扑出去 / 被打退 */
  lunge: number
  /** 骨盆左右（米）：重心换脚 */
  shift: number
  /** 骨盆侧倾 / 拧 */
  hipsRoll: number
  hipsTwist: number
  /** 左脚、右脚相对骨盆的前后位置（米） */
  footL: number
  footR: number
  /** 抬脚高度（米） */
  liftL: number
  liftR: number
  spread: number
}

/** 每种武器的架势 + 待机的性格 */
interface Style {
  base: Partial<Angles>
  /** 待机弹跳幅度（米）与频率（Hz） */
  bounce: number
  bounceHz: number
  /** 东张西望的幅度（弧度） */
  look: number
  /** 武器尖画圈的幅度 */
  twirl: number
}

const STYLE: Record<WeaponType, Style> = {
  // 拳手：踮着脚弹，双拳护在下巴前，肩膀一耸一耸
  BareHand: {
    base: {
      // 拳在胸前、不挡脸；下巴内收、肩耸
      // 两只大拳套架在身体两侧、下巴前方：正面剪影里是两团圆，不和躯干糊在一起
      shL: [-0.85, 0.2, -0.3],
      shR: [-0.75, -0.2, 0.3],
      elL: -1.9,
      elR: -2.0,
      spineX: 0.2,
      headX: -0.02,
      drop: 0.09,
      footL: 0.18,
      footR: -0.14,
    },
    bounce: 0.035,
    bounceHz: 2.6,
    look: 0.15,
    twirl: 0.12,
  },
  // 短剑：轻快，剑尖指着对手画小圈，空手在前探距离
  Single: {
    base: {
      shR: [-0.75, 0, -0.22],
      elR: -0.7,
      wrR: 0.25,
      shL: [-0.7, 0, 0.35],
      elL: -1.1,
      spineX: 0.14,
      spineY: -0.15,
      drop: 0.1,
      footL: 0.2,
      footR: -0.16,
    },
    bounce: 0.02,
    bounceHz: 1.6,
    look: 0.25,
    twirl: 0.22,
  },
  // 双手剑：剑高举过肩（上段），重，喘气大，脚下扎实
  Double: {
    base: {
      // 大剑扛在右肩上：手在胸前，剑身斜靠肩后
      shR: [-0.7, 0.2, -0.1],
      elR: -2.0,
      wrR: -0.4,
      shL: [-0.25, 0, 0.22],
      elL: -0.6,
      spineX: 0.08,
      spineY: -0.3,
      drop: 0.12,
      footL: 0.22,
      footR: -0.2,
      spread: 0.16,
    },
    bounce: 0.012,
    bounceHz: 0.9,
    look: 0.2,
    twirl: 0.06,
  },
  // 盾手：缩成一团躲在盾后，只露半个头，剑在盾边上蓄着
  Shield: {
    base: {
      shL: [-0.5, 0.3, 0.1],
      elL: -1.05,
      shR: [-0.35, 0, -0.35],
      elR: -1.1,
      wrR: 0.35,
      spineX: 0.28,
      headX: -0.15,
      drop: 0.16,
      footL: 0.22,
      footR: -0.2,
      spread: 0.16,
    },
    bounce: 0.008,
    bounceHz: 1.1,
    look: 0.12,
    twirl: 0.05,
  },
  // 长枪：低而宽的弓步，枪尖平指，时不时虚点一下
  Long: {
    base: {
      // 哨兵：枪竖在身侧，比头高出一截
      shR: [-0.15, 0, -0.25],
      elR: -1.45,
      wrR: -1.4,
      shL: [-0.25, 0, 0.25],
      elL: -0.4,
      spineX: 0.08,
      spineY: -0.2,
      drop: 0.15,
      footL: 0.28,
      footR: -0.24,
      spread: 0.18,
    },
    bounce: 0.01,
    bounceHz: 1.2,
    look: 0.1,
    twirl: 0.1,
  },
  // 投枪：枪举在耳边，左手指着目标瞄，重心在后脚
  Spire: {
    base: {
      // 投枪垂在身侧、枪尖朝前上：不举在耳边挡脸
      shR: [-0.2, 0, -0.25],
      elR: -0.5,
      wrR: 1.5,
      shL: [-0.5, -0.2, 0.3],
      elL: -0.8,
      spineX: 0.02,
      spineY: -0.3,
      drop: 0.08,
      footL: 0.22,
      footR: -0.18,
    },
    bounce: 0.015,
    bounceHz: 1.4,
    look: 0.12,
    twirl: 0.05,
  },
  // 弓手：半侧身，持弓的左臂往外下方伸直，整张弓落在身体轮廓外面（剪影里看得到弓和弦）；
  // 右手垂在腰间箭囊旁
  Arrow: {
    base: {
      shL: [-1.465, -0.399, -1.304],
      elL: -0.05,
      shR: [0.15, 0, 0.12],
      elR: -0.45,
      spineX: 0.04,
      spineY: 0.2,
      drop: 0.06,
      footL: 0.16,
      footR: -0.14,
    },
    bounce: 0.006,
    bounceHz: 0.8,
    look: 0.45,
    twirl: 0,
  },
}

function stance(w: WeaponType): Angles {
  const a: Angles = {
    spineX: 0.08,
    spineY: 0,
    spineZ: 0,
    headX: 0,
    headY: 0,
    headZ: 0,
    shL: [-0.3, 0, 0.15],
    shR: [-0.4, 0, -0.15],
    elL: -0.9,
    elR: -0.9,
    wrL: 0,
    wrR: 0,
    drop: 0.06,
    lunge: 0,
    shift: 0,
    hipsRoll: 0,
    hipsTwist: 0,
    footL: 0.15,
    footR: -0.12,
    liftL: 0,
    liftR: 0,
    spread: 0.12,
  }
  const b = STYLE[w].base
  return {
    ...a,
    ...b,
    shL: [...(b.shL ?? a.shL)] as V3,
    shR: [...(b.shR ?? a.shR)] as V3,
  }
}

// ── 出手的关键帧 ──────────────────────────────────────────────
//
// 手臂角度是绝对值（覆盖架势），身体（spine / lunge / drop / 脚步）是叠加量。
// G = 架势本身；W 蓄力；C 命中；O 过冲（命中后多走的那一截）

interface Key {
  shR?: V3
  elR?: number
  wrR?: number
  shL?: V3
  elL?: number
  wrL?: number
  spineX?: number
  spineY?: number
  spineZ?: number
  headX?: number
  lunge?: number
  drop?: number
  /** 前脚往前跨（米） */
  step?: number
}

type Phase = 'G' | 'W' | 'C' | 'O'

interface Moves {
  W: Key
  C: Key
  O: Key
}

/** 短剑：举过右肩 → 斜劈到对手胸口 → 劈过身体中线；空手往后甩保持平衡 */
const SLASH: Moves = {
  W: {
    shR: [-2.85, 0.35, -0.55],
    elR: -1.45,
    wrR: -0.6,
    shL: [-1.0, 0, 0.55],
    elL: -0.9,
    spineY: -0.65,
    spineX: -0.12,
    lunge: -0.08,
    drop: 0.04,
  },
  C: {
    shR: [-1.3, -0.5, 0.2],
    elR: -0.1,
    wrR: 0.35,
    shL: [-0.05, 0, 0.75],
    elL: -0.5,
    spineY: 0.45,
    spineX: 0.28,
    lunge: 0.32,
    drop: 0.07,
    step: 0.3,
  },
  O: {
    shR: [-0.65, -0.85, 0.35],
    elR: -0.3,
    wrR: 0.55,
    shL: [0.15, 0, 0.8],
    elL: -0.45,
    spineY: 0.7,
    spineX: 0.34,
    lunge: 0.36,
    drop: 0.09,
    step: 0.32,
  },
}

/** 双手剑：整个人往后弓 → 全身砸下去 → 剑尖几乎戳到沙里 */
const CLEAVE: Moves = {
  // 剑举过右肩、剑尖朝天朝后；左手握在右手下面的柄上（左右手的角度是解出来的，
  // 保证两只手真的握在同一根柄上，而不是左臂横在脸前）
  W: {
    shR: [-2.3, -0.2, -0.3],
    elR: -1.05,
    wrR: 0.9,
    shL: [-2.55, 0, 0.8],
    elL: 0,
    spineX: -0.3,
    spineY: -0.25,
    headX: -0.15,
    lunge: -0.1,
    drop: -0.05,
  },
  C: {
    shR: [-1.8, 0.6, -0.2],
    elR: 0,
    wrR: 0.75,
    shL: [-1.8, 0, 0.8],
    elL: 0,
    spineX: 0.5,
    spineY: 0.1,
    headX: 0.1,
    lunge: 0.38,
    drop: 0.12,
    step: 0.38,
  },
  O: {
    shR: [-0.9, 0.6, -0.5],
    elR: 0,
    wrR: 0.45,
    shL: [-0.6, -0.4, 0.8],
    elL: -0.15,
    spineX: 0.62,
    spineY: 0.12,
    headX: 0.15,
    lunge: 0.42,
    drop: 0.15,
    step: 0.4,
  },
}

/** 盾手：剑收到腰后 → 盾往前一顶的同时从盾侧直捅出去 */
const SHIELD_STAB: Moves = {
  W: {
    shR: [0.4, 0, -0.35],
    elR: -2.05,
    wrR: 0.35,
    shL: [-0.35, 0.3, 0.1],
    elL: -1.3,
    spineY: -0.35,
    spineX: 0.2,
    lunge: -0.06,
    drop: 0.03,
  },
  C: {
    shR: [-1.55, 0.15, -0.05],
    elR: -0.05,
    wrR: 0.9,
    shL: [-1.05, 0.35, 0.1],
    elL: -0.55,
    spineY: 0.4,
    spineX: 0.3,
    lunge: 0.4,
    drop: 0.05,
    step: 0.35,
  },
  O: {
    shR: [-1.6, 0.2, -0.05],
    elR: -0.02,
    wrR: 0.95,
    shL: [-1.1, 0.35, 0.1],
    elL: -0.5,
    spineY: 0.45,
    spineX: 0.32,
    lunge: 0.45,
    drop: 0.06,
    step: 0.38,
  },
}

/** 长枪：枪往后一收 → 弓步捅出，两手把枪送到最远 */
const THRUST: Moves = {
  W: {
    shR: [0.3, 0, -0.2],
    elR: -1.75,
    shL: [-0.45, 0, 0.45],
    elL: -0.95,
    spineY: -0.55,
    spineX: 0.05,
    lunge: -0.14,
    drop: 0.02,
  },
  C: {
    shR: [-1.45, 0, -0.1],
    elR: -0.25,
    shL: [-1.65, 0, 0.3],
    elL: -0.05,
    spineY: 0.15,
    spineX: 0.32,
    lunge: 0.52,
    drop: 0.08,
    step: 0.5,
  },
  O: {
    shR: [-1.55, 0, -0.1],
    elR: -0.15,
    shL: [-1.7, 0, 0.28],
    elL: -0.02,
    spineY: 0.2,
    spineX: 0.36,
    lunge: 0.58,
    drop: 0.1,
    step: 0.52,
  },
}

/** 右直拳（左拳出时镜像） */
const PUNCH: Moves = {
  W: { shR: [-0.35, 0.05, -0.55], elR: -2.35, spineY: -0.4, lunge: -0.05, drop: 0.03 },
  C: {
    shR: [-1.55, -0.3, -0.05],
    elR: -0.05,
    spineY: 0.55,
    spineX: 0.1,
    lunge: 0.3,
    step: 0.28,
  },
  O: {
    shR: [-1.6, -0.35, -0.05],
    elR: -0.02,
    spineY: 0.62,
    spineX: 0.12,
    lunge: 0.32,
    step: 0.3,
  },
}

/** 投掷：拉满弓步往后仰 → 甩臂出手，左手从指向目标甩到身后 */
const THROW: Moves = {
  W: {
    shR: [-2.8, 0.35, -0.65],
    elR: -2.35,
    wrR: 1.0,
    shL: [-1.5, -0.2, 0.2],
    elL: -0.05,
    spineX: -0.3,
    spineY: -0.7,
    lunge: -0.14,
    drop: 0.04,
  },
  C: {
    // 手腕反压，抵消前臂的翻转 —— 出手前枪身一直平指前方
    shR: [-2.0, -0.2, -0.1],
    elR: -0.35,
    wrR: -2.5,
    shL: [0.2, 0, 0.5],
    elL: -0.6,
    spineX: 0.4,
    spineY: 0.5,
    lunge: 0.3,
    drop: 0.08,
    step: 0.4,
  },
  O: {
    shR: [-1.2, -0.6, 0.1],
    elR: -0.2,
    wrR: -1.2,
    shL: [0.35, 0, 0.55],
    elL: -0.5,
    spineX: 0.48,
    spineY: 0.65,
    lunge: 0.34,
    drop: 0.1,
    step: 0.42,
  },
}

const MOVES: Partial<Record<WeaponType, Moves>> = {
  Single: SLASH,
  Double: CLEAVE,
  Shield: SHIELD_STAB,
  Long: THRUST,
  BareHand: PUNCH,
  Spire: THROW,
}

/**
 * 出手的节奏：
 *   0   ~ 30%  蓄力（G→W，慢进慢出 —— 让人看清楚他要干什么）
 *   30% ~ 40%  爆发（W→C，越来越快）
 *   40% ~ 48%  命中顿住，只多走一点（C→O）
 *   48% ~ 100% 收回架势（O→G）
 */
function strikePhase(t: number): [Phase, Phase, number] {
  if (t < 0.3) return ['G', 'W', easeInOut(t / 0.3)]
  if (t < 0.4) {
    const k = (t - 0.3) / 0.1
    return ['W', 'C', k * k * k]
  }
  if (t < 0.48) return ['C', 'O', easeOut((t - 0.4) / 0.08)]
  return ['O', 'G', easeInOut((t - 0.48) / 0.52)]
}

/** 左右镜像一个关键帧（拳手出左拳） */
function mirror(k: Key): Key {
  const flip = (v?: V3): V3 | undefined => (v ? [v[0], -v[1], -v[2]] : undefined)
  return {
    ...k,
    shL: flip(k.shR),
    elL: k.elR,
    wrL: k.wrR,
    shR: flip(k.shL),
    elR: k.elL,
    wrR: k.wrL,
    spineY: k.spineY === undefined ? undefined : -k.spineY,
  }
}

const EXAG = 1.2

/** 按关键帧把出手叠到姿势上 */
function applyMove(a: Angles, moves: Moves, t: number, mirrored: boolean): void {
  const g = {
    shL: [...a.shL] as V3,
    shR: [...a.shR] as V3,
    elL: a.elL,
    elR: a.elR,
    wrL: a.wrL,
    wrR: a.wrR,
  }
  const keyOf = (p: Phase): Key => {
    if (p === 'G') return {}
    return mirrored ? mirror(moves[p]) : moves[p]
  }
  const [from, to, u] = strikePhase(t)
  const A = keyOf(from)
  const B = keyOf(to)
  const arm = (k: Key, side: 'L' | 'R'): [V3, number, number] =>
    side === 'L'
      ? [k.shL ?? g.shL, k.elL ?? g.elL, k.wrL ?? g.wrL]
      : [k.shR ?? g.shR, k.elR ?? g.elR, k.wrR ?? g.wrR]
  for (const side of ['L', 'R'] as const) {
    const [sa, ea, wa] = arm(A, side)
    const [sb, eb, wb] = arm(B, side)
    const sh: V3 = [lerp(sa[0], sb[0], u), lerp(sa[1], sb[1], u), lerp(sa[2], sb[2], u)]
    if (side === 'L') {
      a.shL = sh
      a.elL = lerp(ea, eb, u)
      a.wrL = lerp(wa, wb, u)
    } else {
      a.shR = sh
      a.elR = lerp(ea, eb, u)
      a.wrR = lerp(wa, wb, u)
    }
  }
  // 身体的动作统一放大一点：战场镜头是远景，小幅度的扭身在手机上根本看不出来
  const add = (f: 'spineX' | 'spineY' | 'spineZ' | 'headX' | 'lunge' | 'drop' | 'step') =>
    lerp(A[f] ?? 0, B[f] ?? 0, u) * EXAG
  a.spineX += add('spineX')
  a.spineY += add('spineY')
  a.spineZ += add('spineZ')
  // 头不跟着上身一起俯仰 —— 眼睛一直盯着对手
  a.headX += add('headX') - add('spineX') * 0.5
  a.lunge += add('lunge')
  a.drop += add('drop')
  a.footL += add('step')
}

/** 弓：举弓 → 拉满 → 松弦（右手往后一甩）→ 放下 */
function applyShoot(a: Angles, t: number): void {
  const up = easeInOut(clamp01(t / 0.18)) * (t < 0.82 ? 1 : 1 - easeInOut((t - 0.82) / 0.18))
  const draw = t < 0.55 ? easeInOut(clamp01((t - 0.12) / 0.43)) : 0
  const release = t >= 0.55 ? clamp01((t - 0.55) / 0.08) * (1 - clamp01((t - 0.7) / 0.2)) : 0
  // 侧身开弓：上身拧过去让左肩对着目标，手臂再拧回来指向前方
  a.shL = [lerp(a.shL[0], -1.5, up), lerp(a.shL[1], -0.55, up), lerp(a.shL[2], 0.1, up)]
  a.elL = lerp(a.elL, -0.05, up)
  a.shR = [
    lerp(a.shR[0], -1.45, up),
    lerp(a.shR[1], -0.3, up) + release * 0.6,
    lerp(a.shR[2], -0.1, up) - release * 0.4,
  ]
  a.elR = lerp(a.elR, -(0.4 + 1.9 * draw), up) + release * 1.2
  a.spineY += 0.55 * up
  a.spineX += -0.08 * draw * up
  a.headY += -0.5 * up
  a.headX += 0.06 * up
  a.drop += 0.05 * up
  a.footL += 0.08 * up
  // 松弦的后坐
  a.lunge -= 0.04 * release
}

// ── 持续的小噪声：几条不同频率的正弦叠加，看着不规律但完全确定 ──
function wobble(t: number, seed: number): number {
  return (
    Math.sin(t * 0.73 + seed * 6.28) * 0.5 +
    Math.sin(t * 1.31 + seed * 12.1) * 0.3 +
    Math.sin(t * 2.17 + seed * 3.7) * 0.2
  )
}

// ── 腿：两段式 IK，让脚踩在地上 ────────────────────────────────
/** 给定髋→脚踝的前后（dz）、上下（dy，向下为负）距离，解出髋和膝的角度 */
function legIK(T: number, S: number, dz: number, dy: number): [number, number] {
  const D = Math.min(T + S - 0.001, Math.max(0.1, Math.hypot(dz, dy)))
  const cosK = (T * T + S * S - D * D) / (2 * T * S)
  const knee = Math.PI - Math.acos(Math.max(-1, Math.min(1, cosK)))
  const cosA = (T * T + D * D - S * S) / (2 * T * D)
  const alpha = Math.acos(Math.max(-1, Math.min(1, cosA)))
  const beta = Math.atan2(dz, -dy)
  // 绕 X 转负角 = 大腿往前抬；膝盖正角 = 小腿往后折
  return [-(beta + alpha), knee]
}

function setArm(arm: Rig['armL'], sh: V3, el: number, wr: number): void {
  arm.root.rotation.set(sh[0], sh[1], sh[2], 'XYZ')
  arm.mid.rotation.set(el, 0, 0)
  arm.end.rotation.set(wr, 0, 0)
}

/** 受击泛红、死者淡出 —— 改的是这个斗士独占的材质，值没变就不碰 */
function applyTint(rig: Rig, flash: number, fade: number): void {
  const { body, outline } = rig.materials
  if (rig.tint.flash !== flash) {
    // 闪白（略偏暖），卡通着色里直接加在最后的颜色上
    ;(body.userData.flash as { value: THREE.Vector3 }).value
      .set(1, 0.92, 0.85)
      .multiplyScalar(flash * 0.7)
    rig.tint.flash = flash
  }
  if (rig.tint.fade !== fade) {
    for (const m of [body, outline]) {
      m.transparent = fade > 0
      m.opacity = 1 - fade
      m.depthWrite = fade === 0
    }
    outline.uniforms.uOpacity.value = 1 - fade
    rig.tint.fade = fade
  }
}

const tmp = new THREE.Vector3()

/** 次级动作：盔缨、披风、长发、头巾飘带、前襟跟着头的运动弹簧式地甩。只碰装饰件。 */
function applySprings(rig: Rig, time: number): void {
  if (rig.springs.length === 0) return
  rig.root.updateMatrixWorld(true)
  rig.head.getWorldPosition(tmp)
  rig.root.worldToLocal(tmp)
  const last = rig.springState
  const dt = last ? Math.min(0.05, Math.max(0, time - last.time)) : 0
  if (last && dt > 0) {
    // 头在模型自己的坐标里往前跑多快 / 往上跳多快
    const vz = (tmp.z - last.z) / dt
    const vy = (tmp.y - last.y) / dt
    for (const sp of rig.springs) {
      const target = sp.rest + sp.gain * (vz * 0.9 - vy * 0.25)
      const acc = 140 * (target - sp.angle) - 11 * sp.vel
      sp.vel += acc * dt
      // 垂着的东西（披风、长发）只能往后飘，往前会穿进身体；盔缨左右都行但幅度小
      const hangs = sp.node.name !== 'crest'
      sp.angle = Math.max(hangs ? 0 : -0.5, Math.min(hangs ? 0.8 : 0.5, sp.angle + sp.vel * dt))
      // 前襟挂在腿前面：往前甩，不往回穿进大腿
      const n = sp.node.name
      sp.node.rotation.x =
        n === 'crest' ? -sp.angle * 0.5 : n === 'flap' ? -sp.angle * 0.6 : sp.angle
    }
  }
  rig.springState = { time, y: tmp.y, z: tmp.z }
}

/** 把姿势写进模型的关节。每帧调用。 */
export function applyPose(rig: Rig, s: PoseState): void {
  applyTint(rig, s.flash ?? 0, s.fade ?? 0)
  const style = STYLE[rig.weapon]
  const a = stance(rig.weapon)
  const e = rig.energy
  const ph = rig.phase
  const time = s.time + ph * 10

  // 出手 / 走路 / 倒地时把待机的小动作收掉，免得叠出怪姿势
  const acting = s.action !== 'none' && s.actionT >= 0 && s.actionT <= 1 ? 1 : 0
  const idle = 1 - Math.max(acting, s.walk, clamp01(s.down + s.dead))

  // ── 呼吸：胸口起伏、肩膀一耸 ──
  const breath = Math.sin(time * (2.2 + e))
  a.spineX += breath * 0.025
  a.shL[2] += breath * 0.035
  a.shR[2] -= breath * 0.035
  a.headX -= breath * 0.015

  // ── 待机：弹跳、换重心、东张西望、武器尖画圈 ──
  if (idle > 0) {
    const hz = style.bounceHz * (0.7 + 0.6 * e)
    const bounceAmp = style.bounce * (0.65 + 1.1 * e) * idle
    const wave = Math.sin(time * Math.PI * hz)
    a.drop += bounceAmp * (1 - Math.abs(wave))
    // 弹起来时肩膀一高一低
    a.shL[0] += wave * bounceAmp * 3
    a.shR[0] -= wave * bounceAmp * 3
    // 重心左右换：骨盆横移 + 侧倾，上身反向找平
    const sway = wobble(time * 0.6, ph)
    a.shift += sway * 0.035 * idle
    a.hipsRoll += sway * 0.06 * idle
    a.spineZ -= sway * 0.05 * idle
    // 东张西望 —— 头先转，身体只跟一点点
    const look = wobble(time * 0.45, ph + 0.37) * style.look * idle
    a.headY += look
    a.spineY += look * 0.25
    a.headX += wobble(time * 0.5, ph + 0.7) * 0.06 * idle
    // 武器尖画圈
    const tw = style.twirl * (0.6 + 0.6 * e) * idle
    a.wrR += Math.sin(time * 2.1) * tw
    a.shR[1] += Math.cos(time * 2.1) * tw * 0.5
    a.shR[0] += Math.sin(time * 1.7 + 1) * tw * 0.4
  }

  // ── 走路：脚用 IK 交替迈，骨盆起伏、身体前倾、空手大幅摆 ──
  if (s.walk > 0) {
    const w = s.walk
    const sw = Math.sin(s.stride)
    const cw = Math.cos(s.stride)
    a.footL = lerp(a.footL, 0.24 * sw, w)
    a.footR = lerp(a.footR, -0.24 * sw, w)
    a.liftL += Math.max(0, cw) * 0.1 * w
    a.liftR += Math.max(0, -cw) * 0.1 * w
    // 两脚着地的瞬间最低，单脚支撑时最高
    a.drop += (0.06 - Math.abs(cw) * 0.03) * w
    a.hipsTwist += sw * 0.14 * w
    a.hipsRoll += cw * 0.05 * w
    a.spineY -= sw * 0.12 * w
    a.spineX += 0.14 * w
    a.headX -= 0.08 * w
    const swing = rig.weapon === 'BareHand' || rig.weapon === 'Arrow' ? 0.5 : 0.18
    a.shL[0] -= sw * 0.45 * w
    a.shR[0] += sw * swing * w
  }

  // ── 出手 ──
  const t = s.actionT
  let held = true
  if (t >= 0 && t <= 1) {
    if (s.action === 'shoot') {
      applyShoot(a, t)
    } else if (s.action === 'strike' || s.action === 'throw') {
      const moves = MOVES[rig.weapon]
      if (moves) {
        const mirrored = rig.weapon === 'BareHand' && s.swingDir < 0
        applyMove(a, moves, t, mirrored)
        // 短剑的反手：劈的方向随 swingDir 左右交替
        if (rig.weapon === 'Single' && s.swingDir < 0) {
          const k = t < 0.3 ? 0 : t < 0.48 ? 1 : 1 - strikePhase(t)[2]
          a.shR[1] += 0.9 * k
          a.shR[2] -= 0.5 * k
          a.spineY -= 0.6 * k
        }
        // 投枪：出手那一刻起手里就空了，枪在天上（飞行由沙场特效画），
        // 收势到最后才从背后的枪袋里摸出下一支
        if (rig.weapon === 'Spire') held = t < 0.37 || t > 0.9
      }
    }
  }

  // ── 受击：上身猛地后仰、头甩、双臂张开、往后踉跄一步 ──
  const r = recoilCurve(s.hitT)
  if (r !== 0) {
    const side = s.swingDir
    const rp = Math.max(0, r)
    a.spineX -= 0.65 * r
    a.spineZ += 0.25 * r * side
    a.spineY += 0.3 * r * side
    a.headX -= 0.55 * r
    a.headZ += 0.3 * r * side
    // 盾手挨打时盾不撒手，只有持剑的手甩开
    const guardL = rig.weapon === 'Shield' ? 0.15 : 1
    a.shL[2] += 0.85 * r * guardL
    a.shR[2] -= 0.85 * r
    a.shL[0] += 0.4 * r * guardL
    a.shR[0] += 0.4 * r
    a.elL += 0.5 * r * guardL
    a.elR += 0.5 * r
    a.lunge -= 0.22 * rp
    a.footL -= 0.12 * rp
    a.drop += 0.07 * rp
  }

  // ── 失衡：醉汉似的晃，手张开找平衡，脚下乱踩 ──
  if (s.unsteady > 0) {
    const u = s.unsteady
    const t1 = s.time + ph * 7
    const rock = Math.sin(t1 * 3.1)
    a.spineZ += rock * 0.28 * u
    a.spineX += (Math.sin(t1 * 2.3) * 0.15 - 0.05) * u
    a.shift += Math.sin(t1 * 3.1 + 0.6) * 0.06 * u
    a.hipsRoll -= rock * 0.1 * u
    a.headX += 0.3 * u + Math.sin(t1 * 4.1) * 0.15 * u
    a.headZ += Math.sin(t1 * 2.7) * 0.3 * u
    a.shL[2] += 0.7 * u
    a.shR[2] -= 0.7 * u
    a.elL += 0.6 * u
    a.elR += 0.6 * u
    a.drop += 0.06 * u
    a.liftL += Math.max(0, rock) * 0.06 * u
    a.liftR += Math.max(0, -rock) * 0.06 * u
  }

  // ── 写关节 ──
  rig.hips.position.set(a.shift, rig.hipsY - a.drop, a.lunge)
  rig.hips.rotation.set(0, a.hipsTwist, a.hipsRoll)
  rig.spine.rotation.set(a.spineX, a.spineY, a.spineZ - a.hipsRoll * 0.6, 'YXZ')
  rig.head.rotation.set(a.headX, a.headY - a.spineY * 0.6, a.headZ - a.spineZ * 0.5, 'YXZ')
  setArm(rig.armL, a.shL, a.elL, a.wrL)
  setArm(rig.armR, a.shR, a.elR, a.wrR)
  // 整个人是一个蒙皮网格，藏起一件东西 = 把它的关节缩成一个点
  if (rig.held) rig.held.scale.setScalar(held ? 1 : 1e-4)

  // 腿：脚踝目标在地面上。骨盆往前冲时后脚钉在原地，前脚跨出去
  const hipY = rig.hipsY - a.drop + rig.hipOffset
  const ankle = rig.ankle
  const T = rig.thigh
  const S = rig.shin
  const [hipL, kneeL] = legIK(T, S, a.footL - a.lunge * 0.4, ankle + a.liftL - hipY)
  const [hipR, kneeR] = legIK(T, S, a.footR - a.lunge, ankle + a.liftR - hipY)
  rig.legL.root.rotation.set(hipL, 0, a.spread)
  rig.legR.root.rotation.set(hipR, 0, -a.spread)
  rig.legL.mid.rotation.set(kneeL, 0, 0)
  rig.legR.mid.rotation.set(kneeR, 0, 0)
  // 脚掌保持贴地
  rig.legL.end.rotation.set(-(hipL + kneeL), 0, 0)
  rig.legR.end.rotation.set(-(hipR + kneeR), 0, 0)

  // ── 倒地：整个人绕脚底向后躺下（击倒）/ 向侧后倒（死亡） ──
  const fall = Math.max(easeOut(clamp01(s.down)), easeOut(clamp01(s.dead)))
  if (fall > 0) {
    // 落地时弹一下
    const land = Math.max(s.dead, s.down)
    const thud = land > 0.75 && land < 1 ? Math.sin(((land - 0.75) / 0.25) * Math.PI) * 0.06 : 0
    const side = s.dead > s.down ? 0.35 : 0
    rig.body.rotation.set((-Math.PI / 2) * 0.96 * fall + thud, 0, side * fall)
    // 躺下时身体中心往后挪，让人躺在原来那一格里而不是倒出格子
    rig.body.position.set(0, 0.12 * fall, 0.8 * fall)
    rig.hips.position.set(0, rig.hipsY - a.drop * (1 - fall), a.lunge * (1 - fall))
    rig.legL.root.rotation.x = hipL * (1 - fall) - 0.15 * fall
    rig.legR.root.rotation.x = hipR * (1 - fall) + 0.1 * fall
    rig.legL.mid.rotation.x = kneeL * (1 - fall) + 0.25 * fall
    rig.legR.mid.rotation.x = kneeR * (1 - fall) + 0.05 * fall
    rig.armL.root.rotation.set(
      -0.2 * fall + a.shL[0] * (1 - fall),
      0,
      1.1 * fall + a.shL[2] * (1 - fall),
    )
    rig.armR.root.rotation.set(
      -0.2 * fall + a.shR[0] * (1 - fall),
      0,
      -1.1 * fall + a.shR[2] * (1 - fall),
    )
    rig.armL.mid.rotation.x = a.elL * (1 - fall) - 0.2 * fall
    rig.armR.mid.rotation.x = a.elR * (1 - fall) - 0.2 * fall
    rig.head.rotation.set(a.headX * (1 - fall) + 0.2 * fall, side ? 0.5 * fall : -0.2 * fall, 0)
  } else {
    rig.body.rotation.set(0, 0, 0)
    rig.body.position.set(0, 0, 0)
  }

  applySprings(rig, s.time)
}
