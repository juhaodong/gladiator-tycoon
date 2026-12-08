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

import { clipBones, type ClipPose } from '../anim/clips'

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
  /**
   * 手持物的指向（规范方向：刃尖 / 枪尖朝哪）和权重：0 = 亮相时挂上去的样子（跟着手腕），
   * 1 = 完全按这个方向。出招时用它让剑尖、枪尖跟着招式走。
   */
  leftTip?: V3
  rightTip?: V3
  tipW?: number
  /** 弓弦拉开程度 0..1（弦中点拉到右手） */
  bowDraw?: number
  /**
   * 现成动画片段的一帧（anim/clips.ts）：先把全身骨骼按它摆好，fk / 手脚 IK 有给的再盖上去。
   * 臀部位移用片段自带的（hipsOffset 不再生效），脚会被落回地面。
   */
  clip?: ClipPose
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
  /** 静止时脚踝离地多高（场景局部坐标） */
  ankle: number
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
    ankle: vrm.scene.worldToLocal(
      h.getNormalizedBoneNode('leftFoot')!.getWorldPosition(new THREE.Vector3()),
    ).y,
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

const CLIP_PARENT: Partial<Record<VRMHumanBoneName, VRMHumanBoneName>> = {
  spine: 'hips',
  chest: 'spine',
  upperChest: 'chest',
  neck: 'upperChest',
  head: 'neck',
  leftShoulder: 'upperChest',
  rightShoulder: 'upperChest',
  leftUpperArm: 'leftShoulder',
  rightUpperArm: 'rightShoulder',
  leftLowerArm: 'leftUpperArm',
  rightLowerArm: 'rightUpperArm',
  leftHand: 'leftLowerArm',
  rightHand: 'rightLowerArm',
  leftUpperLeg: 'hips',
  rightUpperLeg: 'hips',
  leftLowerLeg: 'leftUpperLeg',
  rightLowerLeg: 'rightUpperLeg',
  leftFoot: 'leftLowerLeg',
  rightFoot: 'rightLowerLeg',
  leftToes: 'leftFoot',
  rightToes: 'rightFoot',
}
const carry = new Map<VRMHumanBoneName, THREE.Quaternion>()
const p1 = new THREE.Vector3()
const p2 = new THREE.Vector3()

/**
 * 按动画片段的一帧摆全身。片段里是标准化骨骼的局部旋转（规范坐标），VRM0 的 x、z 取反。
 * 底模缺的骨骼（比如没有 upperChest）把它的旋转并给子骨骼。最后把较低的那只脚落到片段里的高度，
 * 这样腿长比例不同的底模脚也踩在地上。
 */
function applyClip(vrm: VRM, clip: ClipPose, rest: Rest, S: number) {
  const h = vrm.humanoid
  const names = clipBones()
  carry.clear()
  for (let b = 0; b < names.length; b++) {
    const name = names[b]
    const i = b * 4
    q.set(clip.q[i] * S, clip.q[i + 1], clip.q[i + 2] * S, clip.q[i + 3])
    const par = CLIP_PARENT[name]
    const up = par ? carry.get(par) : undefined
    if (up) q.premultiply(up)
    const node = h.getNormalizedBoneNode(name)
    if (node) node.quaternion.copy(q)
    else carry.set(name, q.clone())
  }
  const hips = h.getNormalizedBoneNode('hips')!
  const H = rest.hips.y
  hips.position.set(
    rest.hips.x + clip.hips[0] * H * S,
    rest.hips.y + clip.hips[1] * H,
    rest.hips.z + clip.hips[2] * H * S,
  )
  vrm.scene.updateMatrixWorld(true)
  const lf = vrm.scene.worldToLocal(h.getNormalizedBoneNode('leftFoot')!.getWorldPosition(p1)).y
  const rf = vrm.scene.worldToLocal(h.getNormalizedBoneNode('rightFoot')!.getWorldPosition(p2)).y
  hips.position.y += rest.ankle + clip.low * H - Math.min(lf, rf)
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
  if (pose.clip) applyClip(vrm, pose.clip, rest, S)
  else if (pose.hipsOffset) {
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
    // 左手握拳在前；右拳收在右锁骨前（胸口高），大剑平扛在右肩上，剑尖朝后上方
    { to: [0.2, 1.0, 0.4], pole: [0.8, -0.6, -0.2] },
    { to: [-0.16, 0.95, 0.22], pole: [-1.0, -0.6, 0.1] },
  ),
  hoplo: withHands(
    MURMILLO_HERO,
    // 盾护在胸前；右肘往外上抬，拳头在头侧，枪杆贴着头旁边、高过肩线往前平指，随时刺出
    { to: [0.2, 0.86, 0.32], pole: [1.0, -0.4, 0.0] },
    { to: [-0.36, 1.42, -0.02], pole: [-1.0, 0.9, -0.3] },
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

// ══ 出招（I1）══════════════════════════════════════════════════════════
//
// 一招 = 几个关键姿势按进度 t（0..1）插值：架势 → 蓄力（身体反向拧 20~30°、重心后坐）→ 定住 2~3 帧
// → 出手（很快，带过前脚）→ 命中顿帧 → 再带过去一点 → 慢慢回到架势。
// 时间只看 t，不读时钟：逐帧截图、慢放、回放都一样。

export interface VrmAttack {
  /** 一招多少秒 */
  dur: number
  /** 命中时刻（t） */
  hit: number
  /** 顿帧结束 */
  hitstopEnd: number
  /** 刀光 / 速度线开始采样（出手起点） */
  strikeFrom: number
  /** 刀光采样到这里为止（带过头的终点） */
  strikeTo: number
  /** 飞出去的：出手（松弦 / 脱手）时刻；之后手里那支藏起来，到 reload 再出现 */
  release?: number
  reload?: number
  kind: 'slash' | 'thrust' | 'punch' | 'throw' | 'shoot'
  keys: [number, VrmPose][]
}

const lerp = (a: number, b: number, w: number) => a + (b - a) * w
const lerp3 = (a: V3 | undefined, b: V3 | undefined, w: number): V3 | undefined =>
  a && b ? [lerp(a[0], b[0], w), lerp(a[1], b[1], w), lerp(a[2], b[2], w)] : (b ?? a)
const lerpLimb = (a: Limb | undefined, b: Limb | undefined, w: number): Limb | undefined =>
  a && b ? { to: lerp3(a.to, b.to, w)!, pole: lerp3(a.pole, b.pole, w)! } : (b ?? a)

/** 两个姿势插值（缺的项按 0 / 另一边） */
export function lerpPose(a: VrmPose, b: VrmPose, w: number): VrmPose {
  const fk: Partial<Record<VRMHumanBoneName, V3>> = {}
  const names = new Set([...Object.keys(a.fk ?? {}), ...Object.keys(b.fk ?? {})])
  for (const n of names) {
    const k = n as VRMHumanBoneName
    fk[k] = lerp3(a.fk?.[k] ?? [0, 0, 0], b.fk?.[k] ?? [0, 0, 0], w)
  }
  return {
    hipsOffset: lerp3(a.hipsOffset ?? [0, 0, 0], b.hipsOffset ?? [0, 0, 0], w),
    fk,
    leftHand: lerpLimb(a.leftHand, b.leftHand, w),
    rightHand: lerpLimb(a.rightHand, b.rightHand, w),
    leftFoot: lerpLimb(a.leftFoot, b.leftFoot, w),
    rightFoot: lerpLimb(a.rightFoot, b.rightFoot, w),
    leftGrip: lerp(a.leftGrip ?? 0, b.leftGrip ?? 0, w),
    rightGrip: lerp(a.rightGrip ?? 0, b.rightGrip ?? 0, w),
    leftTip: lerp3(a.leftTip, b.leftTip, w),
    rightTip: lerp3(a.rightTip, b.rightTip, w),
    tipW: lerp(a.tipW ?? 0, b.tipW ?? 0, w),
    bowDraw: lerp(a.bowDraw ?? 0, b.bowDraw ?? 0, w),
  }
}

const smooth = (x: number) => x * x * (3 - 2 * x)

/** 出招第 t（0..1）时的姿势。段内缓动：出手段用「快出慢收」，其余平滑 */
export function vrmAttackPose(gear: VrmGear, t: number): VrmPose {
  const { keys } = VRM_ATTACK[gear]
  if (t <= keys[0][0]) return keys[0][1]
  for (let i = 1; i < keys.length; i++) {
    const [t1, p1] = keys[i]
    const [t0, p0] = keys[i - 1]
    if (t <= t1) {
      const x = (t - t0) / Math.max(1e-6, t1 - t0)
      // 出手段（到命中为止）：一出去就很快（ease-out 三次）
      const w = t1 === VRM_ATTACK[gear].hit ? 1 - Math.pow(1 - x, 3) : smooth(x)
      return lerpPose(p0, p1, w)
    }
  }
  return keys[keys.length - 1][1]
}

/** 身体的三个关键姿势（在亮相的低重心弓步上改） */
const H = MURMILLO_HERO
const BODY = {
  stance: { hipsOffset: H.hipsOffset, fk: H.fk, leftFoot: H.leftFoot, rightFoot: H.rightFoot },
  // 蓄力：胯和胸一起往回拧约 28°、上身后仰、重心坐到后腿
  wind: {
    hipsOffset: [-0.1, -0.16, -0.13] as V3,
    fk: {
      hips: [0.02, -0.74, -0.12],
      spine: [0.04, 0.0, 0.06],
      chest: [0.02, 0.06, 0.04],
      upperChest: [0.0, 0.06, 0.02],
      neck: [-0.08, 0.3, 0.03],
      head: [0.0, 0.3, 0.1],
    } as VrmPose['fk'],
    leftFoot: H.leftFoot,
    rightFoot: H.rightFoot,
  },
  // 出手：胯拧回正前、上身扑出去，前脚再跨出一步，重心压到前腿
  strike: {
    hipsOffset: [0.0, -0.22, 0.14] as V3,
    fk: {
      hips: [0.16, 0.12, -0.04],
      spine: [0.3, 0.22, 0.04],
      chest: [0.16, 0.2, 0.02],
      upperChest: [0.06, 0.12, 0.0],
      neck: [-0.3, -0.2, 0.0],
      head: [-0.12, -0.16, 0.06],
    } as VrmPose['fk'],
    leftFoot: { to: [0.34, 0.1, 0.62], pole: [1.0, 0.5, 1.0] } as Limb,
    rightFoot: { to: [-0.22, 0.09, -0.3], pole: [-0.3, 0.5, 1.0] } as Limb,
  },
  // 带过头：再往前送一点
  follow: {
    hipsOffset: [0.02, -0.23, 0.18] as V3,
    fk: {
      hips: [0.18, 0.24, -0.02],
      spine: [0.34, 0.26, 0.02],
      chest: [0.18, 0.22, 0.0],
      upperChest: [0.06, 0.12, 0.0],
      neck: [-0.34, -0.26, 0.0],
      head: [-0.14, -0.2, 0.06],
    } as VrmPose['fk'],
    leftFoot: { to: [0.34, 0.1, 0.62], pole: [1.0, 0.5, 1.0] } as Limb,
    rightFoot: { to: [-0.2, 0.09, -0.26], pole: [-0.3, 0.5, 1.0] } as Limb,
  },
}

type Hands = Pick<
  VrmPose,
  'leftHand' | 'rightHand' | 'leftTip' | 'rightTip' | 'tipW' | 'leftGrip' | 'rightGrip' | 'bowDraw'
>
const L = (to: V3, pole: V3): Limb => ({ to, pole })

/**
 * 标准一招：架势 0 → 蓄力 0.36 → 定住到 0.44 → 出手命中 0.54 → 顿帧到 0.6 → 带过头 0.68 → 回架势 1。
 * 回到架势前多停一下在「收招」位（明显回架）。
 */
function melee(
  gear: VrmGear,
  kind: VrmAttack['kind'],
  wind: Hands,
  strike: Hands,
  follow: Hands,
  dur = 0.9,
): VrmAttack {
  const stance = VRM_HERO[gear]
  const s: VrmPose = { ...stance, ...BODY.stance, tipW: 0 }
  const tipStance = { leftTip: wind.leftTip, rightTip: wind.rightTip }
  return {
    dur,
    kind,
    hit: 0.54,
    hitstopEnd: 0.6,
    strikeFrom: 0.455,
    strikeTo: 0.68,
    keys: [
      [0, { ...s, ...tipStance }],
      [0.36, { ...stance, ...BODY.wind, ...wind, tipW: 1 }],
      [0.44, { ...stance, ...BODY.wind, ...wind, tipW: 1 }],
      [0.54, { ...stance, ...BODY.strike, ...strike, tipW: 1 }],
      [0.6, { ...stance, ...BODY.strike, ...strike, tipW: 1 }],
      [0.68, { ...stance, ...BODY.follow, ...follow, tipW: 1 }],
      [0.86, { ...s, ...tipStance, tipW: 0.3 }],
      [1, { ...s, ...tipStance }],
    ],
  }
}

/** 投掷 / 射箭：蓄力长一点，出手（脱手 / 松弦）后人回架势，东西自己飞 */
function ranged(
  gear: VrmGear,
  kind: 'throw' | 'shoot',
  wind: Hands,
  release: Hands,
  dur: number,
): VrmAttack {
  const stance = VRM_HERO[gear]
  const s: VrmPose = { ...stance, ...BODY.stance, tipW: 0 }
  const tipStance = { leftTip: wind.leftTip, rightTip: wind.rightTip }
  // 弓手身体拧得少（要瞄），投枪的照常
  const bodyW = kind === 'shoot' ? lerpPose(s, { ...s, ...BODY.wind }, 0.4) : { ...s, ...BODY.wind }
  const bodyS =
    kind === 'shoot' ? lerpPose(s, { ...s, ...BODY.strike }, 0.25) : { ...s, ...BODY.strike }
  return {
    dur,
    kind,
    release: kind === 'shoot' ? 0.49 : 0.53,
    hit: 0.62,
    hitstopEnd: 0.68,
    strikeFrom: 0.44,
    strikeTo: 0.6,
    reload: 0.92,
    keys: [
      [0, { ...s, ...tipStance }],
      [0.4, { ...bodyW, ...wind, tipW: 1 }],
      [0.48, { ...bodyW, ...wind, tipW: 1 }],
      [0.54, { ...bodyS, ...release, tipW: 1 }],
      [0.72, { ...bodyS, ...release, tipW: 1 }],
      [1, { ...s, ...tipStance }],
    ],
  }
}

const SHIELD_PUSH = L([0.3, 1.04, 0.52], [1.0, -0.3, 0.1])
const SHIELD_WIND = L([0.16, 0.98, 0.3], [1.0, -0.25, 0.05])

export const VRM_ATTACK: Record<VrmGear, VrmAttack> = {
  // 鱼盔：剑收到腰后，盾往外一推，剑从盾的右下侧直刺出去
  murmillo: melee(
    'murmillo',
    'thrust',
    {
      leftHand: SHIELD_WIND,
      rightHand: L([-0.36, 0.98, -0.3], [-1, -0.2, -0.4]),
      rightTip: [0.05, 0.12, 1],
    },
    {
      leftHand: SHIELD_PUSH,
      rightHand: L([0.06, 0.94, 0.86], [-1, -0.4, -0.2]),
      rightTip: [0.04, 0.02, 1],
    },
    {
      leftHand: SHIELD_PUSH,
      rightHand: L([0.08, 0.92, 0.94], [-1, -0.4, -0.2]),
      rightTip: [0.06, -0.02, 1],
    },
  ),
  // 色雷斯：弯刀举到右肩后，从右上往左下斜劈
  thraex: melee(
    'thraex',
    'slash',
    {
      leftHand: SHIELD_WIND,
      rightHand: L([-0.4, 1.4, -0.16], [-1, 0.5, -0.3]),
      rightTip: [-0.35, 0.75, -0.55],
    },
    {
      leftHand: SHIELD_PUSH,
      rightHand: L([0.12, 0.98, 0.72], [-0.6, -0.8, 0.2]),
      rightTip: [0.45, -0.35, 0.82],
    },
    {
      leftHand: SHIELD_PUSH,
      rightHand: L([0.26, 0.8, 0.6], [-0.6, -0.8, 0.2]),
      rightTip: [0.6, -0.65, 0.45],
    },
  ),
  // 蛮族：大剑举过头，剑尖垂到背后，整个人压下去当头劈
  barbarian: melee(
    'barbarian',
    'slash',
    {
      leftHand: L([-0.04, 1.5, -0.12], [1, 0.4, 0]),
      rightHand: L([-0.14, 1.56, -0.16], [-1, 0.4, 0]),
      rightTip: [-0.1, 0.2, -1],
    },
    {
      leftHand: L([0.06, 1.02, 0.7], [1, -0.5, 0]),
      rightHand: L([-0.04, 1.06, 0.66], [-1, -0.5, 0]),
      rightTip: [0.02, -0.4, 1],
    },
    {
      leftHand: L([0.08, 0.82, 0.64], [1, -0.5, 0]),
      rightHand: L([-0.02, 0.86, 0.6], [-1, -0.5, 0]),
      rightTip: [0.02, -0.85, 0.5],
    },
    1.0,
  ),
  // 重装枪：肘往后拉、枪杆贴着头侧，盾一推，枪尖往前下方扎出去
  hoplo: melee(
    'hoplo',
    'thrust',
    {
      leftHand: SHIELD_WIND,
      rightHand: L([-0.44, 1.44, -0.3], [-1, 0.9, -0.3]),
      rightTip: [0.04, -0.12, 1],
    },
    {
      leftHand: SHIELD_PUSH,
      rightHand: L([-0.12, 1.32, 0.64], [-1, 0.6, -0.2]),
      rightTip: [0.06, -0.22, 1],
    },
    {
      leftHand: SHIELD_PUSH,
      rightHand: L([-0.08, 1.28, 0.74], [-1, 0.6, -0.2]),
      rightTip: [0.06, -0.24, 1],
    },
  ),
  // 投枪：左手前指瞄准，右手把枪拉到身后，整个人转过来甩出去
  veles: ranged(
    'veles',
    'throw',
    {
      leftHand: L([0.3, 1.3, 0.5], [0.6, -1, -0.3]),
      rightHand: L([-0.46, 1.36, -0.36], [-1, 0.3, -0.4]),
      rightTip: [0.1, 0.12, 1],
      leftGrip: 0,
    },
    {
      leftHand: L([0.36, 0.96, 0.1], [0.6, -1, -0.3]),
      rightHand: L([-0.02, 1.22, 0.6], [-1, -0.3, 0]),
      rightTip: [0.05, 0.02, 1],
      leftGrip: 0,
    },
    0.95,
  ),
  // 弓：左臂平举把弓推出去，右手拉弦到下巴，松弦后右手往后一甩张开
  archer: ranged(
    'archer',
    'shoot',
    {
      leftHand: L([0.18, 1.3, 0.56], [1, -0.6, -0.3]),
      rightHand: L([-0.1, 1.32, 0.02], [-1, 0.3, -0.6]),
      leftTip: [0.0, 1, 0.08],
      rightGrip: 0.6,
      bowDraw: 1,
    },
    {
      leftHand: L([0.18, 1.3, 0.58], [1, -0.6, -0.3]),
      rightHand: L([-0.3, 1.3, -0.14], [-1, 0.3, -0.6]),
      leftTip: [0.0, 1, 0.08],
      rightGrip: 0,
      bowDraw: 0,
    },
    1.3,
  ),
  // 拳斗士：右拳往回收、肩膀拧开，一记直拳打穿前脚
  pugil: melee(
    'pugil',
    'punch',
    {
      leftHand: L([0.14, 1.12, 0.36], [1, -0.9, 0]),
      rightHand: L([-0.22, 1.04, -0.02], [-1, -0.9, -0.2]),
    },
    {
      leftHand: L([0.16, 1.08, 0.22], [1, -0.9, 0]),
      rightHand: L([0.0, 1.16, 0.8], [-1, -0.3, 0]),
    },
    {
      leftHand: L([0.16, 1.08, 0.22], [1, -0.9, 0]),
      rightHand: L([0.02, 1.16, 0.88], [-1, -0.3, 0]),
    },
    0.7,
  ),
}

// ── 挨打：命中后 0.06 秒内后仰到底，停一下，再慢慢回到架势 ──

const add3 = (a: V3 | undefined, b: V3): V3 => {
  const x = a ?? [0, 0, 0]
  return [x[0] + b[0], x[1] + b[1], x[2] + b[2]]
}
const shiftLimb = (l: Limb | undefined, d: V3): Limb | undefined =>
  l ? { to: add3(l.to, d), pole: l.pole } : l

function recoilOf(gear: VrmGear): VrmPose {
  const p = VRM_HERO[gear]
  const fk = p.fk ?? {}
  return {
    ...p,
    hipsOffset: add3(p.hipsOffset, [0, -0.03, -0.12]),
    fk: {
      ...fk,
      hips: add3(fk.hips, [-0.08, 0.1, 0]),
      spine: add3(fk.spine, [-0.32, 0.05, 0]),
      chest: add3(fk.chest, [-0.22, 0.05, 0]),
      upperChest: add3(fk.upperChest, [-0.12, 0, 0]),
      neck: add3(fk.neck, [-0.2, 0, 0]),
      head: add3(fk.head, [-0.35, 0.15, 0.12]),
    },
    leftHand: shiftLimb(p.leftHand, [0.06, 0.08, -0.22]),
    rightHand: shiftLimb(p.rightHand, [-0.06, 0.08, -0.22]),
  }
}

/** 命中后 a 秒的受击姿势（a ≥ 0.75 就回到架势了） */
export function vrmHurtPose(gear: VrmGear, a: number): VrmPose {
  const w = a < 0.06 ? a / 0.06 : a < 0.24 ? 1 : Math.max(0, 1 - (a - 0.24) / 0.5)
  return lerpPose(VRM_HERO[gear], recoilOf(gear), smooth(w))
}

// ══ 倒地（K1）：三段——跪下、侧倒、趴平 ══════════════════════════════════
//
// 姿势只管四肢和躯干；整个人往侧面倒、趴平的转动和位移由调用方按 vrmDownBody 摆，
// 身体始终留在自己的格子上（躺平后人体中心在原点附近）。t 是倒下后的秒数。

/** 跪下：双膝着地、脚背在后，上身往前塌，手垂在大腿边 */
const KNEEL: VrmPose = {
  hipsOffset: [0, -0.43, -0.04],
  fk: {
    hips: [0.1, 0, 0],
    spine: [0.3, 0, 0],
    chest: [0.15, 0, 0],
    neck: [0.15, 0, 0],
    head: [0.25, 0, 0.08],
  },
  leftFoot: { to: [0.15, 0.06, -0.5], pole: [0.15, 0, 1] },
  rightFoot: { to: [-0.15, 0.06, -0.5], pole: [-0.15, 0, 1] },
  leftHand: { to: [0.3, 0.42, 0.18], pole: [1, -0.2, -0.4] },
  rightHand: { to: [-0.3, 0.42, 0.18], pole: [-1, -0.2, -0.4] },
  leftGrip: 0.4,
  rightGrip: 0.4,
}
/** 趴平（在身体自己的坐标里是直立）：腿伸直并拢，手贴着身体两侧稍往后，脸侧向一边 */
const PRONE: VrmPose = {
  hipsOffset: [0, 0, 0],
  fk: {
    spine: [-0.05, 0, 0],
    neck: [0, 0.5, 0],
    head: [-0.1, 0.6, 0],
  },
  leftFoot: { to: [0.13, 0.06, -0.06], pole: [0.1, 0.5, 1] },
  rightFoot: { to: [-0.13, 0.06, -0.06], pole: [-0.1, 0.5, 1] },
  leftHand: { to: [0.34, 0.86, -0.08], pole: [0.6, 0.5, -1] },
  rightHand: { to: [-0.34, 0.86, -0.08], pole: [-0.6, 0.5, -1] },
  leftGrip: 0.2,
  rightGrip: 0.2,
}

/** 三段的时刻（秒）：跪下到 0.35，侧倒到 0.7，趴平到 1.1 */
export const DOWN_T = { kneel: 0.35, side: 0.7, flat: 1.1 }

export function vrmDownPose(gear: VrmGear, t: number): VrmPose {
  const k = smooth(Math.min(1, Math.max(0, t / DOWN_T.kneel)))
  if (t < DOWN_T.side) return lerpPose(VRM_HERO[gear], KNEEL, k)
  const f = smooth(Math.min(1, (t - DOWN_T.side) / (DOWN_T.flat - DOWN_T.side)))
  return lerpPose(KNEEL, PRONE, f)
}

const QA = new THREE.Quaternion()
const QB = new THREE.Quaternion()
const QC = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.04, 0, 0.12))
QB.setFromEuler(new THREE.Euler(0.25, 0, 1.15))
/**
 * 整个人的转动和位移（人自己的坐标，面朝 +Z）：跪着时不动；侧倒 = 绕脚边往右侧倒到 ~66°；
 * 趴平 = 转成脸朝下，同时往后挪半个身长，让躺平的身体中心回到原点。
 * height：这个底模的身高（米）。
 */
export function vrmDownBody(
  t: number,
  height: number,
  out: { q: THREE.Quaternion; p: THREE.Vector3 },
) {
  if (t < DOWN_T.kneel) {
    out.q.identity()
    out.p.set(0, 0, 0)
    return out
  }
  if (t < DOWN_T.side) {
    // 往侧面倒：加速（像被重力拽下去）
    const u = (t - DOWN_T.kneel) / (DOWN_T.side - DOWN_T.kneel)
    out.q.copy(QA).slerp(QB, u * u)
    out.p.set(0, 0, 0)
    return out
  }
  const u = smooth(Math.min(1, (t - DOWN_T.side) / (DOWN_T.flat - DOWN_T.side)))
  out.q.copy(QB).slerp(QC, u)
  // 趴平后：身体从 z = -h/2 躺到 z = +h/2；离地一点免得插进沙里
  out.p.set(0, 0.1 * u, (-height / 2) * u)
  return out
}
