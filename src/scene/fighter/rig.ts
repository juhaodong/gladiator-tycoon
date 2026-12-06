// 斗士的 3D 模型 —— 全部用代码拼出来，没有任何外部模型文件。
//
// 造型方向：二次元赛璐璐 —— 7.5 头身、长腿（占身高 50%）、宽肩细腰厚胸、五指手；
// 棱角分明的漫画头（椭球法线 + 代码画的脸部贴图，见 face.ts）；发束头发是主要剪影。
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
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

import type { WeaponType } from '../../data/weapons'
import { fighterMaterials, shadeOf, SILHOUETTE, TEAM_RIM, type FighterMaterials } from '../toon'
import {
  FACE_ANG,
  FACE_Y0,
  FACE_YS,
  faceShapeOf,
  beardTexture,
  faceTexture,
  jawOf,
  TORSO_HT,
  TORSO_W,
  torsoTexture,
  type NoseShape,
} from './face'
import { buildHelmet, buildKit, gearOf, kitMats, type Gear, type KitCtx, type KitMats } from './kit'
import type { FighterLook } from './look'
import {
  cap,
  cyl,
  hull,
  joint,
  limb,
  loft,
  Mats,
  metalCode,
  mirrorPts,
  mix,
  part,
  strand,
  type Kind,
} from './parts'
import { buildWeapon, drawBowString } from './weapons'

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
  /** 五指手（拳斗士没有，手包在拳套里） */
  hands: Hand[]
  weapon: WeaponType
  /** 该斗士独占的材质 —— 受击泛红、淡出时只改他一个人 */
  materials: FighterMaterials
  /** 不进烘焙的贴花网格（脸）：跟着关节走，淡出时一起改透明度 */
  decals: THREE.Mesh[]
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
  /** 右手那件武器的尖：刀光拖尾画到这里 */
  tip?: THREE.Object3D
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

/** 阵营色：我方钴蓝、敌方朱红。没有阵营时用文化布色 */
export const TEAM_COLOR = { blue: '#2F6BFF', red: '#E8343A' } as const
/** 配色：金、墨黑 */
export const GOLD = '#F5C451'
export const INK = '#1A1420'

/** 躯干高度（腰到脖子根，脊柱坐标） */
export const TORSO_H = 0.54
/**
 * 躯干整体拉长 10%：脊柱节点在 Y 上放大，躯干、衣甲跟着变长；
 * 肩、头前面各垫一层反缩放的节点，手臂和头不会被拉变形（kit.ts 的高度常数照旧按脊柱坐标写）
 */
export const TORSO_STRETCH = 1.1

/**
 * 躯干：分层截面 → 竖向、环向都用 Catmull-Rom 插成光滑曲面（平滑法线，没有硬折边）。
 * 7.5 头身的倒三角：细腰、厚胸、宽肩，斜方肌从脖子斜下到肩。
 * 衣服、背心、胸甲是同一个曲面往外撑一圈、截一段高度 —— 永远贴身。
 * 层：[高度, 半宽(×肩宽或腰宽), 前沿 z(×B), 后沿 z(×B)]
 */
const TORSO_LAYERS: [number, (sx: number, wx: number) => number, number, number][] = [
  [0, (_s, w) => w * 1.04, 0.11, -0.1],
  [0.12, (_s, w) => w * 0.96, 0.11, -0.1],
  [0.24, (s) => s * 0.74, 0.14, -0.115],
  [0.33, (s) => s * 0.86, 0.155, -0.12],
  [0.41, (s) => s * 0.84, 0.125, -0.115],
  [0.49, (s) => s * 0.6, 0.07, -0.09],
  [0.54, () => 0.085, 0.045, -0.06],
]

/** 一层的截面：12 个点按角度绕一圈（前中 → 右 → 后中 → 左） */
function torsoRing(x: number, zf: number, zb: number, y: number): THREE.Vector3[] {
  const zc = (zf + zb) / 2
  const right: [number, number][] = [
    [0.55 * x, zf * 0.97],
    [0.88 * x, zf * 0.72 + zc * 0.28],
    [x, zc],
    [0.88 * x, zb * 0.72 + zc * 0.28],
    [0.55 * x, zb * 0.97],
  ]
  const pts: [number, number][] = [
    [0, zf],
    ...right,
    [0, zb],
    ...right.reverse().map(([a, z]) => [-a, z] as [number, number]),
  ]
  return pts.map(([px, pz]) => new THREE.Vector3(px, y, pz))
}

function torsoSurface(sx: number, wx: number, B: number) {
  const layers = TORSO_LAYERS.map(([y, fx, f, b]) => torsoRing(fx(sx, wx), f * B, b * B, y))
  // 每个角度一条竖向曲线，密采样后按高度查
  const dense = layers[0].map((_, j) => {
    const c = new THREE.CatmullRomCurve3(
      layers.map((l) => l[j]),
      false,
      'centripetal',
    )
    return c.getPoints(60)
  })
  const ringAt = (y: number): THREE.Vector3[] =>
    dense.map((col) => {
      for (let k = 0; k < col.length - 1; k++) {
        const a = col[k]
        const b = col[k + 1]
        if ((y >= a.y && y <= b.y) || k === col.length - 2) {
          const t = b.y === a.y ? 0 : Math.min(1, Math.max(0, (y - a.y) / (b.y - a.y)))
          return a.clone().lerp(b, t)
        }
      }
      return col[col.length - 1].clone()
    })
  return (grow: number, yMin: number, yMax: number, zGrow = grow) => {
    const nY = Math.max(2, Math.round((yMax - yMin) / 0.07))
    const rings: THREE.Vector3[][] = []
    for (let i = 0; i <= nY; i++) {
      const y = yMin + ((yMax - yMin) * i) / nY
      const ring = new THREE.CatmullRomCurve3(ringAt(y), true, 'centripetal')
        .getPoints(12)
        .slice(0, 12)
      rings.push(
        ring.map(
          (p) =>
            new THREE.Vector3(
              p.x * grow,
              y,
              p.z * zGrow + (p.z > 0 ? 0.003 : -0.003) * (grow > 1 ? 1 : 0),
            ),
        ),
      )
    }
    return loft(rings)
  }
}

/** 手指：两节四指 + 一节拇指，都是关节（pose / 定格姿势可以握拳或张开） */
export interface Hand {
  f1: THREE.Group
  f2: THREE.Group
  thumb: THREE.Group
  side: -1 | 1
}

/** 握拳（握武器）/ 张开（伸手、指向）。open 0 = 握紧，1 = 张开 */
export function setHand(h: Hand, open: number): void {
  const curl = 1 - open
  h.f1.rotation.set(0, 0, -h.side * (0.15 + 1.45 * curl))
  h.f2.rotation.set(0, 0, -h.side * (0.1 + 1.5 * curl))
  h.thumb.rotation.set(0.25 + 0.6 * curl, 0, -h.side * (0.35 + 0.55 * curl))
}

export function buildRig(look: FighterLook, weapon: WeaponType): Rig {
  const mats = new Mats()
  const teamHex = look.team ? TEAM_COLOR[look.team] : look.cloth
  const km: KitMats = kitMats(mats, look, teamHex)
  const { skin } = km

  const B = look.bulk
  const F = look.female
  const gear: Gear = gearOf(weapon)

  const root = new THREE.Group()
  root.name = 'fighter'
  root.userData.fighter = true // 冲击帧把它压成剪影、不藏
  root.scale.setScalar(look.height)
  const body = joint(root, 'body', [0, 0, 0])

  // ── 比例：7.5 头身，腿占身高 50% ─────────────────
  const thighLen = 0.43
  const shinLen = 0.43
  const footH = 0.065
  const hipOffset = -0.05
  const legLength = thighLen + shinLen + footH
  const hipsY = legLength - hipOffset
  const hips = joint(body, 'hips', [0, hipsY, 0])

  // 肩宽 = 2.6 个头宽（头宽约 0.21），细腰
  const shoulderX = (F ? 0.176 : 0.214) * B
  const waistX = (F ? 0.112 : 0.128) * B
  const hipX = (F ? 0.152 : 0.135) * B

  // ── 骨盆 ──
  const pelvisPts = mirrorPts([
    [waistX * 1.02, 0.08, 0.11 * B],
    [waistX * 1.02, 0.08, -0.1 * B],
    [hipX + 0.015, -0.04, 0.115 * B],
    [hipX + 0.015, -0.04, -0.12 * B],
    [0.08 * B, -0.15, 0.085 * B],
    [0.08 * B, -0.15, -0.085 * B],
    [0, -0.18, 0.05],
  ])
  part(hips, hull(pelvisPts), km.cloth)

  // ── 腿：长、直，大腿插进骨盆、小腿插进大腿 ──
  const legs = ([-1, 1] as const).map((side) => {
    const hip = joint(hips, side < 0 ? 'hipL' : 'hipR', [side * 0.085 * B, hipOffset, 0])
    part(hip, limb(thighLen, THIGH_P(B, F), 0.07, 0.05), skin).userData.bare = true
    const knee = joint(hip, side < 0 ? 'kneeL' : 'kneeR', [0, -thighLen, 0])
    part(knee, limb(shinLen, SHIN_P(B), 0.05, 0.03), skin, {
      p: [0, 0, -0.006],
    }).userData.bare = true
    const foot = joint(knee, side < 0 ? 'footL' : 'footR', [0, -shinLen, 0])
    // 脚：小一号的楔形脚背（前脚掌收窄）+ 薄鞋底；脚背压低，露出脚踝
    part(
      foot,
      hull(
        mirrorPts([
          [0.03, 0.02, -0.045],
          [0.034, -footH + 0.008, -0.05],
          [0.03, 0.03, 0.01],
          [0.034, -footH + 0.008, 0.1],
          [0.022, -0.035, 0.115],
        ]),
      ),
      skin,
    )
    part(foot, new THREE.BoxGeometry(0.078, 0.016, 0.185), km.leather, {
      p: [0, -footH + 0.006, 0.03],
    })
    // 凉鞋带：两道墨线横过脚背（三棱的细杆，省面）
    for (const [z, y, w] of [
      [0.07, -0.04, 0.072],
      [0.015, -0.012, 0.074],
    ] as const) {
      part(foot, new THREE.CylinderGeometry(0.007, 0.007, w, 3, 1, true), km.ink, {
        p: [0, y, z],
        r: [0, 0, Math.PI / 2],
      })
    }
    return { root: hip, mid: knee, end: foot }
  })

  // ── 躯干 ──
  const spine = joint(hips, 'spine', [0, 0.06, 0])
  spine.scale.set(1, TORSO_STRETCH, 1)
  /** 挂在脊柱上、但不跟着拉长的关节：先垫一层反缩放 */
  const upright = (name: string, pos: [number, number, number]) => {
    const fix = joint(spine, name + 'Fix', pos)
    fix.scale.set(1, 1 / TORSO_STRETCH, 1)
    return joint(fix, name, [0, 0, 0])
  }
  const sx = shoulderX
  const torso = torsoSurface(sx, waistX, B)
  part(spine, torso(1, 0, TORSO_H), skin).userData.torso = true
  if (F && gear !== 'murmillo' && gear !== 'thraex') {
    // 女性：束胸（各流派的上衣会再盖一层）
    part(spine, cyl(sx * 0.78, waistX * 1.1, 0.16, 10), km.cloth, {
      p: [0, 0.33, 0.0],
      s: [1, 1, 0.8],
    })
  }

  // ── 脖子（粗短有力）和头 ──
  // 脖子：粗，胸锁乳突肌从耳后斜到锁骨（下粗上细的锥）
  part(spine, cyl(0.062 * B * (F ? 0.8 : 1), 0.084 * B * (F ? 0.8 : 1), 0.15, 8), skin, {
    p: [0, 0.565, -0.005],
  })
  const head = upright('head', [0, 0.6, 0])
  const skull = joint(head, 'skull', [0, 0, 0])
  skull.scale.setScalar(HEAD_SCALE)

  // ── 手臂：修长，五指手 ─────────────
  const upperLen = 0.29
  const foreLen = 0.26
  const hands: Hand[] = []
  const arms = ([-1, 1] as const).map((side) => {
    const sh = upright(side < 0 ? 'shoulderL' : 'shoulderR', [side * sx, 0.43, -0.01])
    // 三角肌：厚实地包住肩头，跟着手臂转
    part(sh, new THREE.SphereGeometry(0.086 * B * (F ? 0.85 : 1), 7, 4), skin, {
      p: [side * 0.004, -0.04, 0],
      s: [1.0, 1.35, 0.98],
    })
    part(sh, limb(upperLen, UPPER_P(B, F), 0.06, 0.04), skin).userData.bare = true
    const el = joint(sh, side < 0 ? 'elbowL' : 'elbowR', [0, -upperLen, 0])
    part(el, limb(foreLen, FORE_P(B, F), 0.04, 0.02), skin).userData.bare = true
    const hand = joint(el, side < 0 ? 'handL' : 'handR', [0, -foreLen, 0])
    if (gear !== 'pugil') hands.push(buildHand(hand, side, skin))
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
    hands,
    weapon,
    materials: fighterMaterials(look.team ? TEAM_RIM[look.team] : '#9FC4FF'),
    decals: [],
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

  const ctx: KitCtx = {
    look,
    gear,
    tier: look.armor,
    mats,
    m: km,
    rig,
    skull,
    dims: {
      B,
      F,
      sx,
      waistX,
      hipX,
      thigh: thighLen,
      shin: shinLen,
      upper: upperLen,
      fore: foreLen,
      footH,
    },
    teamHex,
    torso,
    coverTorso: (yMax) => {
      // 衣服盖住了下面一整段：光肉只留领口以上（省面数，也不会从衣服里戳出来）
      const m = spine.children.find((c) => c.userData.torso) as THREE.Mesh | undefined
      if (!m) return
      m.geometry.dispose()
      m.geometry = torso(1, Math.max(0, yMax - 0.06), TORSO_H)
    },
    pelvis: (grow, extraDrop) =>
      hull(pelvisPts.map(([x, y, z]) => [x * grow, y < 0 ? y - extraDrop : y + 0.01, z * grow])),
  }
  buildHead(skull, ctx)
  buildKit(ctx)
  // 赤膊的流派：腹肌、胸肌下缘用排线画在躯干上（衣服盖住的地方被挡掉）
  const bareChest =
    gear === 'pugil' || gear === 'barbarian' || (gear === 'murmillo' && look.armor < 3)
  if (bareChest && SILHOUETTE.value === 0 && typeof document !== 'undefined') {
    const tex = torsoTexture(INK, F)
    const tm = spine.children.find((c) => c.userData.torso) as THREE.Mesh | undefined
    if (tex && tm) {
      const decal = torsoDecal(tm.geometry, tex)
      spine.add(decal)
      rig.decals.push(decal)
    }
  }

  for (const o of rig.root.getObjectsByProperty('isGroup', true)) {
    const n = o.name
    if (n === 'crest') rig.springs.push({ node: o, rest: 0, gain: 0.6, angle: 0, vel: 0 })
    else if (n === 'hair' || n === 'ribbon')
      rig.springs.push({
        node: o,
        rest: n === 'ribbon' ? 0.06 : 0.1,
        gain: n === 'ribbon' ? 1.6 : 0.6,
        angle: 0,
        vel: 0,
      })
    else if (n === 'cape') rig.springs.push({ node: o, rest: 0, gain: 0.5, angle: 0, vel: 0 })
    else if (n === 'flap') rig.springs.push({ node: o, rest: 0, gain: 0.25, angle: 0, vel: 0 })
  }

  buildWeapon(rig, weapon, ctx)
  // 拿着东西的手握拳，空手半张
  for (const h of hands) {
    const end = h.side < 0 ? rig.armL.end : rig.armR.end
    const holding = end.children.some((c) => c.name === 'weapon')
    setHand(h, holding ? 0 : 0.45)
  }
  bake(rig)
  drawBowString(rig.held, null) // 箭收起来（烘焙时要是 0 缩放，绑定矩阵就求不了逆）
  mats.dispose()
  return rig
}

// 肢体轮廓：[沿长度 0~1, 半径]。修长、肌肉起伏清楚；kit.ts 的袖子裤腿按同一份轮廓往外撑
// 肢体轮廓：[沿长度 0~1, 半径]。结实、肌肉起伏清楚（股四头肌、小腿肚、二头肌、前臂），
// 平滑法线；kit.ts 的袖子裤腿按同一份轮廓往外撑
export const THIGH_P = (B: number, F = false): [number, number][] => {
  const k = F ? 0.95 : 1
  return [
    [0, 0.096 * B * k],
    [0.2, 0.102 * B * k],
    [0.45, 0.09 * B * k],
    [0.75, 0.07 * B * k],
    [0.9, 0.058 * B * k],
    [1, 0.049 * B * k],
  ]
}
export const SHIN_P = (B: number): [number, number][] => [
  [0, 0.05 * B],
  [0.24, 0.074 * B],
  [0.42, 0.066 * B],
  [0.72, 0.044 * B],
  [1, 0.033 * B],
]
export const UPPER_P = (B: number, F = false): [number, number][] => {
  const k = F ? 0.84 : 1
  return [
    [0, 0.074 * B * k],
    [0.22, 0.074 * B * k],
    [0.5, 0.066 * B * k],
    [0.82, 0.053 * B * k],
    [1, 0.049 * B * k],
  ]
}
export const FORE_P = (B: number, F = false): [number, number][] => {
  const k = F ? 0.86 : 1
  return [
    [0, 0.056 * B * k],
    [0.2, 0.064 * B * k],
    [0.8, 0.042 * B * k],
    [1, 0.037 * B * k],
  ]
}

/**
 * 五指手：手掌一块、四指一组（两节）、拇指单独一组。手掌朝身体内侧，
 * 握东西时四指绕着前方的握把（手关节 y=-0.07 处）卷起来，拇指压在外面。
 */
function buildHand(hand: THREE.Group, side: -1 | 1, skin: THREE.Material): Hand {
  const s = side
  // 手掌：外侧厚、指根宽
  part(
    hand,
    hull(
      [
        [0.012, 0.0, -0.028],
        [0.012, 0.0, 0.028],
        [0.032, -0.012, -0.03],
        [0.032, -0.012, 0.03],
        [0.03, -0.085, -0.036],
        [0.03, -0.085, 0.036],
        [0.008, -0.085, -0.034],
        [0.008, -0.085, 0.034],
        [0.004, -0.02, 0.0],
      ].map(([x, y, z]) => [x * s, y, z] as [number, number, number]),
    ),
    skin,
    { p: [s * 0.004, 0, 0] },
  )
  const f1 = joint(hand, 'finger1', [s * 0.022, -0.085, 0])
  const f2 = joint(f1, 'finger2', [0, -0.042, 0])
  const fingers = (len: number, parent: THREE.Group) => {
    for (let i = 0; i < 4; i++) {
      const z = (i - 1.5) * 0.0185
      const l = len * (i === 0 || i === 3 ? 0.86 : 1)
      part(parent, new THREE.BoxGeometry(0.022, l, 0.0165), skin, { p: [0, -l / 2, z] })
    }
  }
  fingers(0.045, f1)
  // 第二节：四个指尖并成一块（远看分不出，省面数）
  part(f2, new THREE.BoxGeometry(0.02, 0.04, 0.072), skin, { p: [0, -0.02, 0] })
  const thumb = joint(hand, 'thumb', [s * 0.01, -0.025, 0.03])
  part(thumb, new THREE.BoxGeometry(0.022, 0.06, 0.02), skin, { p: [0, -0.03, 0.004] })
  return { f1, f2, thumb, side }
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
    if (o instanceof THREE.Mesh) {
      if (!o.userData.keep) meshes.push(o)
    } else bones.push(o)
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
    if (mesh.userData.ellipsoid) {
      // 头、鼻子、耳朵：法线换成椭球的 —— 脸上没有杂乱的块面明暗
      g = src.index ? src.toNonIndexed() : src
      const p = g.attributes.position
      const nrm = new Float32Array(p.count * 3)
      const v = new THREE.Vector3()
      const nn = new THREE.Vector3()
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i)
        // 零件自己的坐标 → 头骨坐标（耳朵有位移缩放）
        v.applyMatrix4(mesh.matrix)
        ellipsoidNormal(v, nn)
        nrm.set([nn.x, nn.y, nn.z], i * 3)
      }
      // 法线要回到零件自己的坐标里，下面 applyMatrix4 会再整体变换一次
      const inv = new THREE.Matrix3().getNormalMatrix(mesh.matrix).invert()
      for (let i = 0; i < p.count; i++) {
        nn.fromArray(nrm, i * 3)
          .applyMatrix3(inv)
          .normalize()
        nrm.set([nn.x, nn.y, nn.z], i * 3)
      }
      g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3))
    } else if (kind === 'metal' || kind === 'leather' || kind === 'glow') {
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
    const shade = new Float32Array(n * 3)
    const sh = shadeOf(mat.color, kind)
    const metal = new Float32Array(n)
    const skinIdx = new Uint16Array(n * 4)
    const skinW = new Float32Array(n * 4)
    const bi = boneIndex.get(mesh.parent!) ?? 0
    const code = mesh.userData.ellipsoid === true ? 6 : metalCode(kind, mat.color)
    for (let i = 0; i < n; i++) {
      const u = (pos.getY(i) - bb.min.y) / span
      // 赛璐璐：色块要干净，只留很轻的上亮下暗
      const f = 0.96 + 0.06 * u
      color[i * 3] = mat.color.r * f
      color[i * 3 + 1] = mat.color.g * f
      color[i * 3 + 2] = mat.color.b * f
      shade[i * 3] = sh.r
      shade[i * 3 + 1] = sh.g
      shade[i * 3 + 2] = sh.b
      metal[i] = code
      skinIdx[i * 4] = bi
      skinW[i * 4] = 1
    }
    g.setAttribute('color', new THREE.BufferAttribute(color, 3))
    g.setAttribute('aShade', new THREE.BufferAttribute(shade, 3))
    g.setAttribute('aMetal', new THREE.BufferAttribute(metal, 1))
    // 零件的长轴（自己的 +Y）在模型坐标里的方向：金属高光沿它拉长
    m4.multiplyMatrices(rootInv, mesh.matrixWorld)
    const ax = new THREE.Vector3(0, 1, 0).transformDirection(m4)
    const axis = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) axis.set([ax.x, ax.y, ax.z], i * 3)
    g.setAttribute('aAxis', new THREE.BufferAttribute(axis, 3))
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
  for (const name of ['position', 'color', 'aShade', 'skinIndex', 'skinWeight']) {
    ol.setAttribute(name, merged.attributes[name].clone())
  }
  const outlineGeo = mergeVertices(ol, 1e-4)
  ol.dispose()
  outlineGeo.computeVertexNormals()

  const skeleton = new THREE.Skeleton(bones as THREE.Bone[])
  const mesh = new THREE.SkinnedMesh(merged, rig.materials.body)
  mesh.castShadow = true
  // 人身上不接收投影：自阴影的锯齿会把分段光照打成一圈圈色带
  mesh.receiveShadow = false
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

/** 头的尺寸（头骨坐标，外面再整体缩放 HEAD_SCALE）：半径与中心高度。kit.ts 的头盔按它包 */
export const HEAD_R = 0.12
export const HEAD_CY = 0.1
/** 头骨缩放：7.5 头身 —— 头高（下巴到头顶）约 0.247 */
export const HEAD_SCALE = 0.92
/** 椭球法线：脸上的明暗不跟着块面乱跳，只由排线和贴图表达（动画常用手法） */
const HEAD_ELLIPSOID = {
  c: new THREE.Vector3(0, HEAD_CY + 0.005, -0.005),
  r: new THREE.Vector3(0.11, 0.135, 0.12),
}

/**
 * 头型：方下巴、高颧骨、窄脸颊，下颌是一道硬折线 —— 低模凸包雕出棱角，再换成椭球法线。
 * jaw 是下颌宽窄（按文化），female 时下巴更尖、下颌更窄。
 */
function headHull(jaw: number, female: boolean): THREE.BufferGeometry {
  const cy = HEAD_CY
  const J = female ? jaw * 0.8 : jaw
  const pts: [number, number, number][] = []
  // 颅顶：椭球上半部分（含后脑）
  for (let i = 0; i <= 4; i++) {
    const el = (i / 4) * (Math.PI / 2) // 0 = 赤道, π/2 = 头顶
    const n = i === 4 ? 1 : 10
    for (let k = 0; k < n; k++) {
      const az = (k / n) * Math.PI * 2
      const rx = 0.108 * Math.cos(el)
      const rz = 0.118 * Math.cos(el)
      const x = Math.sin(az) * rx
      const z = Math.cos(az) * rz
      // 额头前面平一点
      pts.push([x, cy + 0.015 + 0.12 * Math.sin(el), z > 0 ? z * 0.96 : z * 1.02])
    }
  }
  const half: [number, number, number][] = [
    // 后脑下沿、枕骨
    [0.07, cy - 0.05, -0.1],
    [0.0, cy - 0.06, -0.105],
    // 颧骨：高、往外顶
    [0.104, cy - 0.015, 0.06],
    [0.1, cy - 0.04, 0.035],
    // 腮：窄，往里收
    [0.09 * J, cy - 0.07, 0.045],
    // 下颌角（硬折）
    [0.088 * J, cy - 0.095, -0.015],
    [0.086 * J, cy - 0.06, -0.06],
    // 下颌线 → 方下巴
    [0.055 * J, cy - 0.118, 0.06],
    [female ? 0.012 : 0.03 * J, cy - 0.134, 0.088],
    [0.0, cy - 0.136, 0.092],
    [female ? 0.01 : 0.028 * J, cy - 0.12, 0.1],
    // 脸前面：嘴、上唇
    [0.045, cy - 0.085, 0.1],
    [0.0, cy - 0.08, 0.108],
    // 眉骨：往前凸出一道，沿着一段 60~70° 的弧包向两侧（3/4 时远侧的眼睛自然被压窄）
    [0.0, cy + 0.028, 0.118],
    [0.045, cy + 0.03, 0.108],
    [0.08, cy + 0.026, 0.084],
    [0.1, cy + 0.02, 0.05],
    // 眼窝下沿
    [0.04, cy - 0.005, 0.106],
    [0.078, cy - 0.008, 0.086],
  ]
  for (const [x, y, z] of half) {
    pts.push([x, y, z])
    if (x !== 0) pts.push([-x, y, z])
  }
  return hull(pts)
}

/** 鼻子：一道细长的楔子（侧面看得出鼻梁），正面靠贴图上的侧影线 */
function noseGeo(shape: NoseShape): THREE.BufferGeometry {
  const cy = HEAD_CY
  const tip = shape === 'small' ? 0.122 : shape === 'hooked' ? 0.134 : 0.13
  const w = shape === 'broad' ? 0.022 : shape === 'small' ? 0.014 : 0.017
  return hull([
    [0.006, cy + 0.025, 0.108],
    [-0.006, cy + 0.025, 0.108],
    [0, cy - 0.01, shape === 'hooked' ? tip - 0.004 : tip - 0.008],
    [0, cy - 0.038, tip],
    [w, cy - 0.046, 0.108],
    [-w, cy - 0.046, 0.108],
    [0, cy - 0.05, 0.112],
  ])
}

/** 椭球法线（头骨坐标）。烘焙时用它替换计算出来的法线 */
function ellipsoidNormal(p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  const { c, r } = HEAD_ELLIPSOID
  return out
    .set((p.x - c.x) / (r.x * r.x), (p.y - c.y) / (r.y * r.y), (p.z - c.z) / (r.z * r.z))
    .normalize()
}

/**
 * 脸部贴花的材质，三层：
 *   base —— 永远显示；
 *   side —— 鼻侧影这类「画在远侧」的东西：按 a < 0 那侧画，镜头转到斗士右边时左右镜像，
 *            影子永远落在离镜头远的那一侧；
 *   far  —— 颧骨下、下颌、太阳穴的硬阴影：只在脸转开、那块表面背对镜头时露出来。
 *            正面看只有脸缘一窄条，转到 3/4 远侧压下一大片墨。
 * 不受光照，只吃雾。
 */
function decalMaterial(
  base: THREE.Texture,
  far: THREE.Texture | null,
  side: THREE.Texture | null = null,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      map: { value: base },
      mapFar: { value: far ?? base },
      mapSide: { value: side ?? base },
      uHasFar: { value: far ? 1 : 0 },
      uHasSide: { value: side ? 1 : 0 },
      uHeadY: { value: HEAD_CY },
      uOpacity: { value: 1 },
    },
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      uniform float uHeadY;
      varying vec2 vUv;
      varying float vFacing;
      varying vec3 vCam;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec3 n = normalize(mat3(modelMatrix) * normal);
        vFacing = dot(n, normalize(cameraPosition - wp.xyz));
        // 镜头在头骨坐标里的方向：判断是从斗士左边还是右边看
        vCam = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - vec3(0.0, uHeadY, 0.0);
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform sampler2D map;
      uniform sampler2D mapFar;
      uniform sampler2D mapSide;
      uniform float uHasFar;
      uniform float uHasSide;
      uniform float uOpacity;
      varying vec2 vUv;
      varying float vFacing;
      varying vec3 vCam;
      vec4 over(vec4 top, vec4 under) {
        float a = top.a + under.a * (1.0 - top.a);
        return vec4((top.rgb * top.a + under.rgb * under.a * (1.0 - top.a)) / max(a, 1e-4), a);
      }
      void main() {
        // 镜头偏到哪边：turn = 偏航角的正弦，+ = 从斗士左边（a > 0 一侧）看
        float turn = vCam.x / max(length(vCam.xz), 1e-4);
        // 远侧在 a < 0 还是 a > 0；正面附近按太阳的方向（a < 0）
        bool mirror = turn < -0.12;
        vec4 c = texture2D(map, vUv);
        if (uHasSide > 0.5) {
          vec4 sd = texture2D(mapSide, mirror ? vec2(1.0 - vUv.x, vUv.y) : vUv);
          c = over(c, sd);
        }
        if (uHasFar > 0.5) {
          bool farHalf = mirror ? vUv.x > 0.5 : vUv.x < 0.5;
          float thr = farHalf ? mix(0.42, 0.92, smoothstep(0.08, 0.35, abs(turn))) : 0.2;
          vec4 f = texture2D(mapFar, vUv);
          f.a *= step(vFacing, thr);
          c = over(c, f);
        }
        gl_FragColor = vec4(c.rgb, c.a * uOpacity);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    fog: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
}

/**
 * 脸部贴花：把头和鼻子朝前那一半的三角形拷一份，沿椭球法线往外挪一点点，
 * UV 用「绕竖轴的角度 × 高度」（和 face.ts 的画布坐标一一对应）。法线也用椭球的（远侧层靠它判断朝向）。
 */
function faceDecal(
  geos: THREE.BufferGeometry[],
  tex: THREE.Texture,
  far: THREE.Texture | null,
  lift = 0.0015,
  side: THREE.Texture | null = null,
): THREE.Mesh {
  const pos: number[] = []
  const uv: number[] = []
  const nrm: number[] = []
  const v = new THREE.Vector3()
  const n = new THREE.Vector3()
  for (const g0 of geos) {
    const g = g0.index ? g0.toNonIndexed() : g0
    const p = g.attributes.position
    for (let i = 0; i < p.count; i += 3) {
      let ok = true
      for (let k = 0; k < 3; k++) {
        v.fromBufferAttribute(p, i + k)
        if (v.z < -0.01 || v.y > HEAD_CY + 0.13) ok = false
      }
      if (!ok) continue
      for (let k = 0; k < 3; k++) {
        v.fromBufferAttribute(p, i + k)
        ellipsoidNormal(v, n)
        v.addScaledVector(n, lift)
        pos.push(v.x, v.y, v.z)
        nrm.push(n.x, n.y, n.z)
        uv.push(0.5 + Math.atan2(v.x, Math.max(v.z, -0.2)) / FACE_ANG, (v.y - FACE_Y0) / FACE_YS)
      }
    }
    if (g !== g0) g.dispose()
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  const mesh = new THREE.Mesh(geo, decalMaterial(tex, far, side))
  mesh.userData.keep = true
  mesh.renderOrder = 2
  mesh.frustumCulled = false
  return mesh
}

/** 躯干贴花：躯干曲面朝前的三角形，沿法线外挪一点，UV 按正面投影 */
function torsoDecal(src: THREE.BufferGeometry, tex: THREE.Texture): THREE.Mesh {
  const g = src.index ? src.toNonIndexed() : src.clone()
  g.computeVertexNormals()
  const p = g.attributes.position
  const n = g.attributes.normal
  const pos: number[] = []
  const uv: number[] = []
  for (let i = 0; i < p.count; i += 3) {
    let front = true
    for (let k = 0; k < 3; k++) if (p.getZ(i + k) < 0.02) front = false
    if (!front) continue
    for (let k = 0; k < 3; k++) {
      const j = i + k
      const x = p.getX(j) + n.getX(j) * 0.002
      const y = p.getY(j) + n.getY(j) * 0.002
      const z = p.getZ(j) + n.getZ(j) * 0.002
      pos.push(x, y, z)
      uv.push(0.5 + x / TORSO_W, y / TORSO_HT)
    }
  }
  g.dispose()
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      pos.map((_, i) => (i % 3 === 2 ? 1 : 0)),
      3,
    ),
  )
  const mesh = new THREE.Mesh(geo, decalMaterial(tex, null))
  mesh.userData.keep = true
  mesh.renderOrder = 2
  mesh.frustumCulled = false
  return mesh
}

/** 头盔把头整个包住的流派：头发只露后面 */
const HELMETED: readonly Gear[] = ['murmillo', 'thraex']
/** 戴网格面罩：脸不画 */
const VISORED: readonly Gear[] = ['murmillo', 'thraex']
/** 半盔：盖住头顶，前额刘海、两鬓和后脑的头发露出来 */
const HALF_HELM: readonly Gear[] = ['hoplo', 'archer']

const IRIS = ['#5A3A22', '#3C5A6E', '#4E5A2E', '#2A1A14', '#7A4A1E']

function buildHead(head: THREE.Group, ctx: KitCtx): void {
  const { look, m, gear } = ctx
  const cy = HEAD_CY
  const shape = faceShapeOf(look.culture)
  const visored = VISORED.includes(gear)
  const jaw = jawOf(look.culture) * (gear === 'pugil' ? 1.06 : 1)
  const skull = headHull(jaw, look.female)
  const headMesh = part(head, skull, m.skin)
  headMesh.userData.ellipsoid = true
  const nose = noseGeo(gear === 'pugil' ? 'broad' : shape.nose)
  if (!visored) {
    const nm = part(head, nose, m.skin)
    nm.userData.ellipsoid = true
    // 耳朵
    for (const sx of [-1, 1]) {
      part(head, new THREE.SphereGeometry(0.024, 4, 3), m.skin, {
        p: [sx * 0.104, cy - 0.01, -0.01],
        s: [0.4, 1.15, 0.75],
      }).userData.ellipsoid = true
    }
    // 下颌投在脖子上的硬影：挂在头上的一片弧形倒三角（正面尖朝下），皮肤的阴影色
    {
      const B = ctx.dims.B * (look.female ? 0.8 : 1)
      const r = (0.07 * B) / HEAD_SCALE
      const N = 8
      const pos: number[] = []
      const at = (t: number, y: number) => new THREE.Vector3(Math.sin(t) * r, y, Math.cos(t) * r)
      for (let k = 0; k < N; k++) {
        const t0 = -1.5 + (3 * k) / N
        const t1 = -1.5 + (3 * (k + 1)) / N
        const depth = (t: number) => -0.012 - 0.07 * Math.max(0, 1 - Math.abs(t) / 1.5)
        const a = at(t0, -0.012)
        const b = at(t1, -0.012)
        const c = at(t0, depth(t0))
        const d = at(t1, depth(t1))
        pos.push(...c.toArray(), ...d.toArray(), ...a.toArray())
        pos.push(...a.toArray(), ...d.toArray(), ...b.toArray())
      }
      const band = new THREE.BufferGeometry()
      band.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      const sh = shadeOf(new THREE.Color(look.skin), 'skin').lerp(new THREE.Color(INK), 0.12)
      part(head, band, ctx.mats.get('#' + sh.getHexString(), 'skin'))
    }
    // 脸：代码现画的贴图（剪影模式不画）
    if (SILHOUETTE.value === 0 && typeof document !== 'undefined') {
      const hashed = Math.floor(look.phase * 997)
      const tex = faceTexture({
        female: look.female,
        eye: shape.eye,
        nose: gear === 'pugil' ? 'broad' : shape.nose,
        browLow: look.female ? shape.browLow * 0.4 : shape.browLow,
        brow: mix(look.hair, INK, 0.6),
        ink: INK,
        lip: mix(look.skin, '#7E2E46', 0.6),
        stubble: look.beard === 'stubble',
        scar: look.scar,
        brokenNose: gear === 'pugil',
        warpaint: gear === 'barbarian' && look.armor >= 1 ? ctx.teamHex : undefined,
        iris: IRIS[hashed % IRIS.length],
      })
      if (tex) {
        const decal = faceDecal([skull, nose], tex.base, tex.far, 0.0015, tex.side)
        head.add(decal)
        ctx.rig.decals.push(decal)
      }
    }
  }

  // 胡子：比头发深一档。络腮胡贴着下颌长一圈，从鬓角下来包住下巴，嘴露在外面；
  // 下沿是一排往下戳的锯齿簇，体积上再贴一层排线
  const beardMat = ctx.mats.get(mix(look.hair, INK, 0.3), 'hair')
  if (!visored && !look.female) {
    if (look.beard === 'full') {
      const J = jaw * 1.04
      const mass = hull(
        mirrorPts([
          [0.1 * J, cy + 0.01, 0.0],
          [0.096 * J, cy - 0.04, -0.03],
          [0.094 * J, cy - 0.1, -0.02],
          [0.062 * J, cy - 0.132, 0.072],
          [0.028, cy - 0.158, 0.098],
          [0.0, cy - 0.162, 0.102],
          [0.03, cy - 0.104, 0.108],
          [0.0, cy - 0.106, 0.112],
          [0.078 * J, cy - 0.07, 0.074],
          [0.09 * J, cy - 0.03, 0.04],
          [0.098 * J, cy + 0.0, 0.025],
        ]),
      )
      part(head, mass, beardMat)
      // 锯齿下沿：[根部, 尖]，右半边，镜像
      const tufts: [[number, number, number], [number, number, number]][] = [
        [
          [0.0, cy - 0.155, 0.102],
          [0.0, cy - 0.205, 0.094],
        ],
        [
          [0.034, cy - 0.15, 0.094],
          [0.044, cy - 0.192, 0.084],
        ],
        [
          [0.062 * J, cy - 0.128, 0.07],
          [0.078 * J, cy - 0.168, 0.06],
        ],
        [
          [0.084 * J, cy - 0.105, 0.03],
          [0.1 * J, cy - 0.14, 0.018],
        ],
        [
          [0.094 * J, cy - 0.082, -0.008],
          [0.108 * J, cy - 0.11, -0.022],
        ],
      ]
      for (const [r, t] of tufts) {
        for (const sx of r[0] === 0 ? [1] : [-1, 1]) {
          const w = 0.017
          part(
            head,
            hull([
              [sx * r[0] - w, r[1] + 0.012, r[2]],
              [sx * r[0] + w, r[1] + 0.012, r[2]],
              [sx * r[0], r[1] + 0.016, r[2] - 0.022],
              [sx * r[0], r[1] + 0.008, r[2] + 0.008],
              [sx * t[0], t[1], t[2]],
            ]),
            beardMat,
          )
        }
      }
      const bt = SILHOUETTE.value === 0 ? beardTexture() : null
      if (bt) {
        const decal = faceDecal([mass], bt, null, 0.0025)
        head.add(decal)
        ctx.rig.decals.push(decal)
      }
    } else if (look.beard === 'goatee') {
      // 山羊胡：和络腮胡一样的处理 —— 下巴上一块，下沿三簇锯齿，贴排线
      const mass = hull(
        mirrorPts([
          [0.034, cy - 0.105, 0.104],
          [0.03, cy - 0.15, 0.094],
          [0.0, cy - 0.158, 0.098],
          [0.04, cy - 0.125, 0.084],
          [0.046, cy - 0.084, 0.106],
          [0.0, cy - 0.094, 0.115],
        ]),
      )
      part(head, mass, beardMat)
      for (const [x, len] of [
        [0, 0.06],
        [-0.024, 0.042],
        [0.024, 0.042],
      ] as const) {
        part(
          head,
          hull([
            [x - 0.016, cy - 0.14, 0.098],
            [x + 0.016, cy - 0.14, 0.098],
            [x, cy - 0.136, 0.08],
            [x, cy - 0.14, 0.106],
            [x * 1.3, cy - 0.14 - len, 0.09],
          ]),
          beardMat,
        )
      }
      const bt = SILHOUETTE.value === 0 ? beardTexture() : null
      if (bt) {
        const decal = faceDecal([mass], bt, null, 0.0025)
        head.add(decal)
        ctx.rig.decals.push(decal)
      }
    }
  }

  buildHair(head, ctx)
  buildHelmet(head, ctx)
}

// ── 头发：宽而扁的发片，像缎带一样贴着头皮朝一个方向流，梢头才离开头皮甩出去 ──────────
//
// 六种发型（加光头），按画像发型 × 文化 × 性别分配：
//   背头 slick · 齐肩卷鬃 mane · 侧分长刘海 sidepart · 高马尾 ponytail · 两侧推短 undercut · 辫子 braids
// 女性一律长发或马尾，刘海斜着盖住一侧额头。
// 每一片的路径：发根在头皮上 a=[az, el]，沿球面大圆流到 b，离头皮的高度 r 从 r0 到 r1，
// 中段再鼓起 bulge（头顶的蓬松）；到了 b 之后顺着走向再甩出 tail 那么长，梢头往 lift 方向弯。

type Region = 'front' | 'crown' | 'side' | 'back' | 'tail'
type Hair3D = 'slick' | 'mane' | 'sidepart' | 'ponytail' | 'undercut' | 'braids' | 'bald'

interface Lock {
  a: [number, number]
  b: [number, number]
  r0?: number
  r1?: number
  bulge?: number
  tail?: number
  lift?: [number, number, number]
  w: number
  th?: number
  region: Region
}

const NORTH = ['高卢', '不列颠', '蛮族', '耶阿特', '斯拉夫', '哥特']
const EAST = ['东方', '汉', '日本']

/** 画像发型 → 3D 发型 */
export function hairStyle3D(look: FighterLook, gear: Gear): Hair3D {
  const s = look.hairStyle
  const c = look.culture ?? ''
  if (look.female) {
    if (s === 'braids') return 'braids'
    if (s === 'long') return 'sidepart'
    return 'ponytail'
  }
  if (s === 'bald') return 'bald'
  if (gear === 'pugil') return 'undercut'
  switch (s) {
    case 'long':
      return NORTH.includes(c) ? 'mane' : 'sidepart'
    case 'bun':
      return 'ponytail'
    case 'braids':
      return 'braids'
    case 'mohawk':
      return 'undercut'
    default:
      return NORTH.includes(c) ? 'undercut' : EAST.includes(c) ? 'sidepart' : 'slick'
  }
}

/** 斜刘海：从分线（az = +0.35）扫过额头到另一侧太阳穴，盖住一侧额头 */
function bangs(long: boolean): Lock[] {
  return [
    {
      a: [0.4, 1.0],
      b: [-0.85, 0.2],
      r0: 1.02,
      r1: 1.1,
      bulge: 0.1,
      tail: long ? 0.1 : 0.06,
      lift: [-0.3, -1, 0.5],
      w: 0.066,
      region: 'front',
    },
    {
      a: [0.25, 0.9],
      b: [-0.4, 0.28],
      r0: 1.02,
      r1: 1.12,
      bulge: 0.08,
      tail: 0.05,
      lift: [-0.2, -1, 0.6],
      w: 0.05,
      region: 'front',
    },
    {
      a: [0.5, 0.95],
      b: [1.05, 0.38],
      r0: 1.02,
      r1: 1.08,
      bulge: 0.06,
      tail: 0.04,
      lift: [0.4, -1, 0.3],
      w: 0.045,
      region: 'front',
    },
  ]
}

/** 往后梳、贴着头皮的一层：前额发际线 → 头顶 → 后脑，梢头在脖子后面翘一下 */
function sweptBack(bulge: number, flick: number): Lock[] {
  const out: Lock[] = []
  for (const az of [-0.9, -0.45, 0, 0.45, 0.9]) {
    out.push({
      a: [az, 0.42],
      b: [Math.PI - az * 0.55, 0.12],
      r0: 1.03,
      r1: 1.05,
      bulge: bulge * (1 - Math.abs(az) * 0.4),
      tail: flick,
      lift: [az * 0.4, 1.0, -0.8],
      w: 0.07,
      region: 'crown',
    })
  }
  for (const s of [-1, 1]) {
    out.push({
      a: [s * 1.3, 0.35],
      b: [s * (Math.PI - 0.55), 0.0],
      r0: 1.03,
      r1: 1.05,
      bulge: 0.04,
      tail: flick * 0.8,
      lift: [s * 0.4, 0.5, -1],
      w: 0.05,
      region: 'side',
    })
  }
  return out
}

function hairLocks(style: Hair3D, female: boolean, long = female): Lock[] {
  switch (style) {
    case 'slick':
      // 背头：往后梳出高度，额前垂下一缕
      return [
        ...sweptBack(0.08, 0.16),
        // 耳上两片往后掠的「翅」
        ...[-1, 1].map(
          (s): Lock => ({
            a: [s * 0.95, 0.75],
            b: [s * 2.2, 0.55],
            r0: 1.06,
            r1: 1.12,
            bulge: 0.06,
            tail: 0.1,
            lift: [s * 0.5, 0.6, -1],
            w: 0.055,
            region: 'side',
          }),
        ),
        {
          a: [0.2, 0.62],
          b: [-0.15, 0.36],
          r0: 1.0,
          r1: 1.04,
          bulge: 0.05,
          tail: 0.05,
          lift: [-0.3, -1, 0.5],
          w: 0.03,
          region: 'front',
        },
      ]
    case 'mane': {
      // 齐肩卷鬃：头顶分开往两边、往后垂到肩，梢头往外卷
      const out: Lock[] = []
      for (const s of [-1, 1]) {
        out.push(
          {
            a: [s * 0.25, 0.75],
            b: [s * 1.55, -0.15],
            r0: 1.03,
            r1: 1.14,
            bulge: 0.12,
            tail: 0.14,
            lift: [s * 1, -0.6, 0.1],
            w: 0.066,
            th: 0.02,
            region: 'side',
          },
          {
            a: [s * 0.15, 1.2],
            b: [s * 2.1, -0.3],
            r0: 1.04,
            r1: 1.16,
            bulge: 0.14,
            tail: 0.16,
            lift: [s * 0.8, -0.4, -0.5],
            w: 0.07,
            th: 0.02,
            region: 'tail',
          },
          {
            a: [s * 0.3, 1.35],
            b: [Math.PI - s * 0.45, -0.35],
            r0: 1.04,
            r1: 1.16,
            bulge: 0.12,
            tail: 0.16,
            lift: [s * 0.5, -0.3, -1],
            w: 0.072,
            th: 0.02,
            region: 'tail',
          },
        )
      }
      // 额前一缕往一侧甩、头顶一片往后
      out.push(
        {
          a: [0.0, 0.85],
          b: [-0.7, 0.45],
          r0: 1.04,
          r1: 1.12,
          bulge: 0.1,
          tail: 0.08,
          lift: [-0.6, -1, 0.4],
          w: 0.058,
          region: 'front',
        },
        {
          a: [0.0, 1.0],
          b: [Math.PI, 0.4],
          r0: 1.05,
          r1: 1.12,
          bulge: 0.16,
          tail: 0.12,
          lift: [0, -0.2, -1],
          w: 0.07,
          th: 0.02,
          region: 'crown',
        },
      )
      return out
    }
    case 'sidepart': {
      // 侧分：分线在左，长刘海扫过额头；女性和长发男性后面垂到肩背
      const out = bangs(long)
      out.push(
        {
          a: [0.4, 1.15],
          b: [Math.PI - 0.3, 0.15],
          r0: 1.03,
          r1: 1.08,
          bulge: 0.1,
          tail: long ? 0.26 : 0.06,
          lift: [0, -1, -0.3],
          w: 0.07,
          region: long ? 'tail' : 'crown',
        },
        {
          a: [0.4, 1.05],
          b: [Math.PI + 0.55, 0.1],
          r0: 1.03,
          r1: 1.08,
          bulge: 0.08,
          tail: long ? 0.28 : 0.05,
          lift: [-0.2, -1, -0.2],
          w: 0.066,
          region: long ? 'tail' : 'crown',
        },
      )
      for (const s of [-1, 1]) {
        out.push({
          a: [s * 1.2, 0.55],
          b: [s * 1.75, -0.25],
          r0: 1.03,
          r1: 1.1,
          bulge: 0.05,
          tail: long ? 0.22 : 0.04,
          lift: [s * 0.2, -1, -0.1],
          w: 0.055,
          region: long ? 'tail' : 'side',
        })
      }
      return out
    }
    case 'ponytail': {
      // 高马尾：全部往后脑上方收紧（贴头皮），扎起来的一束从发绳处往后甩再垂下
      const out: Lock[] = sweptBack(0.04, 0)
        .filter((l) => l.region === 'crown')
        .map((l) => ({
          ...l,
          b: [Math.PI, 0.85] as [number, number],
          tail: 0,
        }))
      if (female) {
        out.push(...bangs(false))
        for (const s of [-1, 1]) {
          out.push({
            a: [s * 1.05, 0.5],
            b: [s * 1.15, -0.2],
            r0: 1.04,
            r1: 1.1,
            tail: 0.1,
            lift: [s * 0.1, -1, 0.3],
            w: 0.032,
            region: 'side',
          })
        }
      }
      return out
    }
    case 'undercut': {
      // 两侧推短（发帽换成青色发茬），顶上一溜长发往后、往一侧甩
      const out: Lock[] = []
      for (const az of [-0.42, -0.14, 0.14, 0.42]) {
        out.push({
          a: [az, 0.55],
          b: [Math.PI - 0.5 + az * 0.5, 0.7],
          r0: 1.03,
          r1: 1.1,
          bulge: 0.3,
          tail: 0.12,
          lift: [0.3, 0.6, -1],
          w: 0.07,
          region: 'crown',
        })
      }
      out.push({
        a: [-0.15, 0.55],
        b: [0.85, 0.38],
        r0: 1.05,
        r1: 1.12,
        bulge: 0.12,
        tail: 0.07,
        lift: [0.6, -1, 0.4],
        w: 0.05,
        region: 'front',
      })
      return out
    }
    case 'braids': {
      // 中分贴头皮往后梳；辫子单独搭（见 buildHair）
      const out = sweptBack(0.05, 0.02)
      if (female) out.push(...bangs(false))
      return out
    }
    default:
      return []
  }
}

function buildHair(head: THREE.Group, ctx: KitCtx): void {
  const { look, gear, m } = ctx
  const cy = HEAD_CY
  const style = hairStyle3D(look, gear)
  if (style === 'bald') return
  const helmet = HELMETED.includes(gear)
  const half = HALF_HELM.includes(gear)
  const center = new THREE.Vector3(0, cy + 0.02, -0.01)
  // 发帽：贴着颅顶，发际线在额头上面；推短的发型换成发茬色
  if (!helmet) {
    // 发壳：发片下面垫一层贴头皮的暗色头发，发片之间不会透出天空和头皮
    const capMat =
      style === 'undercut'
        ? ctx.mats.get(mix(look.hair, look.skin, 0.55), 'hair')
        : ctx.mats.get(mix(look.hair, INK, 0.28), 'hair')
    part(head, cap(0.13, 0.56, 8), capMat, {
      p: [0, cy + 0.008, -0.01],
      r: [-0.3, 0, 0],
      s: [0.93, 1.05, 1.0],
    }).userData.ellipsoid = 'hair'
  }
  let locks = hairLocks(style, look.female, look.female || look.hairStyle === 'long')
  if (helmet) locks = locks.filter((l) => l.region === 'tail' || l.region === 'back')
  else if (half) locks = locks.filter((l) => l.region !== 'crown')
  // 蛮族更野：发片更长
  const wild = gear === 'barbarian' ? 1.2 : 1
  const pivotPos = new THREE.Vector3(0, cy + 0.02, -0.09)
  let pivot: THREE.Group | null = null
  const hang = (geo: THREE.BufferGeometry, mat = m.hair) => {
    if (!pivot) pivot = joint(head, 'hair', [pivotPos.x, pivotPos.y, pivotPos.z])
    geo.translate(-pivotPos.x, -pivotPos.y, -pivotPos.z)
    part(pivot, geo, mat)
  }
  // 头皮椭球上的方向 → 点
  const dir = (az: number, el: number) =>
    new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el))
  const onScalp = (d: THREE.Vector3, r: number) =>
    new THREE.Vector3(d.x * 0.118 * r, cy + 0.02 + d.y * 0.128 * r, d.z * 0.122 * r - 0.008)
  const q0 = new THREE.Quaternion()
  const q1 = new THREE.Quaternion()
  const qt = new THREE.Quaternion()
  const Z = new THREE.Vector3(0, 0, 1)
  for (const lk of locks) {
    const da = dir(...lk.a)
    const db = dir(...lk.b)
    q0.setFromUnitVectors(Z, da)
    q1.setFromUnitVectors(Z, db)
    // 发片离头皮留出厚度：二次元的头发是蓬的，不是画在头皮上
    const r0 = lk.r0 ?? 1.03
    const r1 = (lk.r1 ?? 1.06) + 0.04
    const bulge = lk.bulge ?? 0
    const pts: THREE.Vector3[] = []
    // 沿球面大圆走：四个控制点
    for (const t of [0, 0.33, 0.67, 1]) {
      qt.slerpQuaternions(q0, q1, t)
      const d = Z.clone().applyQuaternion(qt)
      const lift0 = 0.045 * Math.min(1, t * 2.2)
      pts.push(onScalp(d, r0 + lift0 + (r1 - r0) * t + bulge * Math.sin(Math.PI * t)))
    }
    pts[0] = onScalp(da, 0.94)
    const tail = (lk.tail ?? 0) * wild
    if (tail > 0.001) {
      const end = pts[pts.length - 1]
      const tan = end
        .clone()
        .sub(pts[pts.length - 2])
        .normalize()
      const lift = new THREE.Vector3(...(lk.lift ?? [0, -1, 0])).normalize()
      const p1 = end
        .clone()
        .addScaledVector(tan, tail * 0.55)
        .addScaledVector(lift, tail * 0.2)
      const p2 = p1
        .clone()
        .addScaledVector(tan, tail * 0.25)
        .addScaledVector(lift, tail * 0.45)
      pts.push(p1, p2)
    }
    // 贴头的发片用三棱截面（明暗走椭球法线，看不出棱）；垂下来的发尾用四棱
    const geo = strand(pts, lk.w * 0.78, (lk.th ?? 0.015) * 0.7, center, {
      seg: tail > 0.001 ? 5 : 4,
      radial: lk.region === 'tail' ? 4 : 3,
      power: 0.75,
    })
    if (lk.region === 'tail') hang(geo)
    // 贴着头的发片用头部椭球的法线：一整团头发明暗干净，天使环是一整圈，发片之间靠描边分开
    else part(head, geo, m.hair).userData.ellipsoid = 'hair'
  }
  // 马尾：发绳 + 三片从发绳甩出去再垂下的宽发片（挂弹簧）
  if (style === 'ponytail' && !helmet) {
    const tie = onScalp(dir(Math.PI, 0.85), 1.05)
    part(head, new THREE.TorusGeometry(0.022, 0.008, 4, 8), m.leather, {
      p: [tie.x, tie.y, tie.z],
      r: [0.5, 0, 0],
    })
    for (const s of [-1, 1]) {
      const pts = [
        tie.clone(),
        tie.clone().add(new THREE.Vector3(s * 0.015, 0.035, -0.06)),
        tie.clone().add(new THREE.Vector3(s * 0.03, -0.06, -0.13)),
        tie.clone().add(new THREE.Vector3(s * 0.035, -0.2, -0.13)),
        tie.clone().add(new THREE.Vector3(s * 0.05, -0.32 * wild, -0.08)),
      ]
      hang(
        strand(pts, 0.036, 0.012, new THREE.Vector3(tie.x, tie.y, tie.z + 0.1), {
          seg: 6,
          radial: 4,
          power: 0.8,
        }),
      )
    }
  }
  // 辫子：耳后各一条，一串压扁的八面体（编出来的节）+ 末端一个发绳
  if (style === 'braids') {
    for (const s of [-1, 1]) {
      const top = onScalp(dir(s * 2.1, -0.1), 1.02)
      for (let i = 0; i < 6; i++) {
        const geo = new THREE.OctahedronGeometry(0.026 - i * 0.002, 0)
        geo.scale(1, 1.5, 0.75)
        geo.rotateZ(((i % 2) * 2 - 1) * 0.35)
        geo.translate(top.x + s * 0.006 * i, top.y - 0.035 - i * 0.048 * wild, top.z + 0.01 * i)
        hang(geo)
      }
      const geo = new THREE.CylinderGeometry(0.012, 0.012, 0.02, 6)
      geo.translate(top.x + s * 0.036, top.y - 0.035 - 6 * 0.048 * wild + 0.01, top.z + 0.06)
      hang(geo, m.leather)
    }
  }
}

/** 暗面排线强度（0~1）：人在屏幕上越小越淡，60px 以下关掉；描边粗细跟着缩（小人用细线） */
export function setHatch(rig: Rig, v: number, outline = 1): void {
  rig.materials.body.uniforms.uHatch.value = v
  rig.materials.outline.uniforms.uScale.value = outline
}

/** 释放一具模型的几何体与材质。战斗结束、工坊重抽时调用。 */
export function disposeRig(rig: Rig): void {
  rig.mesh?.geometry.dispose()
  rig.outline?.geometry.dispose()
  rig.mesh?.skeleton.dispose()
  rig.materials.body.dispose()
  for (const d of rig.decals) {
    d.geometry.dispose()
    ;(d.material as THREE.Material).dispose()
  }
  rig.materials.outline.dispose()
}
