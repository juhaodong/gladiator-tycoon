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

type V3 = [number, number, number]

export interface Hero {
  /** 骨盆下沉、扭转（Y）、侧倾（Z） */
  drop: number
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
  /** 手张开程度：0 握拳 · 1 张开。空 = 保持（拿武器的手握着） */
  openL?: number
  openR?: number
}

const H: Record<WeaponType, Hero> = {
  // 鱼盔：盾顶在身前、身体侧转藏在盾后，剑从盾上沿探出来指着镜头
  Shield: {
    drop: 0.06,
    hips: [0, 0.45, 0.05],
    spine: [0.12, 0.15, -0.05],
    head: [-0.12, -0.35, 0.05],
    shL: [-1.15, 0.2, -0.25],
    elL: -1.35,
    wrL: 0,
    shR: [-2.1, 0, 0.5],
    elR: -0.7,
    wrR: 0.4,
    footL: [0.2, -0.12],
    footR: [-0.22, 0.14],
  },
  // 色雷斯：压低前倾，弯刀反握在身后，左手护在前面
  Single: {
    drop: 0.12,
    hips: [0, -0.4, -0.06],
    spine: [0.35, -0.25, 0.08],
    head: [-0.35, 0.45, -0.05],
    shL: [-1.2, 0, -0.35],
    elL: -0.8,
    wrL: 0,
    shR: [0.65, 0, 0.55],
    elR: -0.35,
    wrR: 0.2,
    footL: [0.3, -0.16],
    footR: [-0.28, 0.2],
  },
  // 蛮族：大剑扛在右肩，左手伸直指着镜头，下巴抬起来
  Double: {
    drop: 0.05,
    hips: [0, 0.35, 0.06],
    spine: [-0.08, -0.4, -0.05],
    head: [-0.2, 0.15, 0.08],
    shL: [-1.4, 0, -0.35],
    elL: -0.05,
    wrL: 0,
    shR: [-0.3, 0.8, 1.4],
    elR: -2.0,
    wrR: 1.0,
    footL: [0.18, -0.2],
    footR: [-0.1, 0.22],
    openL: 1,
  },
  // 枪斗士：长枪竖在身侧比头高一倍，左手连小圆盾伸向前方
  Long: {
    drop: 0.03,
    hips: [0, -0.3, -0.05],
    spine: [-0.05, 0.4, 0.05],
    head: [-0.15, -0.3, 0],
    shL: [-1.3, 0.3, -0.5],
    elL: -0.25,
    wrL: 0,
    shR: [-0.2, 0, 0.3],
    elR: -1.5,
    wrR: -1.0,
    footL: [0.16, -0.1],
    footR: [-0.14, 0.12],
    openL: 1,
  },
  // 投枪：右手把投枪举过头顶往后拉满，左手伸直瞄着镜头
  Spire: {
    drop: 0.08,
    hips: [0, -0.6, -0.04],
    spine: [-0.1, -0.35, 0.12],
    head: [-0.1, 0.75, -0.05],
    shL: [-1.5, 0, -0.2],
    elL: -0.08,
    wrL: 0,
    shR: [-2.4, 0, 0.85],
    elR: -1.0,
    wrR: 0.3,
    footL: [0.32, -0.12],
    footR: [-0.3, 0.18],
    openL: 1,
  },
  // 弓斗士：侧身，持弓的左臂往外斜伸，右手在弦边，眼睛越过弓臂看镜头
  Arrow: {
    drop: 0.04,
    hips: [0, 0.6, 0],
    spine: [0, 0.3, 0],
    head: [-0.1, -0.75, 0],
    shL: [-1.4, -0.4, -1.1],
    elL: -0.05,
    wrL: 0,
    shR: [-1.2, 0, 0.6],
    elR: -1.9,
    wrR: 0,
    footL: [0.15, -0.15],
    footR: [-0.15, 0.15],
    openR: 0.6,
  },
  // 拳斗士：右拳直直打向镜头，左拳收在下巴边，肩耸、身体拧到底
  BareHand: {
    drop: 0.1,
    hips: [0, 0.45, 0.05],
    spine: [0.15, 0.4, -0.06],
    head: [0.05, -0.55, 0.05],
    shL: [-1.0, 0, -0.55],
    elL: -2.0,
    wrL: 0,
    shR: [-1.55, 0, 0.12],
    elR: -0.1,
    wrR: 0,
    footL: [0.28, -0.12],
    footR: [-0.25, 0.14],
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

export function applyHero(rig: Rig, portrait = false): void {
  const h = { ...(portrait ? PORTRAIT : H[rig.weapon]), ...HERO_OVERRIDE.value }
  rig.body.quaternion.identity()
  rig.body.position.set(0, 0, 0)
  rig.body.scale.set(1, 1, 1)
  rig.hips.position.set(0, rig.hipsY - h.drop, 0)
  rig.hips.rotation.set(0, h.hips[1], h.hips[2])
  rig.spine.rotation.set(h.spine[0], h.spine[1] - h.hips[1] * 0.3, h.spine[2] - h.hips[2], 'YXZ')
  rig.head.rotation.set(h.head[0], h.head[1] - h.spine[1] * 0.4, h.head[2], 'YXZ')
  rig.armL.root.rotation.set(...h.shL, 'XYZ')
  rig.armL.mid.rotation.set(h.elL, 0, 0)
  rig.armL.end.rotation.set(h.wrL, 0, 0)
  rig.armR.root.rotation.set(...h.shR, 'XYZ')
  rig.armR.mid.rotation.set(h.elR, 0, 0)
  rig.armR.end.rotation.set(h.wrR, 0, 0)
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
}
