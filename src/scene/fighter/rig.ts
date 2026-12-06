// 斗士的 3D 模型 —— 全部用代码拼出来，没有任何外部模型文件。
//
// 造型方向：风格化英雄比例（5.5 头身、宽肩窄腰、大手大脚、腿短），卡通分段光照 + 描边。
// 做法分两步：
//   1. 先按关节层级（Group）把低多边形零件摆好。关节只管转，零件只管长相
//   2. 再「烘」成一个整体：所有零件合并成一份几何体，每个顶点刚性绑在它所在的关节上
//      （SkinnedMesh，权重全是 1），颜色写进顶点色。整个人 = 一个网格 + 一个描边网格，
//      两次 draw call；关节照样由 pose.ts 去转
//
//   root            脚底在 y=0，面朝 +Z
//   └ body          整个人倒地 / 后仰时绕脚底转
//     └ hips        骨盆
//       ├ legL/R    髋 → 膝 → 脚
//       └ spine     腰 → 胸
//         ├ head
//         └ armL/R  肩 → 肘 → 手（hand 上挂武器）
//
// 关节处不放球：上下两节互相插进去一截，弯起来也看不到「人台关节」。

import * as THREE from 'three'
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

import type { WeaponType } from '../../data/weapons'
import { PALETTE } from '../palette'
import { fighterMaterials, type FighterMaterials } from '../toon'
import type { FighterLook } from './look'
import { buildWeapon } from './weapons'

export interface Limb {
  /** 肩 / 髋 */
  root: THREE.Group
  /** 肘 / 膝 */
  mid: THREE.Group
  /** 手 / 脚 */
  end: THREE.Group
}

export interface Spring {
  node: THREE.Object3D
  /** 静止角度（绕 X） */
  rest: number
  /** 甩动幅度系数：越大越飘 */
  gain: number
  angle: number
  vel: number
}

export interface Rig {
  root: THREE.Group
  body: THREE.Group
  hips: THREE.Group
  spine: THREE.Group
  head: THREE.Group
  armL: Limb
  armR: Limb
  legL: Limb
  legR: Limb
  weapon: WeaponType
  /** 该斗士独占的材质 —— 受击泛红、淡出时只改他一个人 */
  materials: FighterMaterials
  /** 腿长（髋关节到脚底），pose 用它算 IK */
  legLength: number
  thigh: number
  shin: number
  /** 脚踝离地高度 */
  ankle: number
  /** 髋关节相对骨盆的高度偏移 */
  hipOffset: number
  hipsY: number
  /** 手里拿着的那件（投枪出手后要藏起来）；徒手为空 */
  held?: THREE.Object3D
  /** 个性：动作相位错开 + 精神头（0 沉稳 ~ 1 躁动），决定待机弹跳的幅度和快慢 */
  phase: number
  energy: number
  /**
   * 次级动作：盔缨、披风、长发。挂在一个枢轴上，跟着身体的运动弹簧式地甩。
   * 纯装饰 —— 状态在这里，每帧由 pose.ts 推进。
   */
  springs: Spring[]
  /** 上一帧头的位置（模型坐标），弹簧用来算速度 */
  springState?: { time: number; y: number; z: number }
  /** 当前材质上的泛红 / 淡出值 —— 没变就不重写材质 */
  tint: { flash: number; fade: number }
  /** 烘好的整体网格与描边网格 */
  mesh?: THREE.SkinnedMesh
  outline?: THREE.SkinnedMesh
}

/**
 * 种类决定法线和高光：皮肤、布、头发、木头 = 平滑（圆润的卡通体积）；
 * 金属、皮革护具 = 分面（硬朗）；polished = 抛光金属（平滑 + 金属高光，肌肉胸甲用）
 */
type Kind = 'matte' | 'metal' | 'cloth' | 'skin' | 'leather' | 'polished'

/**
 * 「材质」在这里只是颜色 + 种类的记号：烘焙时颜色写进顶点色，种类决定法线
 * （皮肤平滑、其余分面）和要不要金属高光。真正渲染的只有 toon.ts 里那一份材质。
 */
class Mats {
  private cache = new Map<string, THREE.MeshBasicMaterial>()
  get(color: string, kind: Kind = 'matte'): THREE.MeshBasicMaterial {
    const key = `${color}|${kind}`
    let m = this.cache.get(key)
    if (!m) {
      m = new THREE.MeshBasicMaterial({ color })
      m.userData.kind = kind
      this.cache.set(key, m)
    }
    return m
  }
  dispose() {
    for (const m of this.cache.values()) m.dispose()
  }
}

interface Place {
  p?: [number, number, number]
  r?: [number, number, number]
  s?: [number, number, number]
}

function part(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  { p, r, s }: Place = {},
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat)
  if (p) m.position.set(...p)
  if (r) m.rotation.set(...r)
  if (s) m.scale.set(...s)
  parent.add(m)
  return m
}

function joint(parent: THREE.Object3D, name: string, p: [number, number, number]): THREE.Group {
  const g = new THREE.Group()
  g.name = name
  g.position.set(...p)
  parent.add(g)
  return g
}

/** 低多边形圆柱：上下半径不同，默认 6 棱 */
const cyl = (rt: number, rb: number, h: number, seg = 10) =>
  new THREE.CylinderGeometry(rt, rb, h, seg, 1)

/** 半球帽：发型、头盔共用 */
const cap = (r: number, cover = 0.5, seg = 8) =>
  new THREE.SphereGeometry(r, seg, 5, 0, Math.PI * 2, 0, Math.PI * cover)

/**
 * 一节肢体：车床旋转出来的轮廓，中间鼓（肌肉），两头收圆。
 * 原点在关节，向 -Y 长 len；over 是往关节上方多伸出去的一截（插进上一节里，盖住接缝）。
 * profile 给 [沿长度的位置 0~1, 半径] 若干点。
 */
function limb(len: number, profile: [number, number][], over = 0, tail = 0, seg = 10) {
  const sorted = [...profile].sort((a, b) => b[0] - a[0])
  const first = sorted[sorted.length - 1][1]
  const last = sorted[0][1]
  const pts = [
    new THREE.Vector2(0.001, -len - tail),
    new THREE.Vector2(last * 0.7, -len - tail * 0.6),
    ...sorted.map(([u, r]) => new THREE.Vector2(r, -u * len)),
    new THREE.Vector2(first * 0.75, over * 0.6),
    new THREE.Vector2(0.001, over),
  ]
  return new THREE.LatheGeometry(pts, seg)
}

/** 凸包块面：按给定的点包出一块分面的体积（躯干、骨盆、鼻子都用它） */
function hull(points: [number, number, number][]): THREE.BufferGeometry {
  return new ConvexGeometry(points.map((p) => new THREE.Vector3(...p)))
}

/** 左右对称的点：给右半边，自动镜像出左半边（x=0 的点只留一个） */
function mirrorPts(half: [number, number, number][]): [number, number, number][] {
  const out: [number, number, number][] = []
  for (const [x, y, z] of half) {
    out.push([x, y, z])
    if (x !== 0) out.push([-x, y, z])
  }
  return out
}

function mix(a: string, b: string, t: number): string {
  return '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()
}

/** 肌肉胸甲那一档的抛光青铜（肩头三角肌包铜时也用） */
const polished3 = (mats: Mats) => mats.get('#B57A2E', 'polished')

/** 阵营色：我方蓝、敌方红。没有阵营时用文化布色 */
export const TEAM_COLOR = { blue: '#2F5FA8', red: '#A3242A' } as const

export function buildRig(look: FighterLook, weapon: WeaponType): Rig {
  const mats = new Mats()
  const skin = mats.get(mix(look.skin, '#7a3f22', 0.08), 'skin')
  const skinWarm = mats.get(mix(look.skin, '#b0402c', 0.14), 'skin')
  const skinShade = mats.get(mix(look.skin, '#2a160a', 0.3), 'skin')
  const hair = mats.get(look.hair)
  // 阵营色是全画面最饱和的颜色：腰布、披风、盾面、盔缨。文化色退到镶边
  const teamHex = look.team ? TEAM_COLOR[look.team] : look.cloth
  const cloth = mats.get(teamHex, 'cloth')
  const trim = mats.get(look.cloth, 'cloth')
  const leather = mats.get('#4A2C1A', 'leather')
  const leatherLight = mats.get(PALETTE.leatherLight, 'leather')
  const bronze = mats.get('#B57A2E', 'metal')
  const iron = mats.get('#6E7884', 'metal')
  const accent = look.team ? cloth : mats.get(look.accent)
  const dark = mats.get(PALETTE.ink)

  const B = look.bulk
  const F = look.female

  const root = new THREE.Group()
  root.name = 'fighter'
  root.scale.setScalar(look.height)
  const body = joint(root, 'body', [0, 0, 0])

  // ── 比例：5.5 头身，腿占 42% ─────────────────
  const thighLen = 0.37
  const shinLen = 0.37
  const footH = 0.07
  const hipOffset = -0.05
  const legLength = thighLen + shinLen + footH
  const hipsY = legLength - hipOffset
  const hips = joint(body, 'hips', [0, hipsY, 0])

  // 肩宽 = 3 个头宽，腰 = 1.5 个头宽（头宽约 0.3）
  const shoulderX = (F ? 0.28 : 0.33) * B
  const waistX = (F ? 0.17 : 0.2) * B
  const hipX = (F ? 0.21 : 0.19) * B

  // ── 骨盆：一块包着腰布的块面 + 前襟 + 腰带 ──
  part(
    hips,
    hull(
      mirrorPts([
        [waistX, 0.08, 0.13 * B],
        [waistX, 0.08, -0.12 * B],
        [hipX + 0.02, -0.04, 0.14 * B],
        [hipX + 0.02, -0.04, -0.14 * B],
        [0.1 * B, -0.16, 0.1 * B],
        [0.1 * B, -0.16, -0.1 * B],
        [0, -0.2, 0.06],
      ]),
    ),
    cloth,
  )
  // 前襟：一片有厚度的布，下沿镶文化色
  part(hips, new THREE.BoxGeometry(0.2 * B, 0.24, 0.03), cloth, {
    p: [0, -0.16, 0.135 * B],
    r: [-0.08, 0, 0],
  })
  part(hips, new THREE.BoxGeometry(0.205 * B, 0.035, 0.035), trim, {
    p: [0, -0.27, 0.145 * B],
    r: [-0.08, 0, 0],
  })
  // 宽皮腰带
  part(
    hips,
    cyl(waistX * 1.12, waistX * 1.12, 0.08, 10),
    look.armor >= 1 ? leather : leatherLight,
    {
      p: [0, 0.07, 0],
      s: [1, 1, 0.72],
    },
  )
  part(hips, new THREE.BoxGeometry(0.07, 0.06, 0.03), look.armor >= 2 ? bronze : iron, {
    p: [0, 0.07, 0.15 * B],
  })

  // ── 腿：大腿插进骨盆、小腿插进大腿，没有球关节 ──
  const legs = ([-1, 1] as const).map((side) => {
    const hip = joint(hips, side < 0 ? 'hipL' : 'hipR', [side * 0.11 * B, hipOffset, 0])
    part(
      hip,
      limb(
        thighLen,
        [
          [0, 0.11 * B],
          [0.3, 0.115 * B],
          [0.75, 0.085 * B],
          [1, 0.075 * B],
        ],
        0.08,
        0.05,
      ),
      skin,
    )
    const knee = joint(hip, side < 0 ? 'kneeL' : 'kneeR', [0, -thighLen, 0])
    // 小腿：腿肚子鼓在后上方，比之前粗 20%
    part(
      knee,
      limb(
        shinLen,
        [
          [0, 0.074 * B],
          [0.3, 0.095 * B],
          [0.7, 0.068 * B],
          [1, 0.058 * B],
        ],
        0.05,
        0.03,
      ),
      skin,
      { p: [0, 0, -0.008] },
    )
    // 护胫：二档以上青铜，一档只绑左腿（罗马式）
    if (look.armor >= 2 || (look.armor === 1 && side < 0)) {
      part(knee, cyl(0.1 * B, 0.075 * B, shinLen * 0.7, 8), look.armor >= 2 ? bronze : leather, {
        p: [0, -shinLen * 0.45, 0.012],
      })
    }
    const foot = joint(knee, side < 0 ? 'footL' : 'footR', [0, -shinLen, 0])
    // 大脚（1.4 倍）：楔形脚背 + 圆圆的一排脚趾前缘 + 凉鞋底
    part(
      foot,
      hull(
        mirrorPts([
          [0.055, 0.06, -0.07],
          [0.06, -footH + 0.01, -0.08],
          [0.05, 0.07, 0.03],
          [0.07, -footH + 0.01, 0.17],
          [0.065, -0.02, 0.17],
        ]),
      ),
      skin,
    )
    part(foot, new THREE.CylinderGeometry(0.03, 0.03, 0.13, 10), skin, {
      p: [0, -footH + 0.035, 0.185],
      r: [0, 0, Math.PI / 2],
      s: [1, 1, 1.2],
    })
    part(foot, new THREE.BoxGeometry(0.15, 0.022, 0.31), leather, { p: [0, -footH + 0.006, 0.06] })
    part(foot, cyl(0.068, 0.072, 0.05), leatherLight, { p: [0, 0.035, -0.01] })
    return { root: hip, mid: knee, end: foot }
  })

  // ── 躯干：块面的倒三角（胸大肌、背阔肌是平面，不是车床圆筒）──
  const spine = joint(hips, 'spine', [0, 0.06, 0])
  const sx = shoulderX
  part(
    spine,
    hull(
      mirrorPts([
        // 腰
        [waistX, 0.0, 0.13 * B],
        [waistX, 0.0, -0.12 * B],
        // 腹
        [waistX * 1.02, 0.18, 0.16 * B],
        [waistX * 1.05, 0.18, -0.13 * B],
        // 胸下沿：胸大肌的下边，最靠前
        [sx * 0.62, 0.32, 0.2 * B],
        [0, 0.31, 0.19 * B],
        // 腋下：背阔肌撑开
        [sx * 0.86, 0.36, 0.11 * B],
        [sx * 0.9, 0.36, -0.14 * B],
        // 胸上沿：肩头留给三角肌去撑，躯干在这里收圆
        [sx * 0.7, 0.47, 0.14 * B],
        [sx * 0.74, 0.47, -0.12 * B],
        // 斜方肌收到脖子
        [sx * 0.45, 0.57, 0.05],
        [sx * 0.45, 0.57, -0.09],
        [0.1, 0.63, 0.04],
        [0.1, 0.63, -0.08],
      ]),
    ),
    F ? cloth : skin,
  )
  if (F) {
    // 女性：束胸外露出锁骨和肩
    part(spine, cyl(sx * 0.8, waistX * 1.05, 0.2, 10), cloth, {
      p: [0, 0.4, 0.0],
      s: [1, 1, 0.75],
    })
  }
  if (look.armor === 1) {
    // 斜挎皮带
    part(spine, new THREE.BoxGeometry(0.07, 0.62, 0.36 * B), leather, {
      p: [0, 0.3, -0.005],
      r: [0, 0, 0.62],
    })
  }
  if (look.armor >= 3) {
    // 肌肉胸甲：腰部收窄的抛光青铜壳 + 两块弧面胸大肌 + 外翻的下摆
    const polished = polished3(mats)
    // 车出来的壳：下摆外翻 → 腰收窄 → 胸廓 → 收到领口，前后压扁
    const shell: [number, number][] = [
      [waistX * 1.42, 0.0],
      [waistX * 1.1, 0.06],
      [waistX * 1.06, 0.18],
      [sx * 0.84, 0.34],
      [sx * 0.8, 0.46],
      [sx * 0.55, 0.56],
      [0.13, 0.62],
    ]
    part(
      spine,
      new THREE.LatheGeometry(
        shell.map(([r, y]) => new THREE.Vector2(r, y)),
        16,
      ),
      polished,
      { s: [1, 1, 0.66] },
    )
    for (const px of [-1, 1]) {
      part(spine, new THREE.SphereGeometry(0.15 * B, 12, 8), polished, {
        p: [px * 0.1 * B, 0.37, 0.12 * B],
        s: [1.0, 0.7, 0.45],
        r: [0, 0, px * 0.12],
      })
    }
    // 披风：有厚度的一块布，挂在肩后
    const cape = joint(spine, 'cape', [0, 0.55, -0.16 * B])
    part(cape, new THREE.BoxGeometry(sx * 2.05, 1.0, 0.025, 1, 3, 1), cloth, {
      p: [0, -0.5, -0.02],
      r: [0.08, 0, 0],
    })
    part(cape, new THREE.BoxGeometry(sx * 2.07, 0.05, 0.03), trim, { p: [0, -0.99, -0.06] })
  }

  // ── 脖子（粗）和头：头放大，靠头盔、发型、胡子认人 ──
  part(spine, cyl(0.088 * B, 0.105 * B, 0.2), skin, { p: [0, 0.66, -0.01] })
  const head = joint(spine, 'head', [0, 0.71, 0])
  const skull = joint(head, 'skull', [0, 0, 0])
  // 头放大（约是 round3 的 1.2 倍）：远景里靠头盔、发型认人
  skull.scale.setScalar(1.42)
  buildHead(skull, look, mats, {
    skin,
    skinWarm,
    skinShade,
    hair,
    cloth,
    bronze,
    iron,
    accent,
    dark,
  })

  // ── 手臂：前臂比上臂粗，大拳头 ─────────────
  const upperLen = 0.3
  const foreLen = 0.28
  const arms = ([-1, 1] as const).map((side) => {
    const sh = joint(spine, side < 0 ? 'shoulderL' : 'shoulderR', [side * sx, 0.47, -0.01])
    // 三角肌：圆圆地包住肩头，跟着手臂转 —— 不再是方肩
    part(sh, new THREE.SphereGeometry(0.1 * B, 12, 9), look.armor >= 3 ? polished3(mats) : skin, {
      p: [-side * 0.012, -0.045, 0],
      s: [0.95, 1.3, 0.92],
    })
    // 三角肌并进上臂：整条胳膊是一体的轮廓，肩头圆而饱满
    part(
      sh,
      limb(
        upperLen,
        [
          [0, 0.1 * B],
          [0.2, 0.092 * B],
          [0.55, 0.075 * B],
          [1, 0.068 * B],
        ],
        0.07,
        0.05,
      ),
      skin,
    )
    const el = joint(sh, side < 0 ? 'elbowL' : 'elbowR', [0, -upperLen, 0])
    part(
      el,
      limb(
        foreLen,
        [
          [0, 0.074 * B],
          [0.25, 0.088 * B],
          [0.75, 0.07 * B],
          [1, 0.06 * B],
        ],
        0.05,
        0.02,
      ),
      skin,
    )
    // 右臂护臂（manica）：二档以上，分节的金属环
    if (side > 0 && look.armor >= 2) {
      for (let i = 0; i < 4; i++) {
        part(sh, cyl(0.09 * B, 0.085 * B, 0.07, 8), iron, { p: [0, -0.04 - i * 0.068, 0] })
      }
      part(el, cyl(0.095 * B, 0.075 * B, foreLen * 0.75, 8), iron, {
        p: [0, -foreLen * 0.45, 0],
      })
    } else if (look.armor >= 1) {
      // 皮护腕
      part(el, cyl(0.082 * B, 0.074 * B, 0.12, 8), leather, { p: [0, -foreLen * 0.78, 0] })
    }
    const hand = joint(el, side < 0 ? 'handL' : 'handR', [0, -foreLen, 0])
    // 连指手套形的大手（1.4 倍）：一整块圆滑的掌 + 单独一块拇指
    part(hand, new THREE.SphereGeometry(0.062, 12, 9), skin, {
      p: [0, -0.07, 0.005],
      s: [0.88, 1.18, 0.78],
    })
    part(hand, new THREE.CapsuleGeometry(0.022, 0.045, 4, 8), skin, {
      p: [-side * 0.045, -0.06, 0.03],
      r: [0.3, 0, -side * 0.5],
    })
    return { root: sh, mid: el, end: hand }
  })

  const rig: Rig = {
    root,
    body,
    hips,
    spine,
    head,
    armL: arms[0],
    armR: arms[1],
    legL: legs[0],
    legR: legs[1],
    weapon,
    materials: fighterMaterials(),
    legLength,
    thigh: thighLen,
    shin: shinLen,
    ankle: footH,
    hipOffset,
    hipsY,
    tint: { flash: 0, fade: 0 },
    phase: look.phase,
    energy: look.energy,
    springs: [],
  }
  head.traverse((o) => {
    if (o.name === 'crest') rig.springs.push({ node: o, rest: 0, gain: 0.6, angle: 0, vel: 0 })
    if (o.name === 'hair') rig.springs.push({ node: o, rest: 0, gain: 0.6, angle: 0, vel: 0 })
  })
  const cape = spine.getObjectByName('cape')
  if (cape) rig.springs.push({ node: cape, rest: 0, gain: 0.5, angle: 0, vel: 0 })

  buildWeapon(rig, weapon, {
    cloth,
    trim,
    bronze,
    iron,
    leather,
    wood: mats.get(PALETTE.wood),
    dark,
    accent,
    mats: (c, k) => mats.get(c, k),
  })
  bake(rig)
  mats.dispose()
  return rig
}

/**
 * 把摆好的零件烘成一个蒙皮网格：
 *   · 每个零件变换到模型坐标，顶点刚性绑在它的父关节上
 *   · 颜色进顶点色，并做「上亮下暗」的手绘渐变（上 +8%，下 -15%），等于免费的 AO
 *   · 皮肤保留平滑法线，其余零件拆成分面法线（硬朗的块面感）
 *   · 描边用同一份顶点，但合并重复点后重算平滑法线 —— 沿法线外扩时转角不会裂开
 */
function bake(rig: Rig): void {
  const { root } = rig
  root.updateMatrixWorld(true)
  const rootInv = root.matrixWorld.clone().invert()
  const bones: THREE.Object3D[] = []
  const meshes: THREE.Mesh[] = []
  root.traverse((o) => {
    if (o === root) return
    if (o instanceof THREE.Mesh) meshes.push(o)
    else bones.push(o)
  })
  const boneIndex = new Map(bones.map((b, i) => [b, i]))
  const geos: THREE.BufferGeometry[] = []
  const m4 = new THREE.Matrix4()
  for (const mesh of meshes) {
    const mat = mesh.material as THREE.MeshBasicMaterial
    const kind = mat.userData.kind as Kind
    const src = mesh.geometry.clone()
    for (const name of Object.keys(src.attributes)) {
      if (name !== 'position') src.deleteAttribute(name)
    }
    let g: THREE.BufferGeometry
    if (kind === 'metal' || kind === 'leather') {
      // 分面：每个三角形自己的法线
      g = src.index ? src.toNonIndexed() : src
      g.computeVertexNormals()
    } else {
      // 平滑：同位置的点合并后求平均法线，再拆回独立三角形以便合并
      const welded = mergeVertices(src, 1e-5)
      welded.computeVertexNormals()
      g = welded.toNonIndexed()
      welded.dispose()
    }
    if (g !== src) src.dispose()
    // 顶点渐变按零件自己的高度算
    g.computeBoundingBox()
    const bb = g.boundingBox!
    const span = Math.max(1e-4, bb.max.y - bb.min.y)
    const pos = g.attributes.position
    const n = pos.count
    const color = new Float32Array(n * 3)
    const metal = new Float32Array(n)
    const skinIdx = new Uint16Array(n * 4)
    const skinW = new Float32Array(n * 4)
    const bi = boneIndex.get(mesh.parent!) ?? 0
    for (let i = 0; i < n; i++) {
      const u = (pos.getY(i) - bb.min.y) / span
      const f = 0.85 + 0.23 * u
      color[i * 3] = mat.color.r * f
      color[i * 3 + 1] = mat.color.g * f
      color[i * 3 + 2] = mat.color.b * f
      metal[i] = kind === 'metal' || kind === 'polished' ? 1 : 0
      skinIdx[i * 4] = bi
      skinW[i * 4] = 1
    }
    g.setAttribute('color', new THREE.BufferAttribute(color, 3))
    g.setAttribute('aMetal', new THREE.BufferAttribute(metal, 1))
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIdx, 4))
    g.setAttribute('skinWeight', new THREE.BufferAttribute(skinW, 4))
    m4.multiplyMatrices(rootInv, mesh.matrixWorld)
    g.applyMatrix4(m4)
    geos.push(g)
  }
  const merged = mergeGeometries(geos)!
  for (const g of geos) g.dispose()
  for (const mesh of meshes) {
    mesh.geometry.dispose()
    mesh.removeFromParent()
  }

  // 描边几何：去掉法线、合并重复点、重算平滑法线
  const ol = new THREE.BufferGeometry()
  for (const name of ['position', 'color', 'skinIndex', 'skinWeight']) {
    ol.setAttribute(name, merged.attributes[name].clone())
  }
  const outlineGeo = mergeVertices(ol, 1e-4)
  ol.dispose()
  outlineGeo.computeVertexNormals()

  const skeleton = new THREE.Skeleton(bones as THREE.Bone[])
  const mesh = new THREE.SkinnedMesh(merged, rig.materials.body)
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  const outline = new THREE.SkinnedMesh(outlineGeo, rig.materials.outline)
  outline.frustumCulled = false
  root.add(mesh, outline)
  root.updateMatrixWorld(true)
  mesh.bind(skeleton)
  outline.bind(skeleton, mesh.bindMatrix)
  rig.mesh = mesh
  rig.outline = outline
}

interface HeadMats {
  skin: THREE.Material
  skinWarm: THREE.Material
  skinShade: THREE.Material
  hair: THREE.Material
  cloth: THREE.Material
  bronze: THREE.Material
  iron: THREE.Material
  accent: THREE.Material
  dark: THREE.Material
}

/**
 * 五官：眉骨压着眼窝、鼻梁、颧骨、嘴、下巴。全是几块小几何体，
 * 但有了眉骨的阴影和鼻子的侧光，远看就是一张「有表情的脸」而不是个蛋。
 */
function buildFace(
  head: THREE.Group,
  look: FighterLook,
  mats: Mats,
  m: HeadMats,
  R: number,
  cy: number,
): void {
  const z = R * 1.0
  // 眉骨：一整条往前凸，眼窝就自然落在它的阴影里
  part(head, new THREE.BoxGeometry(0.15, 0.026, 0.04), m.skin, {
    p: [0, cy + 0.04, z - 0.02],
    r: [-0.25, 0, 0],
  })
  const glint = mats.get('#fff4dc')
  const eyeShade = mats.get(mix(look.skin, '#1a0c06', 0.62), 'skin')
  // 眼睛 = 眉骨下的一道暗影（深肤色，不是黑色贴片）+ 一个小高光点：远看是「眼神」
  for (const sx of [-1, 1]) {
    part(head, new THREE.SphereGeometry(0.026, 10, 6), eyeShade, {
      p: [sx * 0.04, cy + 0.017, z - 0.014],
      s: [1.15, 0.5, 0.5],
    })
    part(head, new THREE.SphereGeometry(0.0035, 6, 4), glint, {
      p: [sx * 0.038, cy + 0.018, z - 0.004],
    })
    // 眉毛：嵌在眉骨上，内低外高，皱着
    part(head, new THREE.BoxGeometry(0.056, 0.016, 0.02), m.hair, {
      p: [sx * 0.044, cy + 0.045, z - 0.006],
      r: [-0.25, 0, sx * 0.2],
    })
    // 颧骨
    part(head, new THREE.SphereGeometry(0.022, 7, 5), m.skin, {
      p: [sx * 0.056, cy - 0.016, z - 0.04],
      s: [1, 0.6, 0.8],
    })
  }
  // 鼻子：上窄下宽的楔子，鼻尖往前探
  part(head, new THREE.ConeGeometry(0.026, 0.07, 4), m.skinWarm, {
    p: [0, cy - 0.008, z + 0.004],
    r: [-0.3, Math.PI / 4, 0],
    s: [1, 1, 0.8],
  })
  // 嘴
  part(head, new THREE.BoxGeometry(0.036, 0.005, 0.01), mats.get('#8a3a2c'), {
    p: [0, cy - 0.056, z - 0.014],
  })
  // 下巴：男的方、女的尖
  part(head, new THREE.SphereGeometry(0.032, 8, 6), m.skin, {
    p: [0, cy - 0.088, z - 0.054],
    s: look.female ? [0.8, 0.8, 0.8] : [1.3, 0.8, 0.9],
  })
  // 唇上胡：大胡子、山羊胡都配一撇
  if (look.beard === 'full' || look.beard === 'goatee') {
    // 唇上胡嵌进脸里，和下面的胡子连成一块
    part(head, new THREE.BoxGeometry(0.08, 0.02, 0.03), m.hair, {
      p: [0, cy - 0.044, z - 0.018],
      r: [0.2, 0, 0],
    })
  }
}

function buildHead(head: THREE.Group, look: FighterLook, mats: Mats, m: HeadMats): void {
  const R = 0.12
  const cy = 0.1
  // 头：平滑的椭球，下巴略收
  part(head, new THREE.SphereGeometry(R, 14, 10), m.skin, {
    p: [0, cy, 0],
    s: [look.female ? 0.9 : 0.95, 1.12, 1.02],
  })
  const masked = look.headgear === 'mask'
  if (!masked) buildFace(head, look, mats, m, R, cy)
  for (const sx of [-1, 1]) {
    part(head, new THREE.SphereGeometry(0.024, 6, 5), m.skinWarm, {
      p: [sx * R * 0.93, cy - 0.005, -0.005],
      s: [0.5, 1.2, 0.9],
    })
  }
  if (look.scar) {
    part(head, new THREE.BoxGeometry(0.005, 0.05, 0.006), m.skinShade, {
      p: [0.05, cy - 0.045, R * 0.86],
      r: [0, 0.5, 0.35],
    })
  }

  // 胡子
  if (look.beard === 'stubble') {
    part(head, cap(R * 0.97, 0.5, 9), m.skinShade, {
      p: [0, cy - 0.064, 0.006],
      r: [Math.PI, 0, 0],
      s: [1, 0.85, 1],
    })
  } else if (look.beard === 'goatee') {
    part(head, new THREE.ConeGeometry(0.03, 0.07, 5), m.hair, {
      p: [0, cy - 0.12, R * 0.62],
      r: [Math.PI - 0.3, 0, 0],
    })
  } else if (look.beard === 'full') {
    // 大胡子：从嘴下沿往下包住下巴和腮帮，嘴还露在外面
    part(head, cap(R * 0.94, 0.5, 9), m.hair, {
      p: [0, cy - 0.062, 0.014],
      r: [Math.PI, 0, 0],
      s: [1.02, 0.95, 1.0],
    })
  }

  const helmet = ['roman', 'crested', 'horned', 'mask'].includes(look.headgear)
  const hood = look.headgear === 'hood'
  const turban = look.headgear === 'turban'

  // 头发：被头盔 / 兜帽 / 头巾盖住的部分不画，长发辫子还是从后面露出来
  if (!helmet && !hood && !turban && look.hairStyle !== 'bald') {
    if (look.hairStyle === 'mohawk') {
      part(head, new THREE.BoxGeometry(0.035, 0.07, 0.24), m.hair, { p: [0, cy + 0.11, -0.01] })
    } else {
      // 发帽的缩放跟头一致（头是拉长的二十面体），否则头皮会从头发里戳出来
      part(head, cap(R * 1.09, 0.5, 9), m.hair, {
        p: [0, cy + 0.012, -0.012],
        r: [-0.25, 0, 0],
        s: [1.0, 1.16, 1.06],
      })
    }
  }
  // 长发、辫子挂在后脑一个枢轴上，跑动、挨打时会甩
  if (look.hairStyle === 'long' || look.hairStyle === 'braids') {
    const pivot = joint(head, 'hair', [0, cy + 0.04, -0.08])
    if (look.hairStyle === 'long') {
      part(pivot, new THREE.BoxGeometry(0.2, 0.28, 0.05), m.hair, { p: [0, -0.13, -0.01] })
    } else {
      for (const sx of [-1, 1]) {
        part(pivot, cyl(0.024, 0.016, 0.32, 5), m.hair, { p: [sx * 0.08, -0.2, 0.02] })
      }
    }
  } else if (look.hairStyle === 'bun' && !helmet && !hood) {
    part(head, new THREE.IcosahedronGeometry(0.05, 0), m.hair, { p: [0, cy + 0.08, -0.1] })
  }

  // 头饰
  switch (look.headgear) {
    case 'roman':
    case 'crested': {
      part(head, cap(R * 1.16, 0.5, 9), m.bronze, { p: [0, cy + 0.01, 0] })
      // 帽檐：后面宽、前面窄 —— 盖斗士盔的样子
      part(head, cyl(R * 1.45, R * 1.45, 0.014, 9), m.bronze, {
        p: [0, cy + 0.0, -0.02],
        s: [1, 1, 1.1],
      })
      for (const sx of [-1, 1]) {
        part(head, new THREE.BoxGeometry(0.014, 0.09, 0.07), m.bronze, {
          p: [sx * R * 1.08, cy - 0.04, 0.03],
        })
      }
      const crestH = look.headgear === 'crested' ? 0.12 : 0.05
      // 盔缨挂在盔顶，跟着头甩
      const crest = joint(head, 'crest', [0, cy + R * 1.1, -0.01])
      part(crest, new THREE.BoxGeometry(0.035, crestH, 0.24), m.accent, { p: [0, crestH / 2, 0] })
      if (look.headgear === 'crested') {
        // 后面拖一束马鬃
        part(crest, new THREE.BoxGeometry(0.03, 0.16, 0.05), m.accent, {
          p: [0, -0.02, -0.14],
          r: [0.5, 0, 0],
        })
      }
      break
    }
    case 'horned':
      part(head, cap(R * 1.14, 0.5, 8), m.iron, { p: [0, cy + 0.01, 0] })
      for (const sx of [-1, 1]) {
        part(head, new THREE.ConeGeometry(0.028, 0.17, 5), mats.get(PALETTE.parchment), {
          p: [sx * 0.13, cy + 0.08, 0],
          r: [0, 0, -sx * 0.9],
        })
      }
      break
    case 'mask':
      part(head, cap(R * 1.15, 0.55, 8), m.bronze, { p: [0, cy + 0.01, 0] })
      part(head, new THREE.BoxGeometry(0.2, 0.17, 0.03), m.bronze, { p: [0, cy - 0.01, R * 1.03] })
      part(head, new THREE.BoxGeometry(0.15, 0.018, 0.01), m.dark, {
        p: [0, cy + 0.025, R * 1.05 + 0.012],
      })
      break
    case 'hood':
      // 兜帽往后披，脸整个露出来
      part(head, new THREE.ConeGeometry(0.16, 0.34, 7, 1, true), m.cloth, {
        p: [0, cy + 0.04, -0.1],
        r: [-0.55, 0, 0],
      })
      part(head, cap(R * 1.12, 0.55, 9), m.cloth, { p: [0, cy + 0.0, -0.02], r: [-0.6, 0, 0] })
      break
    case 'circlet':
      part(head, new THREE.TorusGeometry(R * 1.02, 0.011, 4, 12), m.bronze, {
        p: [0, cy + 0.05, 0],
        r: [Math.PI / 2, 0, 0],
      })
      break
    case 'turban':
      part(head, new THREE.TorusGeometry(R * 0.95, 0.042, 5, 10), m.cloth, {
        p: [0, cy + 0.07, -0.005],
        r: [Math.PI / 2 - 0.12, 0, 0],
      })
      part(head, cap(R * 1.05, 0.5, 8), m.cloth, { p: [0, cy + 0.06, -0.01] })
      break
    case 'none':
      break
  }
}

/** 释放一具模型的几何体与材质。战斗结束、工坊重抽时调用。 */
export function disposeRig(rig: Rig): void {
  rig.mesh?.geometry.dispose()
  rig.outline?.geometry.dispose()
  rig.mesh?.skeleton.dispose()
  rig.materials.body.dispose()
  rig.materials.outline.dispose()
}
