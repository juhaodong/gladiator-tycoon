// 库里没有的动作，在代码里摆关键帧再烘成片段：弓手的拉弓放箭、枪斗士的直刺。
//
// 做法：拿一个现成片段的某一帧当底（腿、站姿都用它的），只改上半身。
// 手臂按「规范坐标里的方向」来写（面朝 +Z、左手 +X、上 +Y），不用去凑每根骨头的局部角度：
// 标准化骨骼静止时各自的轴都和规范坐标对齐，所以一根骨头的世界朝向 = 从臀部一路乘下来。
import * as THREE from 'three'

import {
  addClip,
  clipBones,
  clipDuration,
  clipFps,
  type ClipPose,
  emptyPose,
  loadClips,
  mixPose,
  sampleClip,
} from './clips'

const PARENT: Record<string, string | undefined> = {
  spine: 'hips',
  chest: 'spine',
  upperChest: 'chest',
  neck: 'upperChest',
  head: 'neck',
  leftShoulder: 'upperChest',
  leftUpperArm: 'leftShoulder',
  leftLowerArm: 'leftUpperArm',
  leftHand: 'leftLowerArm',
  rightShoulder: 'upperChest',
  rightUpperArm: 'rightShoulder',
  rightLowerArm: 'rightUpperArm',
  rightHand: 'rightLowerArm',
  leftUpperLeg: 'hips',
  leftLowerLeg: 'leftUpperLeg',
  rightUpperLeg: 'hips',
  rightLowerLeg: 'rightUpperLeg',
}
const Y = new THREE.Vector3(0, 1, 0)
const LEFT = new THREE.Vector3(1, 0, 0)
const RIGHT = new THREE.Vector3(-1, 0, 0)
type V3 = [number, number, number]

/** 一帧姿势上的小工具：读写某根骨头、算它上一级的世界朝向 */
class Rig {
  readonly pose: ClipPose
  private names = clipBones()
  constructor(base: string, t = 0) {
    this.pose = emptyPose()
    sampleClip(this.pose, base, t)
  }
  private at(name: string) {
    return this.names.indexOf(name as never) * 4
  }
  get(name: string) {
    const i = this.at(name)
    const q = this.pose.q
    return i < 0 ? new THREE.Quaternion() : new THREE.Quaternion(q[i], q[i + 1], q[i + 2], q[i + 3])
  }
  set(name: string, v: THREE.Quaternion) {
    const i = this.at(name)
    if (i >= 0) this.pose.q.set([v.x, v.y, v.z, v.w], i)
    return this
  }
  /** 这根骨头的世界（规范坐标）朝向 */
  world(name: string | undefined): THREE.Quaternion {
    if (!name) return new THREE.Quaternion()
    return this.world(PARENT[name]).multiply(this.get(name))
  }
  /** 在上一级的坐标里绕竖轴再拧 deg 度（躯干、脖子的转身用） */
  yaw(name: string, deg: number) {
    return this.set(
      name,
      new THREE.Quaternion().setFromAxisAngle(Y, (deg * Math.PI) / 180).multiply(this.get(name)),
    )
  }
  /** 往前俯 deg 度 */
  pitch(name: string, deg: number) {
    return this.set(
      name,
      new THREE.Quaternion()
        .setFromAxisAngle(new THREE.Vector3(1, 0, 0), (deg * Math.PI) / 180)
        .multiply(this.get(name)),
    )
  }
  /** 往自己左边歪 deg 度 */
  roll(name: string, deg: number) {
    return this.set(
      name,
      new THREE.Quaternion()
        .setFromAxisAngle(new THREE.Vector3(0, 0, 1), (-deg * Math.PI) / 180)
        .multiply(this.get(name)),
    )
  }
  /** 把这根骨头的世界朝向定成 w */
  orient(name: string, w: THREE.Quaternion) {
    return this.set(name, this.world(PARENT[name]).invert().multiply(w))
  }
  /** 让这根骨头（静止时指向 rest）指向规范坐标里的 dir */
  aim(name: string, rest: THREE.Vector3, dir: V3) {
    return this.orient(
      name,
      new THREE.Quaternion().setFromUnitVectors(rest, new THREE.Vector3(...dir).normalize()),
    )
  }
  arm(side: 'left' | 'right', upper: V3, lower: V3) {
    const rest = side === 'left' ? LEFT : RIGHT
    this.aim(`${side}UpperArm`, rest, upper)
    return this.aim(`${side}LowerArm`, rest, lower)
  }
  hips(dx: number, dy: number, dz: number) {
    this.pose.hips = [this.pose.hips[0] + dx, this.pose.hips[1] + dy, this.pose.hips[2] + dz]
    return this
  }
}

/** 关键帧（秒，姿势）烘成每帧一个姿势，中间平滑过渡 */
function bake(name: string, keys: readonly (readonly [number, ClipPose])[]) {
  const fps = clipFps()
  const n = Math.round(keys[keys.length - 1][0] * fps) + 1
  const frames: ClipPose[] = []
  for (let f = 0; f < n; f++) {
    const t = f / fps
    let k = 0
    while (k < keys.length - 2 && t > keys[k + 1][0]) k++
    const [t0, a] = keys[k]
    const [t1, b] = keys[k + 1]
    const w = Math.min(1, Math.max(0, (t - t0) / (t1 - t0 || 1)))
    const out = emptyPose()
    mixPose(out, a, b, w * w * (3 - 2 * w))
    frames.push(out)
  }
  addClip(name, frames)
}

/** 拉弓放箭的时间点（秒）：搭箭、拉满、松弦。战斗里弓弦跟着这几个点走 */
export const BOW_SHOT = { nock: 0.26, full: 0.5, release: 0.64, dur: 1.3 }
/** 长枪直刺：枪尖送到头的时刻 */
export const SPEAR_THRUST = { contact: 0.36 }

function buildBowShot() {
  // 侧身：左肩对着目标，头转回来看目标；左臂把弓推直，右手拉弦到下巴
  const side = () => {
    const r = new Rig('Idle_Loop')
    r.yaw('hips', -20).yaw('spine', -15).yaw('chest', -15).yaw('upperChest', -15)
    r.yaw('neck', 30).yaw('head', 32)
    r.arm('left', [0.05, 0.03, 1], [0.05, 0.03, 1])
    // 弓竖着、弓背朝目标：手骨的 +X 转到正前
    r.orient('leftHand', new THREE.Quaternion().setFromAxisAngle(Y, -Math.PI / 2))
    return r
  }
  const idle = new Rig('Idle_Loop').pose
  const nock = side().arm('right', [0.2, -0.3, 0.9], [0.3, 0.1, 0.95]).pose
  const full = side().arm('right', [-0.5, 0.1, -0.85], [0.7, 0.35, 0.6]).pose
  const loose = side().arm('right', [-0.6, 0.15, -0.8], [-0.1, 0.3, 0.3]).pose
  bake('Bow_Shot', [
    [0, idle],
    [BOW_SHOT.nock, nock],
    [BOW_SHOT.full, full],
    [BOW_SHOT.release, full],
    [BOW_SHOT.release + 0.1, loose],
    [0.95, loose],
    [BOW_SHOT.dur, idle],
  ])
}

function buildSpearThrust() {
  // 枪平端在腰侧：先收到身后，再连人带枪送出去；枪杆始终指着正前
  const level = (r: Rig, tilt: number) =>
    r.orient(
      'rightHand',
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -tilt),
    )
  const ready = new Rig('Sword_Idle').pose
  const wind = level(
    new Rig('Sword_Idle')
      .yaw('chest', -22)
      .yaw('upperChest', -10)
      .hips(0, -0.03, -0.05)
      .arm('right', [-0.25, -0.75, -0.6], [0, -0.15, 1]),
    0.05,
  ).pose
  const strike = level(
    new Rig('Sword_Idle')
      .yaw('chest', 18)
      .yaw('upperChest', 10)
      .pitch('spine', 14)
      .hips(0, -0.07, 0.12)
      .arm('right', [-0.1, -0.35, 0.93], [0.05, -0.05, 1]),
    0,
  ).pose
  bake('Spear_Thrust', [
    [0, ready],
    [0.22, wind],
    [SPEAR_THRUST.contact, strike],
    [0.52, strike],
    [0.9, ready],
  ])
}

function buildPunchGuard() {
  // 拳斗士的待机：库里只有「摆出拳架」这一段（Punch_Enter），取它的最后一帧当架势，
  // 加一点呼吸起伏（首尾同一帧，循环播）
  const end = clipDuration('Punch_Enter')
  if (!end) return
  const guard = new Rig('Punch_Enter', end).pose
  const breathe = new Rig('Punch_Enter', end).pitch('chest', 2.5).hips(0, -0.012, 0).pose
  bake('Punch_Guard', [
    [0, guard],
    [1.1, breathe],
    [2.2, guard],
  ])
}

/** 闪避：让开的那一刻（秒）和整段时长。战斗里人的侧滑跟着这两个点走 */
export const DODGE = { peak: 0.2, hold: 0.12, dur: 0.72 }

function buildDodge() {
  // 库里没有闪避：压低重心、上身往左后方一仰一歪让过去，眼睛还盯着对手，再弹回架势
  const ready = new Rig('Sword_Idle').pose
  const sway = new Rig('Sword_Idle')
    .hips(0.06, -0.13, -0.08)
    .pitch('spine', -14)
    .roll('spine', 12)
    .roll('chest', 10)
    .yaw('chest', 18)
    .yaw('upperChest', 12)
    .yaw('neck', -14)
    .pitch('neck', 10)
    .roll('head', -10).pose
  bake('Dodge', [
    [0, ready],
    [DODGE.peak, sway],
    [DODGE.peak + DODGE.hold, sway],
    [DODGE.dur, ready],
  ])
}

/** 跃进（跳跃攻击）：整段时长（秒）；战斗里按腾空的进度 0..1 取帧 */
export const LEAP = { dur: 0.6 }

function buildLeap() {
  // 蹬地 → 空中收腿、兵器举过头 → 屈膝落地
  const crouch = () =>
    new Rig('Sword_Idle')
      .hips(0, -0.16, 0)
      .pitch('spine', 16)
      .pitch('leftUpperLeg', -38)
      .pitch('leftLowerLeg', 62)
      .pitch('rightUpperLeg', -30)
      .pitch('rightLowerLeg', 58)
  const air = new Rig('Sword_Idle')
    .pitch('spine', 10)
    .yaw('chest', -16)
    .pitch('leftUpperLeg', -70)
    .pitch('leftLowerLeg', 85)
    .pitch('rightUpperLeg', 22)
    .pitch('rightLowerLeg', 70)
    .arm('right', [-0.35, 0.8, -0.35], [-0.05, 0.95, 0.3])
    .arm('left', [0.45, 0.05, 0.85], [0.2, 0.25, 0.9]).pose
  const land = crouch().arm('right', [-0.3, -0.2, 0.9], [0, -0.3, 1]).pose
  bake('Leap', [
    [0, crouch().pose],
    [0.2, air],
    [0.42, air],
    [LEAP.dur, land],
  ])
}

let all: Promise<void> | null = null
/** 加载现成片段，再把代码里摆的几个补进去 */
export function loadAllClips(): Promise<void> {
  all ??= loadClips().then(() => {
    buildBowShot()
    buildSpearThrust()
    buildPunchGuard()
    buildDodge()
    buildLeap()
  })
  return all
}
