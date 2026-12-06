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
  [0.49, (s) => s * 0.5, 0.06, -0.08],
  [0.54, () => 0.07, 0.04, -0.055],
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
  const shoulderX = (F ? 0.172 : 0.2) * B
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
    // 脚：楔形脚背 + 鞋底（凉鞋）
    part(
      foot,
      hull(
        mirrorPts([
          [0.04, 0.05, -0.055],
          [0.045, -footH + 0.008, -0.065],
          [0.04, 0.055, 0.02],
          [0.05, -footH + 0.008, 0.15],
          [0.042, -0.025, 0.155],
        ]),
      ),
      skin,
    )
    part(foot, new THREE.BoxGeometry(0.11, 0.02, 0.25), km.leather, {
      p: [0, -footH + 0.006, 0.045],
    })
    return { root: hip, mid: knee, end: foot }
  })

  // ── 躯干 ──
  const spine = joint(hips, 'spine', [0, 0.06, 0])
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
  part(spine, cyl(0.05 * B, 0.062 * B, 0.15, 8), skin, { p: [0, 0.57, -0.005] })
  const head = joint(spine, 'head', [0, 0.6, 0])
  const skull = joint(head, 'skull', [0, 0, 0])
  skull.scale.setScalar(HEAD_SCALE)

  // ── 手臂：修长，五指手 ─────────────
  const upperLen = 0.29
  const foreLen = 0.26
  const hands: Hand[] = []
  const arms = ([-1, 1] as const).map((side) => {
    const sh = joint(spine, side < 0 ? 'shoulderL' : 'shoulderR', [side * sx, 0.43, -0.01])
    // 三角肌：包住肩头，跟着手臂转
    part(sh, new THREE.SphereGeometry(0.072 * B, 7, 4), skin, {
      p: [-side * 0.008, -0.035, 0],
      s: [0.95, 1.3, 0.92],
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
    const tex = torsoTexture(inkFor(look.skin), F)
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
      rig.springs.push({ node: o, rest: 0.1, gain: n === 'ribbon' ? 1.0 : 0.6, angle: 0, vel: 0 })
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
  mats.dispose()
  return rig
}

// 肢体轮廓：[沿长度 0~1, 半径]。修长、肌肉起伏清楚；kit.ts 的袖子裤腿按同一份轮廓往外撑
export const THIGH_P = (B: number, F = false): [number, number][] => [
  [0, 0.088 * B * (F ? 1.04 : 1)],
  [0.3, 0.082 * B],
  [0.75, 0.062 * B],
  [1, 0.052 * B],
]
export const SHIN_P = (B: number): [number, number][] => [
  [0, 0.052 * B],
  [0.28, 0.062 * B],
  [0.7, 0.045 * B],
  [1, 0.034 * B],
]
export const UPPER_P = (B: number, F = false): [number, number][] => [
  [0, 0.066 * B * (F ? 0.88 : 1)],
  [0.25, 0.062 * B * (F ? 0.85 : 1)],
  [0.6, 0.05 * B * (F ? 0.88 : 1)],
  [1, 0.043 * B],
]
export const FORE_P = (B: number, F = false): [number, number][] => [
  [0, 0.047 * B],
  [0.25, 0.054 * B * (F ? 0.88 : 1)],
  [0.75, 0.04 * B],
  [1, 0.032 * B],
]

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
    const code = mesh.userData.ellipsoid ? 6 : metalCode(kind, mat.color)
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
  const J = female ? jaw * 0.86 : jaw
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
    [female ? 0.018 : 0.03 * J, cy - 0.134, 0.088],
    [0.0, cy - 0.136, 0.092],
    [female ? 0.014 : 0.028 * J, cy - 0.12, 0.1],
    // 脸前面：嘴、上唇
    [0.045, cy - 0.085, 0.1],
    [0.0, cy - 0.08, 0.108],
    // 眉骨：往前凸出一道
    [0.07, cy + 0.03, 0.112],
    [0.0, cy + 0.028, 0.116],
    [0.098, cy + 0.025, 0.08],
    // 眼窝下沿
    [0.075, cy - 0.005, 0.1],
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
 * 脸部贴花：把头和鼻子朝前那一半的三角形拷一份，沿椭球法线往外挪一点点，
 * UV 用「绕竖轴的角度 × 高度」（和 face.ts 的画布坐标一一对应）。
 */
function faceDecal(geos: THREE.BufferGeometry[], tex: THREE.Texture): THREE.Mesh {
  const pos: number[] = []
  const uv: number[] = []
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
        v.addScaledVector(n, 0.0015)
        pos.push(v.x, v.y, v.z)
        uv.push(0.5 + Math.atan2(v.x, Math.max(v.z, -0.2)) / FACE_ANG, (v.y - FACE_Y0) / FACE_YS)
      }
    }
    if (g !== g0) g.dispose()
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
  const mesh = new THREE.Mesh(geo, mat)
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
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  )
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

/** 墨线颜色：按肤色挑，深肤色用更深的墨 */
function inkFor(skin: string): string {
  const c = new THREE.Color(skin)
  const hsl = { h: 0, s: 0, l: 0 }
  c.getHSL(hsl, THREE.SRGBColorSpace)
  return hsl.l > 0.55 ? '#3A1E22' : '#1E0E10'
}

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
    // 脸：代码现画的贴图（剪影模式不画）
    if (SILHOUETTE.value === 0 && typeof document !== 'undefined') {
      const hashed = Math.floor(look.phase * 997)
      const tex = faceTexture({
        female: look.female,
        eye: shape.eye,
        nose: gear === 'pugil' ? 'broad' : shape.nose,
        browLow: look.female ? shape.browLow * 0.4 : shape.browLow,
        brow: mix(look.hair, '#120808', 0.35),
        ink: inkFor(look.skin),
        lip: mix(look.skin, '#B0404A', 0.45),
        stubble: look.beard === 'stubble',
        scar: look.scar,
        brokenNose: gear === 'pugil',
        warpaint: gear === 'barbarian' ? ctx.teamHex : undefined,
        iris: IRIS[hashed % IRIS.length],
      })
      if (tex) {
        const decal = faceDecal([skull, nose], tex)
        head.add(decal)
        ctx.rig.decals.push(decal)
      }
    }
  }

  // 胡子：一整块有棱角的体积（贴着下颌），比头发深一档
  const beardMat = ctx.mats.get(mix(look.hair, '#1a0e08', 0.3), 'hair')
  if (!visored && !look.female) {
    if (look.beard === 'full') {
      // 贴着下颌的一圈硬朗胡子：从鬓角下来包住下巴，嘴露在外面
      const J = jaw * 1.04
      part(
        head,
        hull(
          mirrorPts([
            [0.094 * J, cy - 0.04, -0.03],
            [0.092 * J, cy - 0.1, -0.02],
            [0.06 * J, cy - 0.13, 0.07],
            [0.026, cy - 0.158, 0.096],
            [0.0, cy - 0.162, 0.1],
            [0.03, cy - 0.104, 0.106],
            [0.0, cy - 0.106, 0.11],
            [0.075 * J, cy - 0.07, 0.07],
            [0.085 * J, cy - 0.035, 0.03],
          ]),
        ),
        beardMat,
      )
    } else if (look.beard === 'goatee') {
      part(
        head,
        hull(
          mirrorPts([
            [0.03, cy - 0.11, 0.1],
            [0.02, cy - 0.17, 0.09],
            [0.0, cy - 0.18, 0.085],
            [0.03, cy - 0.12, 0.08],
            [0.042, cy - 0.086, 0.104],
            [0.0, cy - 0.095, 0.113],
          ]),
        ),
        m.hair,
      )
    }
  }

  buildHair(head, ctx)
  buildHelmet(head, ctx)
}

// ── 头发：8~20 簇沿贝塞尔曲线收尖的发束，夸张地往后往上扬 ──────────────

type Region = 'front' | 'crown' | 'side' | 'back' | 'tail'
interface Lock {
  /** 发根：绕竖轴角度（0 = 正前，π = 后脑）、仰角（0 = 赤道，π/2 = 头顶） */
  az: number
  el: number
  /** 走向（头骨坐标）、梢头往哪翘 */
  flow: [number, number, number]
  lift: [number, number, number]
  len: number
  w: number
  region: Region
}

const L = (
  az: number,
  el: number,
  flow: [number, number, number],
  lift: [number, number, number],
  len: number,
  w: number,
  region: Region,
): Lock => ({ az, el, flow, lift, len, w, region })

/** 刺猬式短发：前额几簇往上往后冲，头顶往后扫、梢头上翘，鬓角和后脑往外支 */
function spikyLocks(scale = 1): Lock[] {
  const s = scale
  return [
    // 刘海：从发际线往上冲再往后（招牌）
    L(0, 0.55, [0, 1, 0.35], [0, 0.4, -1], 0.2 * s, 0.04, 'front'),
    L(-0.42, 0.5, [-0.25, 1, 0.3], [-0.2, 0.3, -1], 0.17 * s, 0.036, 'front'),
    L(0.42, 0.5, [0.25, 1, 0.3], [0.2, 0.3, -1], 0.17 * s, 0.036, 'front'),
    // 垂下来的一缕：挂在额角，不挡眼睛
    L(-0.62, 0.5, [-0.3, -0.5, 1], [-0.1, -1, 0.2], 0.12 * s, 0.026, 'front'),
    // 头顶：往后扫、梢头往上翘
    L(0, 1.05, [0, 0.35, -1], [0, 1, -0.3], 0.22 * s, 0.045, 'crown'),
    L(-0.7, 0.95, [-0.35, 0.3, -1], [-0.3, 1, -0.2], 0.2 * s, 0.04, 'crown'),
    L(0.7, 0.95, [0.35, 0.3, -1], [0.3, 1, -0.2], 0.2 * s, 0.04, 'crown'),
    // 两鬓：往后、往外支
    L(-1.35, 0.45, [-0.4, 0.15, -1], [-0.6, 0.6, -0.2], 0.16 * s, 0.035, 'side'),
    L(1.35, 0.45, [0.4, 0.15, -1], [0.6, 0.6, -0.2], 0.16 * s, 0.035, 'side'),
    // 后脑：往外、往上翘的几支
    L(Math.PI - 0.55, 0.45, [-0.35, -0.2, -1], [-0.3, 0.8, -0.4], 0.16 * s, 0.038, 'back'),
    L(Math.PI + 0.55, 0.45, [0.35, -0.2, -1], [0.3, 0.8, -0.4], 0.16 * s, 0.038, 'back'),
    L(Math.PI, 0.25, [0, -0.5, -1], [0, 0.6, -0.6], 0.15 * s, 0.04, 'back'),
  ]
}

function hairLocks(style: string, female: boolean): Lock[] {
  switch (style) {
    case 'mohawk':
      return [
        ...[0.35, 0.7, 1.05, 1.35].map((el, i) =>
          L(0, el, [0, 1, -0.5 - i * 0.2], [0, 0.4, -1], 0.2 + i * 0.02, 0.04, 'crown'),
        ),
        L(Math.PI, 1.2, [0, 0.6, -1], [0, 0.7, -0.4], 0.2, 0.04, 'crown'),
        L(Math.PI, 0.7, [0, 0.2, -1], [0, 0.8, -0.3], 0.18, 0.04, 'back'),
      ]
    case 'long':
    case 'braids':
    case 'bun': {
      const base = spikyLocks(female ? 0.85 : 1).filter(
        (l) => !(female && l.region === 'front' && l.az === 0),
      )
      const tails: Lock[] =
        style === 'long'
          ? [-0.6, -0.2, 0.2, 0.6].map((d) =>
              L(Math.PI + d, 0.55, [d * 0.4, -1, -0.35], [d * 0.6, -0.2, -0.6], 0.36, 0.05, 'tail'),
            )
          : style === 'braids'
            ? [-0.5, 0.5].map((d) =>
                L(Math.PI + d, 0.4, [d * 0.3, -1, -0.2], [0, -1, 0.1], 0.38, 0.03, 'tail'),
              )
            : [L(Math.PI, 0.85, [0, 0.4, -1], [0, 1, -0.2], 0.16, 0.06, 'back')]
      const sideLocks: Lock[] = female
        ? [-1, 1].map((sd) =>
            L(sd * 0.95, 0.4, [sd * 0.15, -1, 0.25], [sd * 0.2, -1, 0.3], 0.24, 0.032, 'side'),
          )
        : []
      return [...base, ...tails, ...sideLocks]
    }
    case 'bald':
      return []
    default:
      return spikyLocks(female ? 0.85 : 1)
  }
}

function buildHair(head: THREE.Group, ctx: KitCtx): void {
  const { look, gear, m } = ctx
  const cy = HEAD_CY
  // 拳斗士：短刺头或光头
  const style = gear === 'pugil' ? (look.hairStyle === 'bald' ? 'bald' : 'pugil') : look.hairStyle
  if (style === 'bald') return
  const helmet = HELMETED.includes(gear)
  const half = HALF_HELM.includes(gear)
  const center = new THREE.Vector3(0, cy + 0.02, -0.01)
  // 发帽：贴着颅顶，发际线在额头上面
  if (!helmet) {
    part(head, cap(0.124, 0.52, 8), m.hair, {
      p: [0, cy + 0.008, -0.008],
      r: [-0.32, 0, 0],
      s: [0.93, 1.05, 1.0],
    })
  }
  let locks = hairLocks(style === 'pugil' ? 'short' : style, look.female)
  if (style === 'pugil') locks = spikyLocks(0.55).filter((l) => l.region !== 'side')
  if (helmet) locks = locks.filter((l) => l.region === 'tail' || l.region === 'back')
  else if (half) locks = locks.filter((l) => l.region !== 'crown')
  // 蛮族更野：发束更长更乱
  const wild = gear === 'barbarian' ? 1.2 : 1
  const pivotPos = new THREE.Vector3(0, cy + 0.02, -0.09)
  let pivot: THREE.Group | null = null
  for (const lk of locks) {
    const surf = (k: number) =>
      new THREE.Vector3(
        Math.sin(lk.az) * Math.cos(lk.el) * 0.118 * k,
        cy + 0.02 + Math.sin(lk.el) * 0.128 * k,
        Math.cos(lk.az) * Math.cos(lk.el) * 0.122 * k - 0.008,
      )
    const flow = new THREE.Vector3(...lk.flow).normalize()
    const lift = new THREE.Vector3(...lk.lift).normalize()
    const len = lk.len * wild * (half && lk.region === 'front' ? 0.8 : 1)
    const p0 = surf(0.9)
    const p1 = surf(1.08).addScaledVector(flow, len * 0.25)
    const p2 = p1
      .clone()
      .addScaledVector(flow, len * 0.45)
      .addScaledVector(lift, len * 0.18)
    const p3 = p2
      .clone()
      .addScaledVector(flow, len * 0.3)
      .addScaledVector(lift, len * 0.32)
    const geo = strand([p0, p1, p2, p3], lk.w * 1.35, lk.w * 0.55, center, { seg: 4, radial: 4 })
    if (lk.region === 'tail') {
      // 发尾挂弹簧：跑动、挨打时甩
      if (!pivot) pivot = joint(head, 'hair', [pivotPos.x, pivotPos.y, pivotPos.z])
      geo.translate(-pivotPos.x, -pivotPos.y, -pivotPos.z)
      part(pivot, geo, m.hair)
    } else {
      part(head, geo, m.hair)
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
