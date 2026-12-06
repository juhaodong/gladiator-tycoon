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
import { drawBowString } from './weapons'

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
  /** 每 4~6 秒一次的持械小动作：转刀 / 调握把 / 晃肩的幅度 */
  fidget: number
}

// 架势的共同规矩（美术方案「待机」一节）：
//   · 两脚前后分开、宽于肩，膝盖弯，骨盆比直立低 6cm 以上
//   · 重心在后腿：骨盆往后腿那侧偏 3cm，肩线和骨盆线反向倾斜（对立式站姿）
//   · 躯干相对骨盆扭 20~35°（spineY 0.35~0.6），朝敌人的是持武器侧或持盾侧
//   · spineY > 0 = 左肩（-X，持盾 / 持弓那侧）往前；< 0 = 右肩（持武器那侧）往前
//   · 禁止：双拳平举在胸前、两腿并拢、武器横在脸前、手挡脸
const STYLE: Record<WeaponType, Style> = {
  // 拳斗士：像斗牛 —— 拳在下巴两侧，下巴内收，肩耸，左肩在前，脚尖弹
  BareHand: {
    base: {
      shL: [-0.85, 0.2, -0.3],
      shR: [-0.75, -0.2, 0.3],
      elL: -1.9,
      elR: -2.0,
      spineX: 0.28,
      spineY: 0.4,
      hipsTwist: 0.15,
      headX: 0.12,
      drop: 0.12,
      footL: 0.22,
      footR: -0.2,
      spread: 0.15,
    },
    bounce: 0.035,
    bounceHz: 2.6,
    look: 0.1,
    twirl: 0.12,
    fidget: 0.5,
  },
  // 色雷斯：精悍、前倾，右肩在前，弯刀刀尖指地，像随时扑出去
  Single: {
    base: {
      shR: [-0.45, 0, -0.25],
      elR: -0.55,
      wrR: -0.9,
      shL: [-0.75, 0.1, 0.3],
      elL: -1.25,
      spineX: 0.32,
      spineY: -0.45,
      hipsTwist: -0.15,
      drop: 0.15,
      footL: -0.2,
      footR: 0.24,
      spread: 0.15,
    },
    bounce: 0.02,
    bounceHz: 1.6,
    look: 0.2,
    twirl: 0.22,
    fidget: 1,
  },
  // 蛮族：最高最野，大剑扛在右肩，胸口挺出来，右肩在前
  Double: {
    base: {
      shR: [-0.7, 0.2, -0.1],
      elR: -2.0,
      wrR: -0.4,
      shL: [-0.25, 0, -0.25],
      elL: -0.35,
      spineX: -0.04,
      spineY: -0.4,
      hipsTwist: -0.1,
      headX: -0.05,
      drop: 0.1,
      footL: -0.18,
      footR: 0.22,
      spread: 0.17,
    },
    bounce: 0.012,
    bounceHz: 0.9,
    look: 0.2,
    twirl: 0.06,
    fidget: 0.7,
  },
  // 鱼盔：最宽最壮，重心低，整个人侧转 30° 藏在盾后，剑在盾边蓄着
  Shield: {
    base: {
      shL: [-0.5, 0.3, 0.1],
      elL: -1.05,
      shR: [-0.35, 0, -0.35],
      elR: -1.1,
      wrR: 0.35,
      spineX: 0.26,
      spineY: 0.4,
      hipsTwist: 0.25,
      headX: -0.12,
      drop: 0.17,
      footL: 0.24,
      footR: -0.22,
      spread: 0.17,
    },
    bounce: 0.008,
    bounceHz: 1.1,
    look: 0.12,
    twirl: 0.05,
    fidget: 0.6,
  },
  // 枪斗士：挺拔，像哨兵，枪竖在身侧比头高一截，右肩稍前
  Long: {
    base: {
      shR: [-0.15, 0, -0.25],
      elR: -1.45,
      wrR: -1.4,
      shL: [-0.35, 0, -0.15],
      elL: -0.9,
      spineX: 0.04,
      spineY: -0.35,
      hipsTwist: -0.1,
      drop: 0.11,
      footL: -0.18,
      footR: 0.24,
      spread: 0.16,
    },
    bounce: 0.01,
    bounceHz: 1.2,
    look: 0.1,
    twirl: 0.1,
    fidget: 0.5,
  },
  // 投枪兵：最瘦最灵，脚尖着地，身体一直在微微弹
  Spire: {
    base: {
      shR: [-0.2, 0, -0.25],
      elR: -0.5,
      wrR: 1.5,
      shL: [-0.55, -0.2, 0.25],
      elL: -0.9,
      spineX: 0.08,
      spineY: -0.4,
      hipsTwist: -0.12,
      drop: 0.1,
      footL: -0.18,
      footR: 0.22,
      liftL: 0.02,
      liftR: 0.02,
    },
    bounce: 0.03,
    bounceHz: 2.2,
    look: 0.15,
    twirl: 0.05,
    fidget: 0.6,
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
      spineY: 0.35,
      hipsTwist: 0.2,
      drop: 0.09,
      footL: 0.2,
      footR: -0.18,
    },
    bounce: 0.006,
    bounceHz: 0.8,
    look: 0.35,
    twirl: 0,
    fidget: 0.4,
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
  const r: Angles = {
    ...a,
    ...b,
    shL: [...(b.shL ?? a.shL)] as V3,
    shR: [...(b.shR ?? a.shR)] as V3,
  }
  // 重心在后腿：骨盆往后腿那侧偏 3cm、往那侧顶起；肩线反向倾（对立式站姿）
  const back = r.footL < r.footR ? -1 : 1
  r.shift += back * 0.03
  r.hipsRoll += back * 0.06
  r.spineZ -= back * 0.05
  return r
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

/** 色雷斯弯刀：刀压到右后下方 → 由下往上挑过对手胸口 → 刀带过头顶 */
const SLASH: Moves = {
  W: {
    shR: [0.45, 0.2, -0.35],
    elR: -0.5,
    wrR: -0.6,
    shL: [-1.1, 0, 0.4],
    elL: -0.8,
    spineY: -0.45,
    spineX: 0.12,
    lunge: -0.08,
    drop: 0.08,
  },
  C: {
    shR: [-1.9, -0.35, 0.05],
    elR: -0.15,
    wrR: 0.2,
    shL: [-0.2, 0, 0.6],
    elL: -0.5,
    spineY: 0.35,
    spineX: 0.05,
    lunge: 0.45,
    drop: 0.02,
    step: 0.3,
  },
  O: {
    shR: [-2.45, -0.5, 0.15],
    elR: -0.25,
    wrR: 0.35,
    shL: [0.1, 0, 0.7],
    elL: -0.45,
    spineY: 0.5,
    spineX: -0.05,
    lunge: 0.36,
    drop: 0.0,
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
    lunge: 0.52,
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
  // 蓄力：剑收到腰后，整个人拧 30° 缩到盾后面，重心压后脚
  W: {
    shR: [0.7, 0, 0.35],
    elR: -2.1,
    wrR: 0.35,
    shL: [-0.45, 0.3, 0.05],
    elL: -1.3,
    spineY: -0.65,
    spineX: 0.28,
    lunge: -0.24,
    drop: 0.08,
  },
  // 出手：盾往外推开（左臂外展），剑从盾的右侧下方捅出去，不穿盾
  C: {
    shR: [-1.25, 0, 0.45],
    elR: -0.1,
    wrR: 1.05,
    shL: [-1.0, 0.35, -0.45],
    elL: -0.6,
    spineY: 0.35,
    spineX: 0.32,
    lunge: 0.55,
    drop: 0.08,
    step: 0.35,
  },
  O: {
    shR: [-1.35, 0, 0.4],
    elR: -0.02,
    wrR: 1.1,
    shL: [-0.9, 0.35, -0.6],
    elL: -0.55,
    spineY: 0.5,
    spineX: 0.36,
    lunge: 0.6,
    drop: 0.1,
    step: 0.38,
  },
}

/** 长枪：枪往后一收 → 弓步捅出，两手把枪送到最远 */
const THRUST: Moves = {
  // 蓄力：枪收到最后，上身往后拧 30°、后仰，重心全压在后脚
  W: {
    shR: [0.65, 0, -0.3],
    elR: -2.0,
    wrR: -1.0,
    shL: [-0.3, 0, 0.55],
    elL: -1.2,
    spineY: -0.8,
    spineX: -0.18,
    headX: 0.1,
    lunge: -0.26,
    drop: 0.06,
  },
  // 出手：弓步捅出，骨盆冲过前脚
  C: {
    shR: [-1.45, 0, -0.1],
    elR: -0.25,
    wrR: -0.35,
    shL: [-1.65, 0, 0.3],
    elL: -0.05,
    spineY: 0.2,
    spineX: 0.38,
    lunge: 0.68,
    drop: 0.1,
    step: 0.5,
  },
  O: {
    shR: [-1.55, 0, -0.1],
    elR: -0.15,
    wrR: -0.3,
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

/** 右摆拳：肘抬平、上身拧到底 → 拳横着扫过来 → 带过身体中线 */
const HOOK: Moves = {
  W: { shR: [-0.9, 0.5, 0.6], elR: -1.7, spineY: -0.55, drop: 0.05, lunge: -0.04 },
  C: {
    shR: [-1.45, -0.9, 0.9],
    elR: -1.35,
    spineY: 0.7,
    spineX: 0.12,
    lunge: 0.26,
    step: 0.22,
  },
  O: {
    shR: [-1.35, -1.35, 0.8],
    elR: -1.45,
    spineY: 0.95,
    spineX: 0.15,
    lunge: 0.3,
    step: 0.25,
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
    spineX: -0.45,
    spineY: -0.85,
    lunge: -0.26,
    drop: 0.06,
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
    lunge: 0.52,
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
  BareHand: HOOK,
  Spire: THROW,
}

/**
 * 出手的四段节奏（总时长不变，只重新分配）：
 *   0   ~ 35%  预备：反向蓄力，缓入 —— 观众必须看得出「要打了」
 *   35% ~ 45%  出手：最快的一段
 *   45% ~ 53%  命中顿帧：定住（挨打的一方同时闪白后仰，镜头震）
 *   53% ~ 100% 收招：先带过头（C→O，缓出），再弹回架势
 */
export const STRIKE = {
  windupPeak: 0.29,
  windup: 0.35,
  hit: 0.45,
  hitstopEnd: 0.54,
  overshoot: 0.64,
  /** 回到架势（带一点回弹） */
  settle: 0.84,
} as const

/**
 * 慢动作死亡：给「死了多少秒」，返回 dead 进度 0~1。
 * 跪下那一段照常快（0.35 秒）；往侧面倒的那一段放慢到约 1/3 速（1.1 秒）—— 看清武器脱手；
 * 落地翻身恢复正常速度。总长 1.85 秒。
 */
export function slowMoDeath(sec: number): number {
  if (sec <= 0) return 0
  if (sec < 0.35) return sec
  if (sec < 1.45) return 0.35 + ((sec - 0.35) / 1.1) * 0.35
  return Math.min(1, 0.7 + ((sec - 1.45) / 0.4) * 0.3)
}

interface Frame {
  t: number
  key: Phase | Key
  ease: (u: number) => number
}

const easeIn3 = (u: number) => u * u * u
/** 冲过终点一点再回来（收招落定） */
const easeOutBack = (u: number) => {
  const c = 1.9
  return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2)
}

const STANDARD: Frame[] = [
  { t: 0, key: 'G', ease: (u) => u },
  // 蓄力到顶后定住 2~3 帧（实战 0.8 秒一招 ≈ 50ms）—— 观众的眼睛在这里「咯噔」一下
  { t: STRIKE.windupPeak, key: 'W', ease: easeInOut },
  { t: STRIKE.windup, key: 'W', ease: () => 0 },
  { t: STRIKE.hit, key: 'C', ease: easeIn3 },
  { t: STRIKE.hitstopEnd, key: 'C', ease: () => 0 },
  { t: STRIKE.overshoot, key: 'O', ease: easeOut },
  // 收招：从带过头的位置弹回架势（先冲过一点再落定），之后站稳
  { t: STRIKE.settle, key: 'G', ease: easeOutBack },
  { t: 1, key: 'G', ease: () => 0 },
]

/** 拳斗士的两连击：左刺拳（快、不顿）→ 收回 → 右摆拳（走标准四段节奏） */
const COMBO: Frame[] = [
  { t: 0, key: 'G', ease: (u) => u },
  { t: 0.1, key: mirror(PUNCH.W), ease: easeOut },
  { t: 0.17, key: mirror(PUNCH.C), ease: easeIn3 },
  { t: 0.25, key: 'G', ease: easeOut },
  { t: STRIKE.windupPeak, key: HOOK.W, ease: easeInOut },
  { t: STRIKE.windup, key: HOOK.W, ease: () => 0 },
  { t: STRIKE.hit, key: HOOK.C, ease: easeIn3 },
  { t: STRIKE.hitstopEnd, key: HOOK.C, ease: () => 0 },
  { t: STRIKE.overshoot, key: 'O', ease: easeOut },
  { t: STRIKE.settle, key: 'G', ease: easeOutBack },
  { t: 1, key: 'G', ease: () => 0 },
]

/** 时间轴上 t 落在哪两帧之间：[前一帧, 后一帧, 缓动后的进度] */
function framesAt(frames: Frame[], t: number): [Frame, Frame, number] {
  let i = 0
  while (i < frames.length - 2 && t >= frames[i + 1].t) i++
  const A = frames[i]
  const B = frames[i + 1]
  const u = clamp01((t - A.t) / Math.max(1e-6, B.t - A.t))
  return [A, B, B.ease(u)]
}

/** 收招阶段的进度 0~1（短剑反手要用），其它阶段 0 */
function recoverAmount(t: number): number {
  if (t < STRIKE.windup) return 0
  if (t < STRIKE.overshoot) return 1
  return 1 - easeInOut((t - STRIKE.overshoot) / (1 - STRIKE.overshoot))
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

/** 带过头：过冲帧离命中帧的距离放大 1.8 倍 —— 武器明显甩过去，收招和命中一眼分得开 */
const followCache = new WeakMap<Moves, Key>()
function follow(m: Moves): Key {
  const hit = followCache.get(m)
  if (hit) return hit
  const k = 1.8
  const out: Key = { ...m.O }
  const v3 = (c?: V3, o?: V3): V3 | undefined =>
    c && o ? [c[0] + (o[0] - c[0]) * k, c[1] + (o[1] - c[1]) * k, c[2] + (o[2] - c[2]) * k] : o
  const n = (c?: number, o?: number) => (c !== undefined && o !== undefined ? c + (o - c) * k : o)
  out.shR = v3(m.C.shR, m.O.shR)
  out.shL = v3(m.C.shL, m.O.shL)
  for (const f of [
    'elR',
    'wrR',
    'elL',
    'wrL',
    'spineX',
    'spineY',
    'spineZ',
    'headX',
    'lunge',
    'drop',
    'step',
  ] as const)
    out[f] = n(m.C[f], m.O[f])
  followCache.set(m, out)
  return out
}

/** 按关键帧把出手叠到姿势上 */
function applyMove(a: Angles, moves: Moves, t: number, mirrored: boolean, frames = STANDARD): void {
  const g = {
    shL: [...a.shL] as V3,
    shR: [...a.shR] as V3,
    elL: a.elL,
    elR: a.elR,
    wrL: a.wrL,
    wrR: a.wrR,
  }
  const keyOf = (k: Phase | Key): Key => {
    if (k === 'G') return {}
    const key = k === 'O' ? follow(moves) : typeof k === 'string' ? moves[k] : k
    return mirrored ? mirror(key) : key
  }
  const [FA, FB, u] = framesAt(frames, t)
  const A = keyOf(FA.key)
  const B = keyOf(FB.key)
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
  // 跨步的永远是前脚
  if (a.footL >= a.footR) a.footL += add('step')
  else a.footR += add('step')
}

/** 弓：举弓 → 拉满 → 松弦（右手往后一甩）→ 放下 */
function applyShoot(a: Angles, t: number): number {
  // 举弓 0~12% → 拉满 ~30% → 拉满停住到 42%（约 0.2 秒）→ 松弦（出手）→ 顿帧 → 放下
  const up =
    easeInOut(clamp01(t / 0.12)) *
    (t < STRIKE.overshoot ? 1 : 1 - easeInOut((t - STRIKE.overshoot) / (1 - STRIKE.overshoot)))
  const draw = t < 0.42 ? easeInOut(clamp01((t - 0.1) / 0.2)) : 0
  const release =
    t >= 0.42 ? clamp01((t - 0.42) / 0.03) * (1 - clamp01((t - STRIKE.hitstopEnd) / 0.2)) : 0
  // 侧身开弓：上身拧过去让左肩对着目标，手臂再拧回来指向前方
  a.shL = [lerp(a.shL[0], -1.5, up), lerp(a.shL[1], -0.55, up), lerp(a.shL[2], 0.1, up)]
  a.elL = lerp(a.elL, -0.05, up)
  a.shR = [
    lerp(a.shR[0], -1.45, up),
    lerp(a.shR[1], -0.3, up) + release * 0.6,
    lerp(a.shR[2], -0.1, up) - release * 0.4,
  ]
  a.elR = lerp(a.elR, -(0.4 + 1.9 * draw), up) + release * 1.2
  // 架势本来就半侧身（0.35），开弓再拧过去一点
  a.spineY += 0.2 * up
  a.spineX += -0.08 * draw * up
  a.headY += -0.5 * up
  a.headX += 0.06 * up
  a.drop += 0.05 * up
  a.footL += 0.08 * up
  // 松弦的后坐
  a.lunge -= 0.04 * release
  return draw * up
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
export function legIK(T: number, S: number, dz: number, dy: number): [number, number] {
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
    body.uniforms.uOpacity.value = 1 - fade
    for (const d of rig.decals) {
      const dm = d.material as THREE.ShaderMaterial
      dm.uniforms.uOpacity.value = 1 - fade
    }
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
      // 风：头发、飘带、披风一直有一点慢慢的起伏（各件错开相位）
      const wind =
        sp.node.name === 'crest' || sp.node.name === 'flap'
          ? 0
          : (0.06 + 0.04 * Math.sin(time * 0.7 + sp.rest * 9)) *
            (1 + Math.sin(time * 1.9 + sp.node.id * 1.3))
      const target = sp.rest + wind + sp.gain * (vz * 0.9 - vy * 0.25)
      const acc = 140 * (target - sp.angle) - 11 * sp.vel
      sp.vel += acc * dt
      // 垂着的东西（披风、长发）只能往后飘，往前会穿进身体；盔缨左右都行但幅度小
      const hangs = sp.node.name !== 'crest'
      sp.angle = Math.max(hangs ? 0 : -0.5, Math.min(0.5, sp.angle + sp.vel * dt))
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
  // 头比胸腔慢 0.15 秒跟上
  a.headX -= Math.sin((time - 0.15) * (2.2 + e)) * 0.015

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
    // 每 4~6 秒一次持械小动作：手腕一转（转刀 / 调握把）、肩膀一晃
    const period = 4 + 2 * ph
    const local = (((time % period) + period) % period) / 0.7
    if (local < 1) {
      const f = Math.sin(local * Math.PI) * style.fidget * idle
      a.wrR += f * 0.9
      a.shR[2] -= f * 0.15
      a.shL[2] += f * 0.08
      a.spineZ += f * 0.04
    }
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
  let drawn = 0
  if (t >= 0 && t <= 1) {
    if (s.action === 'shoot') {
      drawn = applyShoot(a, t)
    } else if (s.action === 'strike' || s.action === 'throw') {
      const moves = MOVES[rig.weapon]
      if (moves) {
        const mirrored = rig.weapon === 'BareHand' && s.swingDir < 0
        applyMove(a, moves, t, mirrored, rig.weapon === 'BareHand' ? COMBO : STANDARD)
        // 短剑的反手：挑的方向随 swingDir 左右交替
        if (rig.weapon === 'Single' && s.swingDir < 0) {
          const k = recoverAmount(t)
          a.shR[1] += 0.9 * k
          a.shR[2] -= 0.5 * k
          a.spineY -= 0.6 * k
        }
        // 投枪：预备段侧身助跑三小步（脚交替抬、身体一冲一冲往前）
        if (rig.weapon === 'Spire' && t < STRIKE.windup) {
          const k = t / STRIKE.windup
          const steps = Math.sin(k * Math.PI * 3)
          a.liftL += Math.max(0, steps) * 0.1
          a.liftR += Math.max(0, -steps) * 0.1
          a.lunge += k * 0.18 + Math.abs(steps) * 0.02
          a.drop += Math.abs(steps) * 0.03
        }
        // 投枪：出手那一刻起手里就空了，枪在天上（飞行由沙场特效画），
        // 收势到最后才从背后的枪袋里摸出下一支
        if (rig.weapon === 'Spire') held = t < STRIKE.hit - 0.03 || t > 0.9
      }
    }
  }

  // ── 受击：头和胸先被打歪，0.1 拍之后骨盆才跟上、往后退半步；持武器的手甩开 ──
  const r = recoilCurve(s.hitT)
  const rp = s.hitT >= 0.1 ? Math.max(0, recoilCurve(s.hitT - 0.1)) : 0
  if (r !== 0 || rp !== 0) {
    const side = s.swingDir
    a.spineX -= 0.65 * r
    a.spineZ += 0.25 * r * side
    a.spineY += 0.3 * r * side
    a.headX -= 0.55 * r
    a.headZ += 0.3 * r * side
    // 盾手挨打时盾不撒手，只有持剑的手甩开
    const guardL = rig.weapon === 'Shield' ? 0.15 : 1
    a.shL[2] += 0.85 * r * guardL
    a.shR[2] -= 0.95 * r
    a.shL[0] += 0.4 * r * guardL
    a.shR[0] += 0.5 * r
    a.elL += 0.5 * r * guardL
    a.elR += 0.7 * r
    a.wrR += 0.6 * r
    a.lunge -= 0.24 * rp
    a.hipsRoll += 0.08 * rp * side
    a.footL -= 0.14 * rp
    a.footR -= 0.06 * rp
    a.drop += 0.07 * rp
  }

  // ── 失衡：身体晃两下，一只手撑住膝盖 ──
  if (s.unsteady > 0) {
    const u = s.unsteady
    const t1 = s.time + ph * 7
    const rock = Math.sin(t1 * 2.6) * (0.6 + 0.4 * Math.sin(t1 * 1.3))
    a.spineZ += rock * 0.26 * u
    a.spineX += 0.38 * u
    a.shift += Math.sin(t1 * 2.6 + 0.6) * 0.05 * u
    a.hipsRoll -= rock * 0.1 * u
    // 低着头喘，但眼睛往上找对手
    a.headX -= 0.25 * u
    a.headZ += Math.sin(t1 * 2.1) * 0.2 * u
    // 左手撑在左膝上
    a.shL = [lerp(a.shL[0], -0.6, u), lerp(a.shL[1], 0, u), lerp(a.shL[2], 0.05, u)]
    a.elL = lerp(a.elL, -0.3, u)
    a.shR[2] -= 0.4 * u
    a.elR += 0.4 * u
    a.drop += 0.12 * u
    a.footL += 0.08 * u
    a.liftR += Math.max(0, -rock) * 0.05 * u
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

  // ── 倒地 / 死亡：三段 —— 先跪下一条腿，再往侧面倒，最后翻成仰面 ──
  const fallT = Math.max(clamp01(s.down), clamp01(s.dead))
  if (fallT > 0) {
    const side = s.swingDir >= 0 ? 1 : -1
    const kneel = easeInOut(clamp01(fallT / 0.35))
    const topple = easeIn3(clamp01((fallT - 0.35) / 0.3))
    const roll = easeInOut(clamp01((fallT - 0.7) / 0.3))
    // 第一段：跪 —— 骨盆往下坠，左膝着地，上身往前一栽，手垂下来
    const lying = Math.max(topple, roll)
    const dropK = 0.42 * kneel * (1 - lying)
    rig.hips.position.set(a.shift * (1 - kneel), rig.hipsY - a.drop - dropK, a.lunge * (1 - kneel))
    rig.spine.rotation.x += 0.35 * kneel * (1 - roll)
    const hy = rig.hipsY - a.drop - dropK + rig.hipOffset
    const [kHipL, kKneeL] = legIK(T, S, -0.25, ankle - hy + 0.05)
    const [kHipR, kKneeR] = legIK(T, S, 0.28, ankle - hy)
    const legW = kneel * (1 - lying)
    rig.legL.root.rotation.x =
      lerp(rig.legL.root.rotation.x, kHipL, legW) * (1 - lying) - 0.1 * lying
    rig.legR.root.rotation.x =
      lerp(rig.legR.root.rotation.x, kHipR, legW) * (1 - lying) + 0.15 * lying
    rig.legL.mid.rotation.x =
      lerp(rig.legL.mid.rotation.x, kKneeL, legW) * (1 - lying) + 0.3 * lying
    rig.legR.mid.rotation.x =
      lerp(rig.legR.mid.rotation.x, kKneeR, legW) * (1 - lying) + 0.1 * lying
    rig.legL.end.rotation.x *= 1 - lying
    rig.legR.end.rotation.x *= 1 - lying
    // 第二、三段：绕脚底往侧面倒（侧躺），再沿身体长轴翻成仰面
    const qSide = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.15, 0, side * 1.45))
    const qBack = qSide
      .clone()
      .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -side * 1.5, 0)))
    const q = new THREE.Quaternion().slerp(qSide, topple)
    if (roll > 0) q.copy(qSide).slerp(qBack, roll)
    // 落地时弹一下
    const thud =
      topple > 0.85 && roll === 0 ? Math.sin(((topple - 0.85) / 0.15) * Math.PI) * 0.04 : 0
    rig.body.quaternion.copy(q)
    rig.body.position.set(0, (0.14 + thud) * topple, 0.1 * topple)
    // 手：跪的时候垂着，倒下后摊开
    const flop = lying
    for (const [arm, sgn, sh, el] of [
      [rig.armL, -1, a.shL, a.elL],
      [rig.armR, 1, a.shR, a.elR],
    ] as const) {
      arm.root.rotation.set(
        lerp(lerp(sh[0], 0.1, kneel), -0.3, flop),
        0,
        lerp(lerp(sh[2], -sgn * 0.15, kneel), -sgn * 1.2, flop),
      )
      arm.mid.rotation.x = lerp(lerp(el, -0.4, kneel), -0.15, flop)
    }
    rig.head.rotation.set(
      lerp(a.headX, 0.35, kneel) * (1 - roll) - 0.2 * roll,
      side * 0.4 * roll,
      0,
    )
  } else {
    rig.body.quaternion.identity()
    rig.body.position.set(0, 0, 0)
  }

  // ── 走路的压缩与拉伸：落脚 squash 3%，腾空 stretch ──
  if (s.walk > 0 && fallT === 0) {
    const plant = Math.pow(Math.abs(Math.cos(s.stride)), 6)
    const q = (plant * 0.03 - (1 - plant) * 0.012) * s.walk
    rig.body.scale.set(1 + q * 0.5, 1 - q, 1 + q * 0.5)
  } else {
    rig.body.scale.set(1, 1, 1)
  }

  // ── 死亡：武器脱手，单独翻着跟头落到身边的沙上 ──
  if (rig.held) {
    const w = rig.held
    const rest = (w.userData.rest ??= {
      p: w.position.clone(),
      q: w.quaternion.clone(),
    }) as { p: THREE.Vector3; q: THREE.Quaternion }
    const d = s.dead > 0.12 ? clamp01((s.dead - 0.12) / 0.5) : 0
    if (d > 0) {
      rig.root.updateMatrixWorld(true)
      const toRoot = new THREE.Matrix4().copy(rig.root.matrixWorld).invert()
      const hand = new THREE.Matrix4().multiplyMatrices(toRoot, w.parent!.matrixWorld)
      const start = new THREE.Matrix4().multiplyMatrices(
        hand,
        new THREE.Matrix4().compose(rest.p, rest.q, new THREE.Vector3(1, 1, 1)),
      )
      const sp = new THREE.Vector3()
      const sq = new THREE.Quaternion()
      start.decompose(sp, sq, new THREE.Vector3())
      const side = s.swingDir >= 0 ? 1 : -1
      // 落点：倒下那一侧、身前一点，平躺在沙上（模型坐标）
      const tp = new THREE.Vector3(side * 0.5, 0.04 / rig.root.scale.y, 0.75)
      const tq = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, side * 0.6, 0))
      const e = easeIn3(d)
      const pos = sp.clone().lerp(tp, e)
      pos.y += Math.sin(d * Math.PI) * 0.25
      const spin = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(d * Math.PI * 3 * (1 - d), 0, 0),
      )
      const quat = sq.clone().slerp(tq, e).multiply(spin)
      const local = new THREE.Matrix4()
        .copy(hand)
        .invert()
        .multiply(new THREE.Matrix4().compose(pos, quat, new THREE.Vector3(1, 1, 1)))
      local.decompose(w.position, w.quaternion, new THREE.Vector3())
    } else {
      w.position.copy(rest.p)
      w.quaternion.copy(rest.q)
    }
  }

  // 弓：拉开一半以上，弦就跟着右手走、箭搭在弦上；松弦后弦回直
  if (rig.weapon === 'Arrow' && rig.held) {
    if (drawn > 0.3) {
      rig.root.updateMatrixWorld(true)
      drawBowString(rig.held, rig.armR.end.getWorldPosition(tmp))
    } else drawBowString(rig.held, null)
  }

  applySprings(rig, s.time)
}
