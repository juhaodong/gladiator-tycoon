// VRM 标准化骨骼的定格姿势。
//
// 规范坐标：面朝 +Z、左手在 +X、y 朝上、原点在脚底（VRM 1.0 的约定）。VRM 0.x 面朝 −Z，
// 进出时绕 Y 转 180°（x、z 取反）。
//
// 躯干和头用 FK（每节骨骼一个欧拉角，静止姿态是 T-pose 轴和世界对齐）；
// 手脚用两节 IK：给手 / 脚在规范坐标里的目标点和肘 / 膝的朝向点，自动算出上下臂、大小腿的旋转。
// 这样换底模（臂长腿长不同）姿势照样落在同一个位置，盾和剑也能按「世界朝向」挂。
import * as THREE from 'three'
import type { VRM, VRMHumanBoneName } from '@pixiv/three-vrm'

type V3 = [number, number, number]

export interface Limb {
  /** 手腕 / 脚踝目标（规范坐标，米） */
  to: V3
  /** 肘 / 膝朝向的点 */
  pole: V3
}

export interface VrmPose {
  /** 臀部平移（米，规范坐标） */
  hipsOffset?: V3
  /** FK：骨骼名 → 欧拉角（YXZ，规范坐标） */
  fk?: Partial<Record<VRMHumanBoneName, V3>>
  leftHand?: Limb
  rightHand?: Limb
  leftFoot?: Limb
  rightFoot?: Limb
  /** 手指弯曲 0..1 */
  leftGrip?: number
  rightGrip?: number
}

/** 工坊调姿势用：?vp={json} 浅合并覆盖 */
export const VRM_POSE_OVERRIDE: { value: VrmPose | null } = { value: null }

/** 姿势数值的参考臀高（米） */
const REF_HIPS = 0.87

const e = new THREE.Euler()
const q = new THREE.Quaternion()
const q2 = new THREE.Quaternion()
const v = new THREE.Vector3()

interface Rest {
  hips: THREE.Vector3
  /** 每节骨骼静止时的世界朝向（指向子骨骼）和段长 */
  len: Map<VRMHumanBoneName, number>
  dir: Map<VRMHumanBoneName, THREE.Vector3>
  rot: Map<VRMHumanBoneName, THREE.Quaternion>
}
const rests = new WeakMap<VRM, Rest>()

const CHAINS: [VRMHumanBoneName, VRMHumanBoneName, VRMHumanBoneName][] = [
  ['leftUpperArm', 'leftLowerArm', 'leftHand'],
  ['rightUpperArm', 'rightLowerArm', 'rightHand'],
  ['leftUpperLeg', 'leftLowerLeg', 'leftFoot'],
  ['rightUpperLeg', 'rightLowerLeg', 'rightFoot'],
]

function restOf(vrm: VRM): Rest {
  let r = rests.get(vrm)
  if (r) return r
  const h = vrm.humanoid
  h.resetNormalizedPose()
  vrm.scene.updateMatrixWorld(true)
  r = {
    hips: h.getNormalizedBoneNode('hips')!.position.clone(),
    len: new Map(),
    dir: new Map(),
    rot: new Map(),
  }
  for (const [a, b, c] of CHAINS) {
    const pa = h.getNormalizedBoneNode(a)!.getWorldPosition(new THREE.Vector3())
    const pb = h.getNormalizedBoneNode(b)!.getWorldPosition(new THREE.Vector3())
    const pc = h.getNormalizedBoneNode(c)!.getWorldPosition(new THREE.Vector3())
    r.len.set(a, pa.distanceTo(pb))
    r.len.set(b, pb.distanceTo(pc))
    r.dir.set(a, pb.clone().sub(pa).normalize())
    r.dir.set(b, pc.clone().sub(pb).normalize())
  }
  for (const n of ['leftHand', 'rightHand', 'leftFoot', 'rightFoot'] as VRMHumanBoneName[])
    r.rot.set(n, h.getNormalizedBoneNode(n)!.getWorldQuaternion(new THREE.Quaternion()))
  rests.set(vrm, r)
  return r
}

/** 把节点的世界朝向设成 world（按父节点换算成局部） */
function setWorldQuat(node: THREE.Object3D, world: THREE.Quaternion) {
  node.parent!.getWorldQuaternion(q2)
  node.quaternion.copy(q2.invert().multiply(world))
  node.updateMatrixWorld(true)
}

/** 让骨骼从静止方向转到 dir（最短弧），世界朝向 = 转动 × 静止朝向 */
function aim(
  node: THREE.Object3D,
  restDir: THREE.Vector3,
  dir: THREE.Vector3,
  restWorld: THREE.Quaternion,
) {
  q.setFromUnitVectors(restDir, dir).multiply(restWorld)
  setWorldQuat(node, q)
}

export function applyVrmPose(vrm: VRM, base: VrmPose) {
  const pose = VRM_POSE_OVERRIDE.value ? { ...base, ...VRM_POSE_OVERRIDE.value } : base
  const rest = restOf(vrm)
  const h = vrm.humanoid
  const S = vrm.meta?.metaVersion === '0' ? -1 : 1
  // 姿势按参考身高（成年女底模，臀高 0.87m）写，换底模按臀高等比缩放
  const k = rest.hips.y / REF_HIPS
  /** 规范坐标 → 世界 */
  const W = (p: V3) =>
    vrm.scene.localToWorld(new THREE.Vector3(p[0] * S * k, p[1] * k, p[2] * S * k))
  h.resetNormalizedPose()
  // 静止世界朝向：标准化骨骼静止时和场景同向
  const sceneQ = vrm.scene.getWorldQuaternion(new THREE.Quaternion())

  const hips = h.getNormalizedBoneNode('hips')!
  hips.position.copy(rest.hips)
  if (pose.hipsOffset) {
    const [x, y, z] = pose.hipsOffset
    hips.position.add(v.set(x * S * k, y * k, z * S * k))
  }
  for (const [name, r] of Object.entries(pose.fk ?? {})) {
    const node = h.getNormalizedBoneNode(name as VRMHumanBoneName)
    if (!node || !r) continue
    e.set(r[0] * S, r[1], r[2] * S, 'YXZ')
    node.quaternion.setFromEuler(e)
  }
  vrm.scene.updateMatrixWorld(true)

  const limbs: [Limb | undefined, number][] = [
    [pose.leftHand, 0],
    [pose.rightHand, 1],
    [pose.leftFoot, 2],
    [pose.rightFoot, 3],
  ]
  for (const [limb, i] of limbs) {
    if (!limb) continue
    const [a, b, c] = CHAINS[i]
    const na = h.getNormalizedBoneNode(a)!
    const nb = h.getNormalizedBoneNode(b)!
    const nc = h.getNormalizedBoneNode(c)!
    const l1 = rest.len.get(a)!
    const l2 = rest.len.get(b)!
    const root = na.getWorldPosition(new THREE.Vector3())
    const target = W(limb.to)
    const pole = W(limb.pole)
    const toT = target.clone().sub(root)
    const d = THREE.MathUtils.clamp(toT.length(), Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-3)
    const dir = toT.normalize()
    // 肘 / 膝：余弦定理
    const cosA = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA))
    const side = pole.clone().sub(root)
    side.sub(dir.clone().multiplyScalar(side.dot(dir))).normalize()
    const elbow = root
      .clone()
      .add(dir.clone().multiplyScalar(cosA * l1))
      .add(side.multiplyScalar(sinA * l1))
    aim(na, rest.dir.get(a)!, elbow.clone().sub(root).normalize(), sceneQ)
    // 下段：先跟着上段转，再在此基础上对准
    const nbRestWorld = na.getWorldQuaternion(new THREE.Quaternion())
    const nbRestDir = rest.dir
      .get(b)!
      .clone()
      .applyQuaternion(q.setFromUnitVectors(rest.dir.get(a)!, elbow.clone().sub(root).normalize()))
    const eb = nb.getWorldPosition(new THREE.Vector3())
    q.setFromUnitVectors(nbRestDir, target.clone().sub(eb).normalize()).multiply(nbRestWorld)
    setWorldQuat(nb, q)
    // 手腕 / 脚踝：手顺着前臂；脚掌保持水平朝身体前方（跟着臀部转向）
    if (i >= 2) {
      const hq = hips.getWorldQuaternion(new THREE.Quaternion())
      setWorldQuat(nc, hq)
    }
  }

  // 手指：除拇指外按握拳程度弯曲（绕规范 Z：左手负、右手正）
  for (const [g, sideName, sgn] of [
    [pose.leftGrip, 'left', -1],
    [pose.rightGrip, 'right', 1],
  ] as const) {
    if (!g) continue
    for (const f of ['Index', 'Middle', 'Ring', 'Little'])
      for (const [seg, k] of [
        ['Proximal', 1.2],
        ['Intermediate', 1.4],
        ['Distal', 0.9],
      ] as const) {
        const n = h.getNormalizedBoneNode(`${sideName}${f}${seg}` as VRMHumanBoneName)
        if (n) n.quaternion.setFromEuler(e.set(0, 0, sgn * g * k * S, 'YXZ'))
      }
    // 拇指：收到食指外侧压住（握拳，不翘）
    const th = h.getNormalizedBoneNode(`${sideName}ThumbProximal` as VRMHumanBoneName)
    if (th) th.quaternion.setFromEuler(e.set(0, -sgn * 0.75 * g, 0, 'YXZ'))
    for (const seg of ['Intermediate', 'Distal'])
      h.getNormalizedBoneNode(
        `${sideName}Thumb${seg}` as VRMHumanBoneName,
      )?.quaternion.setFromEuler(e.set(0, -sgn * 0.6 * g, 0, 'YXZ'))
  }
}

/**
 * 鱼盔斗士亮相（E2 那套规则）：重心压在后面的右腿上，胯往右顶、右胯高；
 * 胯朝持盾一侧扭、胸再扭回镜头，头再多转一点看镜头；
 * 盾立在身前左侧，剑手屈肘举在肩前，剑尖朝前上方。
 */
export const MURMILLO_HERO: VrmPose = {
  // 重心压低：胯往下沉、往后坐，两脚大开，像随时要扑出去
  hipsOffset: [-0.06, -0.15, -0.05],
  fk: {
    hips: [0.06, -0.5, -0.1],
    // 上身往前压、胸挺出去，肩膀往前收（拳击手的架势）
    spine: [0.14, 0.16, 0.07],
    chest: [0.1, 0.16, 0.05],
    upperChest: [0.02, 0.12, 0.03],
    neck: [-0.1, 0.08, 0.03],
    // 头歪着、下巴压低、眼睛往上看镜头
    head: [0.02, 0.18, 0.14],
  },
  // 持盾臂：肘尖朝外下，前臂斜着从身体左前方伸出，盾挡在左半身前，右半身和脸露出来
  leftHand: { to: [0.12, 0.92, 0.34], pole: [1.0, -0.25, 0.05] },
  // 剑手：肘尖朝外上，拳头拉到右肩后上方，剑蓄势待发，不挡脸
  rightHand: { to: [-0.42, 1.3, -0.12], pole: [-1.0, 0.7, -0.2] },
  // 后腿蹬直撑地；前腿大弓步、膝盖往外撇
  rightFoot: { to: [-0.22, 0.09, -0.22], pole: [-0.3, 0.5, 1.0] },
  leftFoot: { to: [0.4, 0.1, 0.3], pole: [1.0, 0.5, 0.8] },
  leftGrip: 1,
  rightGrip: 1,
}

/** 七个流派（对应武器类型，见 scene/fighter/kit.ts 顶部的表） */
export type VrmGear = 'murmillo' | 'thraex' | 'barbarian' | 'hoplo' | 'veles' | 'archer' | 'pugil'
export const VRM_GEARS: VrmGear[] = [
  'murmillo',
  'thraex',
  'barbarian',
  'hoplo',
  'veles',
  'archer',
  'pugil',
]

const withHands = (
  base: VrmPose,
  leftHand: Limb,
  rightHand: Limb,
  extra: Partial<VrmPose> = {},
): VrmPose => ({ ...base, leftHand, rightHand, ...extra })

/**
 * 各流派的亮相：身体（低重心大弓步、上身前压）沿用鱼盔那套，只换两只手：
 *   色雷斯：小方盾护胸，弯刀压低往前探；蛮族：双手把大剑扛在右肩后；
 *   重装枪：盾同鱼盔，右手握长枪竖在身侧；投枪：左手前指瞄准，右手把投枪举过肩；
 *   弓斗士：左臂前伸持弓，右手拉弦到下巴；拳斗士：双拳护在脸前。
 */
export const VRM_HERO: Record<VrmGear, VrmPose> = {
  murmillo: MURMILLO_HERO,
  thraex: withHands(
    MURMILLO_HERO,
    { to: [0.14, 0.98, 0.32], pole: [1.0, -0.25, 0.05] },
    { to: [-0.3, 0.92, 0.36], pole: [-1.0, -0.3, -0.2] },
  ),
  barbarian: withHands(
    MURMILLO_HERO,
    // 左手握拳在前；右手把大剑扛在右肩上，剑身斜指身后
    { to: [0.2, 1.0, 0.4], pole: [0.8, -0.6, -0.2] },
    { to: [-0.16, 1.28, 0.1], pole: [-1.0, -0.4, 0.2] },
  ),
  hoplo: withHands(
    MURMILLO_HERO,
    // 盾护在胸前；右手过肩反握长枪，枪尖朝前下方，随时刺出
    { to: [0.2, 0.86, 0.32], pole: [1.0, -0.4, 0.0] },
    { to: [-0.26, 1.3, 0.0], pole: [-1.0, 0.4, -0.5] },
  ),
  veles: withHands(
    MURMILLO_HERO,
    // 左臂微弯前指，手掌张开指向目标；右手把投枪举过肩
    { to: [0.3, 1.1, 0.32], pole: [0.6, -1.0, -0.3] },
    { to: [-0.3, 1.28, -0.14], pole: [-1.0, 0.3, -0.2] },
    { leftGrip: 0 },
  ),
  archer: withHands(
    MURMILLO_HERO,
    { to: [0.42, 1.04, 0.3], pole: [1.0, -0.6, -0.3] },
    { to: [-0.04, 1.08, 0.08], pole: [-1.0, 0.2, -0.6] },
    { rightGrip: 0.6 },
  ),
  pugil: withHands(
    MURMILLO_HERO,
    // 高位护架：双拳举到脸前两侧，中间留缝露出眼睛
    { to: [0.12, 1.1, 0.34], pole: [1.0, -0.9, 0.0] },
    { to: [-0.13, 1.07, 0.31], pole: [-1.0, -0.9, 0.0] },
  ),
}
