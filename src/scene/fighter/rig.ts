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
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

import type { WeaponType } from '../../data/weapons'
import { fighterMaterials, type FighterMaterials } from '../toon'
import { buildHelmet, buildKit, gearOf, kitMats, type Gear, type KitCtx, type KitMats } from './kit'
import type { FighterLook } from './look'
import {
  cap,
  cyl,
  hull,
  joint,
  limb,
  loft,
  mane,
  Mats,
  metalCode,
  mirrorPts,
  mix,
  part,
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

/** 阵营色：我方蓝、敌方红。没有阵营时用文化布色 */
export const TEAM_COLOR = { blue: '#2F5FA8', red: '#A3242A' } as const

/**
 * 躯干：分层截面 → 竖向、环向都用 Catmull-Rom 插成光滑曲面（平滑法线，没有硬折边）。
 * 倒三角、胸大肌的鼓、背阔肌的撑开全靠截面的起伏来做。
 * 衣服、背心、胸甲是同一个曲面往外撑一圈、截一段高度 —— 永远贴身。
 * 层：[高度, 半宽(×肩宽或腰宽), 前沿 z(×B), 后沿 z(×B)]
 */
const TORSO_LAYERS: [number, (sx: number, wx: number) => number, number, number][] = [
  [0, (_s, w) => w, 0.13, -0.12],
  [0.18, (_s, w) => w * 1.04, 0.16, -0.13],
  [0.31, (s) => s * 0.78, 0.21, -0.14],
  [0.37, (s) => s * 0.88, 0.19, -0.14],
  [0.47, (s) => s * 0.72, 0.14, -0.12],
  [0.57, (s) => s * 0.46, 0.06, -0.09],
  [0.63, () => 0.1, 0.04, -0.08],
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
    const nY = Math.max(2, Math.round((yMax - yMin) / 0.075))
    const rings: THREE.Vector3[][] = []
    for (let i = 0; i <= nY; i++) {
      const y = yMin + ((yMax - yMin) * i) / nY
      const ring = new THREE.CatmullRomCurve3(ringAt(y), true, 'centripetal')
        .getPoints(14)
        .slice(0, 14)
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

  // ── 骨盆：一块包着腰布的块面 ──
  const pelvisPts = mirrorPts([
    [waistX, 0.08, 0.13 * B],
    [waistX, 0.08, -0.12 * B],
    [hipX + 0.02, -0.04, 0.14 * B],
    [hipX + 0.02, -0.04, -0.14 * B],
    [0.1 * B, -0.16, 0.1 * B],
    [0.1 * B, -0.16, -0.1 * B],
    [0, -0.2, 0.06],
  ])
  part(hips, hull(pelvisPts), km.cloth)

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
    ).userData.bare = true
    const knee = joint(hip, side < 0 ? 'kneeL' : 'kneeR', [0, -thighLen, 0])
    // 小腿：腿肚子鼓在后上方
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
    ).userData.bare = true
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
    part(foot, new THREE.CylinderGeometry(0.03, 0.03, 0.13, 8), skin, {
      p: [0, -footH + 0.035, 0.185],
      r: [0, 0, Math.PI / 2],
      s: [1, 1, 1.2],
    })
    part(foot, new THREE.BoxGeometry(0.15, 0.022, 0.31), km.leather, {
      p: [0, -footH + 0.006, 0.06],
    })
    return { root: hip, mid: knee, end: foot }
  })

  // ── 躯干 ──
  const spine = joint(hips, 'spine', [0, 0.06, 0])
  const sx = shoulderX
  const torso = torsoSurface(sx, waistX, B)
  part(spine, torso(1, 0, 0.63), skin).userData.torso = true
  if (F && gear !== 'murmillo' && gear !== 'thraex') {
    // 女性：束胸（各流派的上衣会再盖一层）
    part(spine, cyl(sx * 0.8, waistX * 1.05, 0.2, 10), km.cloth, {
      p: [0, 0.4, 0.0],
      s: [1, 1, 0.75],
    })
  }

  // ── 脖子（粗）和头：头放大，靠头盔、发型、胡子认人 ──
  part(spine, cyl(0.088 * B, 0.105 * B, 0.2), skin, { p: [0, 0.66, -0.01] })
  const head = joint(spine, 'head', [0, 0.71, 0])
  const skull = joint(head, 'skull', [0, 0, 0])
  skull.scale.setScalar(1.42)

  // ── 手臂：前臂比上臂粗，大拳头 ─────────────
  const upperLen = 0.3
  const foreLen = 0.28
  const arms = ([-1, 1] as const).map((side) => {
    const sh = joint(spine, side < 0 ? 'shoulderL' : 'shoulderR', [side * sx, 0.47, -0.01])
    // 三角肌：圆圆地包住肩头，跟着手臂转
    part(sh, new THREE.SphereGeometry(0.1 * B, 8, 5), skin, {
      p: [-side * 0.012, -0.045, 0],
      s: [0.95, 1.3, 0.92],
    })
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
    ).userData.bare = true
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
    ).userData.bare = true
    const hand = joint(el, side < 0 ? 'handL' : 'handR', [0, -foreLen, 0])
    if (gear !== 'pugil') {
      // 连指手套形的大手（1.4 倍）：一整块圆滑的掌 + 单独一块拇指。拳斗士的手整个包在拳套里
      part(hand, new THREE.SphereGeometry(0.062, 7, 5), skin, {
        p: [0, -0.07, 0.005],
        s: [0.88, 1.18, 0.78],
      })
      part(hand, new THREE.CapsuleGeometry(0.022, 0.045, 1, 5), skin, {
        p: [-side * 0.045, -0.06, 0.03],
        r: [0.3, 0, -side * 0.5],
      })
    }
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
    torso,
    coverTorso: (yMax) => {
      // 衣服盖住了下面一整段：光肉只留领口以上（省面数，也不会从衣服里戳出来）
      const m = spine.children.find((c) => c.userData.torso) as THREE.Mesh | undefined
      if (!m) return
      m.geometry.dispose()
      m.geometry = torso(1, Math.max(0, yMax - 0.06), 0.63)
    },
    pelvis: (grow, extraDrop) =>
      hull(pelvisPts.map(([x, y, z]) => [x * grow, y < 0 ? y - extraDrop : y + 0.01, z * grow])),
  }
  buildHead(skull, ctx)
  buildKit(ctx)

  for (const o of rig.root.getObjectsByProperty('isGroup', true)) {
    const n = o.name
    if (n === 'crest') rig.springs.push({ node: o, rest: 0, gain: 0.6, angle: 0, vel: 0 })
    else if (n === 'hair' || n === 'ribbon')
      rig.springs.push({ node: o, rest: 0.1, gain: n === 'ribbon' ? 1.0 : 0.6, angle: 0, vel: 0 })
    else if (n === 'cape') rig.springs.push({ node: o, rest: 0, gain: 0.5, angle: 0, vel: 0 })
    else if (n === 'flap') rig.springs.push({ node: o, rest: 0, gain: 0.25, angle: 0, vel: 0 })
  }

  buildWeapon(rig, weapon, ctx)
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
    if (kind === 'metal' || kind === 'leather' || kind === 'glow') {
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
    const code = metalCode(kind, mat.color)
    for (let i = 0; i < n; i++) {
      const u = (pos.getY(i) - bb.min.y) / span
      const f = 0.85 + 0.23 * u
      color[i * 3] = mat.color.r * f
      color[i * 3 + 1] = mat.color.g * f
      color[i * 3 + 2] = mat.color.b * f
      metal[i] = code
      skinIdx[i * 4] = bi
      skinW[i * 4] = 1
    }
    g.setAttribute('color', new THREE.BufferAttribute(color, 3))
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
  for (const name of ['position', 'color', 'skinIndex', 'skinWeight']) {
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

/** 头的尺寸（头骨坐标，外面再整体放大 1.42 倍）：半径与中心高度。kit.ts 的头盔按它包 */
export const HEAD_R = 0.12
export const HEAD_CY = 0.1

/**
 * 五官：眉骨压着眼窝、鼻梁、颧骨、嘴、下巴。全是几块小几何体，
 * 但有了眉骨的阴影和鼻子的侧光，远看就是一张「有表情的脸」而不是个蛋。
 */
function buildFace(head: THREE.Group, ctx: KitCtx): void {
  const { look, m, mats, gear } = ctx
  const R = HEAD_R
  const cy = HEAD_CY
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
    part(head, new THREE.SphereGeometry(0.026, 6, 3), eyeShade, {
      p: [sx * 0.04, cy + 0.017, z - 0.014],
      s: [1.15, 0.5, 0.5],
    })
    part(head, new THREE.SphereGeometry(0.0035, 3, 2), glint, {
      p: [sx * 0.038, cy + 0.018, z - 0.004],
    })
    // 眉毛：嵌在眉骨上，内低外高，皱着
    part(head, new THREE.BoxGeometry(0.056, 0.016, 0.02), m.hair, {
      p: [sx * 0.044, cy + 0.045, z - 0.006],
      r: [-0.25, 0, sx * 0.2],
    })
    // 颧骨
    part(head, new THREE.SphereGeometry(0.022, 5, 4), m.skin, {
      p: [sx * 0.056, cy - 0.016, z - 0.04],
      s: [1, 0.6, 0.8],
    })
  }
  // 鼻子：上窄下宽的楔子，鼻尖往前探；拳斗士的鼻子被打歪过
  const broken = gear === 'pugil'
  part(head, new THREE.ConeGeometry(broken ? 0.032 : 0.026, 0.07, 4), m.skinWarm, {
    p: [broken ? 0.006 : 0, cy - 0.008, z + 0.004],
    r: [-0.3, Math.PI / 4, broken ? 0.25 : 0],
    s: [1, 1, 0.8],
  })
  // 嘴
  part(head, new THREE.BoxGeometry(0.036, 0.005, 0.01), mats.get('#8a3a2c'), {
    p: [0, cy - 0.056, z - 0.014],
  })
  // 下巴：男的方、女的尖
  part(head, new THREE.SphereGeometry(0.032, 6, 4), m.skin, {
    p: [0, cy - 0.088, z - 0.054],
    s: look.female ? [0.8, 0.8, 0.8] : [1.3, 0.8, 0.9],
  })
  if (look.beard === 'full' || look.beard === 'goatee') {
    // 唇上胡嵌进脸里，和下面的胡子连成一块
    part(head, new THREE.BoxGeometry(0.08, 0.02, 0.03), m.hair, {
      p: [0, cy - 0.044, z - 0.018],
      r: [0.2, 0, 0],
    })
  }
  if (look.scar || broken) {
    part(head, new THREE.BoxGeometry(0.005, 0.05, 0.006), m.skinShade, {
      p: [0.05, cy - 0.045, R * 0.86],
      r: [0, 0.5, 0.35],
    })
  }
  if (gear === 'barbarian') {
    // 战纹：阵营色的一道横过眼睛
    part(head, new THREE.BoxGeometry(0.17, 0.018, 0.02), m.cloth, {
      p: [0, cy + 0.012, z - 0.03],
      s: [1, 1, 1],
    })
  }
}

/** 头盔把头整个包住的流派：头发不画（长发辫子还是会从后面露出来） */
const HELMETED: readonly Gear[] = ['murmillo', 'thraex', 'hoplo', 'archer']
/** 戴网格面罩：脸不画 */
const VISORED: readonly Gear[] = ['murmillo', 'thraex']

function buildHead(head: THREE.Group, ctx: KitCtx): void {
  const { look, m, gear } = ctx
  const R = HEAD_R
  const cy = HEAD_CY
  // 头：平滑的椭球，下巴略收
  // 戴面罩的头整个包在盔里，少几刀就够
  const visored = VISORED.includes(gear)
  part(head, new THREE.SphereGeometry(R, visored ? 8 : 10, visored ? 6 : 7), m.skin, {
    p: [0, cy, 0],
    s: [look.female ? 0.9 : 0.95, 1.12, 1.02],
  })
  if (!visored) buildFace(head, ctx)
  for (const sx of [-1, 1]) {
    part(head, new THREE.SphereGeometry(0.024, 5, 4), m.skinWarm, {
      p: [sx * R * 0.93, cy - 0.005, -0.005],
      s: [0.5, 1.2, 0.9],
    })
  }

  // 胡子：一整块体积
  if (!VISORED.includes(gear)) {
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
      part(head, cap(R * 0.94, 0.5, 9), m.hair, {
        p: [0, cy - 0.062, 0.014],
        r: [Math.PI, 0, 0],
        s: [1.02, 0.95, 1.0],
      })
    }
  }

  const helmet = HELMETED.includes(gear)
  // 拳斗士：光头或短发
  const style = gear === 'pugil' ? (look.hairStyle === 'bald' ? 'bald' : 'short') : look.hairStyle
  if (!helmet && style !== 'bald') {
    if (style === 'mohawk') {
      mane(
        head,
        [
          [0, cy + 0.1, 0.1],
          [0, cy + 0.14, 0],
          [0, cy + 0.1, -0.1],
        ],
        m.hair,
        { count: 6, r: 0.03, width: 0.6, taper: 0.3 },
      )
    } else {
      // 发帽跟头一样拉长，否则头皮会从头发里戳出来；蛮族的头发更蓬
      const wild = gear === 'barbarian' ? 1.08 : 1
      part(head, cap(R * 1.09, 0.5, 9), m.hair, {
        p: [0, cy + 0.012, -0.012],
        r: [-0.25, 0, 0],
        s: [wild, 1.16 * wild, 1.06 * wild],
      })
    }
  }
  if (gear !== 'pugil' && (style === 'long' || style === 'braids')) {
    const pivot = joint(head, 'hair', [0, cy + 0.04, -0.08])
    if (style === 'long') {
      part(pivot, new THREE.BoxGeometry(0.2, 0.28, 0.05), m.hair, { p: [0, -0.13, -0.01] })
    } else {
      for (const sx of [-1, 1]) {
        part(pivot, cyl(0.024, 0.016, 0.32, 5), m.hair, { p: [sx * 0.08, -0.2, 0.02] })
      }
    }
  } else if (style === 'bun' && !helmet) {
    part(head, new THREE.IcosahedronGeometry(0.05, 0), m.hair, { p: [0, cy + 0.08, -0.1] })
  }

  buildHelmet(head, ctx)
}

/** 释放一具模型的几何体与材质。战斗结束、工坊重抽时调用。 */
export function disposeRig(rig: Rig): void {
  rig.mesh?.geometry.dispose()
  rig.outline?.geometry.dispose()
  rig.mesh?.skeleton.dispose()
  rig.materials.body.dispose()
  rig.materials.outline.dispose()
}
