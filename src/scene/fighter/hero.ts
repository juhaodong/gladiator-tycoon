// 定格姿势：每个流派一个「亮相」—— 扭腰、侧身、一只手伸展或指向镜头、头微仰。
//
// 不是动画：工坊列队、单人主视觉、选人界面用。动作系统（pose.ts）照常跑弹簧和材质，
// 这里在它后面把关节全部覆盖成一张静止的造型，再把脚放回地面。
// 角度约定和 pose.ts 一样：肩、髋、肘绕 X 转负角 = 往前抬；左臂外展是 -Z，右臂外展是 +Z；
// 膝盖正角 = 小腿往后折；头绕 X 负角 = 仰头。

import * as THREE from 'three'

import type { WeaponType } from '../../data/weapons'
import { legIK } from './pose'
import { setHand, type Rig } from './rig'
import { drawBowString } from './weapons'

type V3 = [number, number, number]

export interface Hero {
  /** 骨盆下沉、扭转（Y）、侧倾（Z） */
  drop: number
  /** 骨盆往旁边顶出去多少（+ = 斗士的左边 = 画面右边） */
  shift?: number
  hips: V3
  spine: V3
  head: V3
  shL: V3
  elL: number
  wrL: number
  shR: V3
  elR: number
  wrR: number
  /** 脚：[前后 dz, 外撇角（髋绕 Z）]；重心腿伸直，另一条膝盖弯 */
  footL: [number, number]
  footR: [number, number]
  /** 弓：弦拉到右手 */
  draw?: boolean
  /** 前臂旋转（手腕绕前臂轴转）：让张开的手掌心朝镜头 */
  twL?: number
  twR?: number
  /** 手张开程度：0 握拳 · 1 张开。空 = 保持（拿武器的手握着） */
  openL?: number
  openR?: number
}

// 七个亮相的共同骨架（E2）：
//   重心压在一条腿上（伸直），另一条腿膝盖弯、往外撇；骨盆往重心腿那边顶出去、倾斜；
//   上身反着骨盆拧 30~45°；一只手张开、五指撑开，挡在脸前或胸前；另一只手斜握武器；
//   头歪、下巴抬，用眼角往下睨镜头。
const H: Record<WeaponType, Hero> = {
  // 鱼盔：盾斜架在身前，剑从盾上沿反手举过肩，剑尖斜指镜头
  Shield: {
    drop: 0.07,
    shift: 0.06,
    hips: [0, -0.45, -0.12],
    spine: [0.08, 0.9, 0.1],
    head: [-0.22, 0.2, 0.18],
    shL: [-0.5, 0, -0.7],
    elL: -1.3,
    wrL: 0,
    shR: [-2.0, 0, 0.9],
    elR: -1.2,
    wrR: 1.0,
    footL: [0.24, -0.32],
    footR: [-0.12, 0.08],
    openL: 1,
  },
  // 色雷斯：压低身子，弯刀反握斜在身后，左手张开挡在胸前
  Single: {
    drop: 0.18,
    shift: -0.06,
    hips: [0.1, 0.5, 0.12],
    spine: [0.3, -0.6, -0.1],
    head: [-0.4, -0.3, -0.18],
    shL: [-0.9, -0.4, 0.4],
    elL: -1.7,
    wrL: 0.3,
    shR: [-0.3, 0.4, 1.2],
    elR: -1.4,
    wrR: 1.4,
    footL: [-0.16, -0.08],
    footR: [0.3, 0.35],
    openL: 1,
  },
  // 蛮族：大剑斜举，左手五指半蜷成爪、掌心朝镜头举在脸旁，从眼角睨着镜头
  Double: {
    drop: 0.06,
    shift: 0.07,
    hips: [0, -0.4, -0.13],
    spine: [-0.05, 0.75, 0.12],
    head: [-0.28, 0.25, 0.22],
    shL: [-1.35, 0, -0.25],
    elL: -0.9,
    wrL: -0.6,
    shR: [-0.35, 0.8, 1.35],
    elR: -2.0,
    wrR: 1.0,
    footL: [0.28, -0.35],
    footR: [-0.1, 0.06],
    openL: 0.6,
  },
  // 枪斗士：长枪斜横在身前、枪尖朝左上；左臂连小圆盾张开手挡在胸前
  Long: {
    drop: 0.05,
    shift: -0.06,
    hips: [0, 0.45, 0.12],
    spine: [0, -0.6, -0.1],
    head: [-0.25, -0.2, -0.2],
    shL: [-1.35, 0, -0.25],
    elL: -0.9,
    wrL: -0.6,
    shR: [-0.9, 0, 1.1],
    elR: -1.0,
    wrR: -0.8,
    footL: [-0.12, -0.08],
    footR: [0.26, 0.32],
    openL: 0.6,
  },
  // 投枪：右手把投枪斜举在头后拉满，左手张开五指伸在脸前瞄准
  Spire: {
    drop: 0.08,
    shift: 0.07,
    hips: [0, -0.5, -0.12],
    spine: [-0.1, 0.65, 0.14],
    head: [-0.25, 0.2, 0.2],
    shL: [-1.5, 0, -0.4],
    elL: -0.4,
    wrL: 0,
    shR: [-2.4, 0, 1.0],
    elR: -1.7,
    wrR: 1.5,
    footL: [0.3, -0.35],
    footR: [-0.12, 0.08],
    openL: 1,
  },
  // 弓斗士：张弓 —— 左臂平伸，弓竖直、整张弓在身体剪影外面；弦拉满到下巴，箭搭在弦上
  Arrow: {
    drop: 0.05,
    hips: [0, 0.9, 0],
    spine: [0, 0, 0],
    head: [-0.2, 0, 0.1],
    shL: [0, 0, -1.5],
    elL: 0,
    wrL: 0,
    twL: -1.57,
    shR: [-1.3, 0, -0.6],
    elR: -2.3,
    wrR: 0,
    footL: [-0.14, -0.08],
    footR: [0.26, 0.35],
    openR: 0,
    draw: true,
  },
  // 拳斗士：右拳斜着往前上打，左拳护在下巴边；身体拧到底
  BareHand: {
    drop: 0.11,
    shift: 0.06,
    hips: [0.05, -0.45, -0.12],
    spine: [0.12, 0.8, 0.1],
    head: [-0.2, 0.2, 0.2],
    shL: [-1.1, 0, 0.65],
    elL: -2.1,
    wrL: 0,
    shR: [-1.9, 0, 0.25],
    elR: -0.35,
    wrR: 0,
    footL: [0.3, -0.32],
    footR: [-0.14, 0.1],
  },
}

const tmp = new THREE.Vector3()

/** 脸部特写用：手垂着、身体微侧、头正对镜头微仰 —— 不让胳膊和武器挡脸 */
const PORTRAIT: Hero = {
  drop: 0.02,
  hips: [0, 0.25, 0.03],
  spine: [0, 0.1, -0.03],
  head: [-0.08, -0.2, 0.03],
  shL: [0.05, 0, -0.14],
  elL: -0.25,
  wrL: 0,
  shR: [0.05, 0, 0.14],
  elR: -0.25,
  wrR: 0,
  footL: [0.08, -0.1],
  footR: [-0.08, 0.1],
}

/** 调姿势用：工坊地址栏 ?hp={...} 覆盖当前流派的某几项（只在工坊里用） */
export const HERO_OVERRIDE: { value: Partial<Hero> } = { value: {} }

const camLocal = new THREE.Vector3()

/**
 * cam：相机的世界坐标。给了就让头转向镜头 —— 头扭过来对着镜头，再多仰一点下巴，
 * 配上压低的瞳孔，就是「用眼角往下睨着镜头」。头歪（Z）保留各流派自己的。
 */
export function applyHero(rig: Rig, portrait = false, cam?: THREE.Vector3): void {
  const h = { ...(portrait ? PORTRAIT : H[rig.weapon]), ...HERO_OVERRIDE.value }
  rig.body.quaternion.identity()
  rig.body.position.set(0, 0, 0)
  rig.body.scale.set(1, 1, 1)
  rig.hips.position.set(h.shift ?? 0, rig.hipsY - h.drop, 0)
  rig.hips.rotation.set(h.hips[0], h.hips[1], h.hips[2], 'YXZ')
  rig.spine.rotation.set(h.spine[0], h.spine[1] - h.hips[1] * 0.3, h.spine[2] - h.hips[2], 'YXZ')
  rig.head.rotation.set(h.head[0], h.head[1] - h.spine[1] * 0.4, h.head[2], 'YXZ')
  rig.armL.root.rotation.set(...h.shL, 'XYZ')
  rig.armL.mid.rotation.set(h.elL, 0, 0)
  rig.armL.end.rotation.set(h.wrL, h.twL ?? 0, 0)
  rig.armR.root.rotation.set(...h.shR, 'XYZ')
  rig.armR.mid.rotation.set(h.elR, 0, 0)
  rig.armR.end.rotation.set(h.wrR, h.twR ?? 0, 0)
  for (const hand of rig.hands) {
    const o = hand.side < 0 ? h.openL : h.openR
    if (o !== undefined) setHand(hand, o)
  }
  // 腿：两脚前后分开、外撇；脚掌贴地
  const hipY = rig.hipsY - h.drop + rig.hipOffset
  for (const [leg, f] of [
    [rig.legL, h.footL],
    [rig.legR, h.footR],
  ] as const) {
    const reach = (rig.ankle - hipY) / Math.cos(f[1])
    const [hx, kx] = legIK(rig.thigh, rig.shin, f[0], reach)
    leg.root.rotation.set(hx, 0, f[1])
    leg.mid.rotation.set(kx, 0, 0)
    leg.end.rotation.set(-(hx + kx), 0, -f[1])
  }
  // 骨盆扭了以后两只脚的高度会差一点：整体往下放到最低那只脚着地
  rig.root.updateMatrixWorld(true)
  let minY = Infinity
  for (const leg of [rig.legL, rig.legR]) {
    leg.end.getWorldPosition(tmp)
    rig.root.worldToLocal(tmp)
    minY = Math.min(minY, tmp.y)
  }
  rig.body.position.y = rig.ankle - minY
  if (rig.weapon === 'Arrow') {
    rig.root.updateMatrixWorld(true)
    drawBowString(rig.held, h.draw ? rig.armR.end.getWorldPosition(tmp) : null)
  }
  if (cam && !portrait && rig.head.parent) {
    rig.root.updateMatrixWorld(true)
    camLocal.copy(cam)
    rig.head.parent.worldToLocal(camLocal).sub(rig.head.position)
    const flat = Math.hypot(camLocal.x, camLocal.z)
    const yaw = THREE.MathUtils.clamp(Math.atan2(camLocal.x, camLocal.z) * 0.9, -1.2, 1.2)
    const pitch = THREE.MathUtils.clamp(-Math.atan2(camLocal.y, flat), -0.6, 0.5)
    rig.head.rotation.set(pitch - 0.2, yaw, h.head[2] * 0.8, 'YXZ')
  }
}

/**
 * 亮相时的待机：在定格姿势上叠呼吸（胸口起伏、肩一耸、头慢半拍跟上）。
 * 头发、飘带、披风的摆动由 pose.ts 的弹簧照常跑。
 */
export function heroBreath(rig: Rig, time: number): void {
  const b = Math.sin(time * 2.4)
  const lag = Math.sin((time - 0.18) * 2.4)
  rig.spine.rotation.x += b * 0.03
  rig.armL.root.rotation.z -= b * 0.03
  rig.armR.root.rotation.z += b * 0.03
  rig.head.rotation.x -= lag * 0.02
  rig.hips.position.y -= (1 - Math.abs(Math.sin(time * 1.2))) * 0.006
}
