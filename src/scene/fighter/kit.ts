// 七个流派的装备 —— 角斗士本来就是「装备的剪影」。
//
// 流派 = 武器类型，每种对应一个历史上的角斗士兵种，给一个只看黑色剪影就能认出的标志物：
//   盾牌 Shield   鱼盔斗士 murmillo   半人高的弧形大盾 + 高耸的鳍形盔冠
//   短剑 Single   色雷斯斗士 thraex   弯刃短剑 + 向前探的鹰首盔冠，双腿高护胫
//   双手剑 Double 蛮族勇士           肩上的毛皮披肩 + 比人还宽的大剑
//   长枪 Long     重装枪斗士 hoplomachus  竖直超长枪 + 盔两侧的长羽
//   投枪 Spire    轻装投枪兵 veles    背后一捆三支投枪 + 飘带头巾
//   弓箭 Arrow    弓斗士 sagittarius  尖顶盔 + 反曲弓
//   徒手 BareHand 拳斗士 pugil        两只头那么大的拳套
//
// 三样东西叠加，同流派的两个人也一眼分得开：
//   · 文化 → 发型、胡子、肤色、镶边色
//   · 稀有度 → 材质档次：普通 = 粗布 + 铁 + 补丁；优秀 = 皮革 + 青铜；
//              天才 = 抛光青铜 + 刻纹 + 大盔缨；众神化身 = 黄金 + 深红 + 发光纹 + 披风
//   · 阵营 → 主色（盔缨、腰布、盾面、上衣）
//
// 纯表现：不读规则，只读外观与武器类型。

import * as THREE from 'three'

import type { WeaponType } from '../../data/weapons'
import { PALETTE } from '../palette'
import type { FighterLook } from './look'
import {
  band,
  cap,
  curvedBoard,
  cyl,
  hull,
  joint,
  limb,
  Mats,
  mane,
  METAL,
  mix,
  part,
} from './parts'
import type { Rig } from './rig'

export type Gear = 'murmillo' | 'thraex' | 'barbarian' | 'hoplo' | 'veles' | 'archer' | 'pugil'

const GEAR_OF: Record<WeaponType, Gear> = {
  Shield: 'murmillo',
  Single: 'thraex',
  Double: 'barbarian',
  Long: 'hoplo',
  Spire: 'veles',
  Arrow: 'archer',
  BareHand: 'pugil',
}

export function gearOf(weapon: WeaponType): Gear {
  return GEAR_OF[weapon]
}

export interface KitMats {
  skin: THREE.Material
  skinWarm: THREE.Material
  skinShade: THREE.Material
  hair: THREE.Material
  /** 阵营主色 */
  cloth: THREE.Material
  /** 文化色镶边（众神化身是深红） */
  trim: THREE.Material
  /** 粗布补丁（普通档） */
  patch: THREE.Material
  leather: THREE.Material
  leatherLight: THREE.Material
  /** 装备金属：按稀有度是铁 / 青铜 / 抛光青铜 / 黄金 */
  metal: THREE.Material
  /** 刻纹：比装备金属深一档 */
  engrave: THREE.Material
  /** 刃口永远是铁 */
  iron: THREE.Material
  /** 绗缝布（护腿、护臂里衬） */
  padding: THREE.Material
  linen: THREE.Material
  fur: THREE.Material
  furTip: THREE.Material
  rope: THREE.Material
  bone: THREE.Material
  wood: THREE.Material
  dark: THREE.Material
  /** 众神化身的发光纹；其余档没有 */
  glow: THREE.Material | null
}

export function kitMats(mats: Mats, look: FighterLook, teamHex: string): KitMats {
  const tier = look.armor
  const metal =
    tier === 0
      ? mats.get(METAL.iron, 'metal')
      : tier === 1
        ? mats.get(METAL.bronze, 'metal')
        : tier === 2
          ? mats.get(METAL.bronze, 'polished')
          : mats.get(METAL.gold, 'polished')
  // 普通档的布洗得发灰；众神化身的镶边是深红
  const clothHex = tier === 0 ? mix(teamHex, '#5b5048', 0.22) : teamHex
  return {
    skin: mats.get(mix(look.skin, '#7a3f22', 0.08), 'skin'),
    skinWarm: mats.get(mix(look.skin, '#b0402c', 0.14), 'skin'),
    skinShade: mats.get(mix(look.skin, '#2a160a', 0.3), 'skin'),
    hair: mats.get(look.hair),
    cloth: mats.get(clothHex, 'cloth'),
    trim: mats.get(tier === 3 ? '#7A1418' : look.cloth, 'cloth'),
    patch: mats.get(mix(teamHex, '#6b5a48', 0.55), 'cloth'),
    leather: mats.get('#4A2C1A', 'leather'),
    leatherLight: mats.get(PALETTE.leatherLight, 'leather'),
    metal,
    engrave: mats.get(tier === 3 ? '#8A5A14' : '#6A4314', 'metal'),
    iron: mats.get(METAL.iron, 'metal'),
    padding: mats.get('#8C7A5C', 'cloth'),
    linen: mats.get('#BBA97E', 'cloth'),
    fur: mats.get('#4E3826', 'cloth'),
    furTip: mats.get('#7E6244', 'cloth'),
    rope: mats.get('#8A7048', 'leather'),
    bone: mats.get('#D8C9A0', 'matte'),
    wood: mats.get(PALETTE.wood),
    dark: mats.get('#1E1611'),
    glow: tier === 3 ? mats.get('#FFC860', 'glow') : null,
  }
}

export interface KitCtx {
  look: FighterLook
  gear: Gear
  tier: 0 | 1 | 2 | 3
  mats: Mats
  m: KitMats
  rig: Rig
  skull: THREE.Group
  dims: {
    B: number
    F: boolean
    sx: number
    waistX: number
    hipX: number
    thigh: number
    shin: number
    upper: number
    fore: number
    footH: number
  }
  /** 躯干块面往外撑 grow 倍、截 [yMin, yMax] 一段：上衣、背心、胸甲 */
  torso(grow: number, yMin: number, yMax: number, zGrow?: number): THREE.BufferGeometry
  /** 骨盆块面往外撑、下沿再往下拖 extraDrop：短裤、短裙 */
  pelvis(grow: number, extraDrop: number): THREE.BufferGeometry
}

// 头骨坐标里的头：半径、中心高度（和 rig.ts 一致）
const R = 0.12
const CY = 0.1

// ── 共用的小部件 ─────────────────────────────────────────────

/** 一节肢体的外套（袖子、裤腿）：比肉的轮廓大一圈 */
function sleeve(
  parent: THREE.Object3D,
  len: number,
  profile: [number, number][],
  mat: THREE.Material,
  grow = 1.14,
  over = 0.05,
  from = 0,
  to = 1,
) {
  const pr = profile
    .filter(([u]) => u >= from - 1e-6 && u <= to + 1e-6)
    .map(([u, r]) => [u - from, r * grow] as [number, number])
  const g = limb(
    len * (to - from),
    pr.map(([u, r]) => [u / (to - from), r]),
    over,
    0,
    8,
  )
  part(parent, g, mat, { p: [0, -len * from, 0] })
  // 整节都盖住了：下面那节光肉不用再画（省面数）
  if (from === 0 && to === 1) {
    for (const c of [...parent.children]) if (c.userData.bare) c.removeFromParent()
  }
}

const THIGH = (B: number): [number, number][] => [
  [0, 0.11 * B],
  [0.3, 0.115 * B],
  [0.75, 0.085 * B],
  [1, 0.075 * B],
]
const SHIN = (B: number): [number, number][] => [
  [0, 0.074 * B],
  [0.3, 0.095 * B],
  [0.7, 0.068 * B],
  [1, 0.058 * B],
]
const UPPER = (B: number): [number, number][] => [
  [0, 0.1 * B],
  [0.2, 0.092 * B],
  [0.55, 0.075 * B],
  [1, 0.068 * B],
]
const FORE = (B: number): [number, number][] => [
  [0, 0.074 * B],
  [0.25, 0.088 * B],
  [0.75, 0.07 * B],
  [1, 0.06 * B],
]

/** 护胫：一片包住小腿前面的弧形金属板 + 护膝 */
function greave(ctx: KitCtx, knee: THREE.Object3D, high: boolean) {
  const { B, shin } = ctx.dims
  const r = 0.1 * B
  const h = shin * 0.78
  part(knee, curvedBoard(r, 3.4, h, 0.014, 8), ctx.m.metal, {
    p: [0, -shin * 0.47, r - 0.006],
  })
  // 护膝：一块圆鼓的盖
  part(knee, cap(0.075 * B, 0.5, 8), ctx.m.metal, {
    p: [0, -0.02, 0.05 * B],
    r: [Math.PI / 2 - 0.2, 0, 0],
    s: [1, 0.55, 1.15],
  })
  if (high) {
    // 色雷斯式：护胫一直包到大腿中段
    const hip = knee.parent!
    part(hip, curvedBoard(0.118 * ctx.dims.B, 2.6, ctx.dims.thigh * 0.45, 0.014, 8), ctx.m.metal, {
      p: [0, -ctx.dims.thigh * 0.72, 0.118 * B - 0.02],
    })
  }
}

/** 分节护臂（manica）：肩头一块护肩 + 一圈圈互相压着的环，一直到手腕 */
function manica(ctx: KitCtx, arm: Rig['armR'], mat: THREE.Material) {
  const { B, upper, fore } = ctx.dims
  part(arm.root, cap(0.125 * B, 0.5, 10), mat, {
    p: [0.012, -0.02, 0],
    s: [1, 0.9, 1],
    r: [0, 0, -0.35],
  })
  for (let i = 0; i < 4; i++) {
    const r = 0.1 * B - i * 0.006 * B
    part(arm.root, band(r * 1.02, r * 1.1, 0.075, 8), mat, { p: [0, -0.07 - i * 0.062, 0] })
  }
  for (let i = 0; i < 4; i++) {
    const r = 0.092 * B - i * 0.007 * B
    part(arm.mid, band(r * 1.02, r * 1.1, 0.07, 8), mat, { p: [0, -0.03 - i * fore * 0.22, 0] })
  }
  void upper
  // 整条胳膊都包在环里：下面的光肉不用再画
  for (const j of [arm.root, arm.mid]) {
    for (const c of [...j.children]) if (c.userData.bare) c.removeFromParent()
  }
}

/** 皮护腕 */
function bracer(ctx: KitCtx, arm: Rig['armR'], mat = ctx.m.leather) {
  const { B, fore } = ctx.dims
  part(arm.mid, band(0.084 * B, 0.074 * B, 0.13, 8), mat, { p: [0, -fore * 0.76, 0] })
}

/** 腰带：一圈有厚度的带子 + 带扣 */
function belt(ctx: KitCtx, mat: THREE.Material, wide: number, buckle?: THREE.Material) {
  const { B, waistX } = ctx.dims
  const hips = ctx.rig.hips
  part(hips, cyl(waistX * 1.14, waistX * 1.16, wide, 10), mat, {
    p: [0, 0.07, 0],
    s: [1, 1, 0.74],
  })
  if (buckle) {
    part(hips, new THREE.BoxGeometry(0.08, wide * 0.9, 0.03), buckle, {
      p: [0, 0.07, 0.15 * B],
    })
  }
  if (ctx.tier >= 2) {
    // 刻纹：带子上下两道深色线
    for (const dy of [-wide / 2, wide / 2]) {
      part(hips, band(waistX * 1.17, waistX * 1.17, 0.008, 10), ctx.m.engrave, {
        p: [0, 0.07 + dy, 0],
        s: [1, 1, 0.75],
      })
    }
  }
  if (ctx.m.glow) {
    part(hips, band(waistX * 1.18, waistX * 1.18, 0.01, 10), ctx.m.glow, {
      p: [0, 0.07, 0],
      s: [1, 1, 0.76],
    })
  }
}

/** 前襟：一片挂在腰带下的布（弹簧，跑起来甩），下沿镶边 */
function flap(ctx: KitCtx, mat: THREE.Material, len = 0.26) {
  const { B } = ctx.dims
  const f = joint(ctx.rig.hips, 'flap', [0, 0.03, 0.14 * B])
  part(f, new THREE.BoxGeometry(0.2 * B, len, 0.03), mat, { p: [0, -len / 2, 0.012] })
  part(f, new THREE.BoxGeometry(0.205 * B, 0.035, 0.036), ctx.m.trim, {
    p: [0, -len + 0.02, 0.014],
  })
}

/** 普通档：粗布上的补丁 */
function patches(ctx: KitCtx, at: { parent: THREE.Object3D; p: [number, number, number] }[]) {
  if (ctx.tier !== 0) return
  for (const { parent, p } of at) {
    part(parent, new THREE.BoxGeometry(0.06, 0.055, 0.012), ctx.m.patch, { p, r: [0, 0, 0.3] })
  }
}

/** 众神化身：一条阵营色披风，镶深红边 */
function cape(ctx: KitCtx) {
  if (ctx.tier !== 3) return
  const { sx, B } = ctx.dims
  const c = joint(ctx.rig.spine, 'cape', [0, 0.55, -0.16 * B])
  part(c, new THREE.BoxGeometry(sx * 2.05, 1.0, 0.03, 1, 3, 1), ctx.m.cloth, {
    p: [0, -0.5, -0.02],
    r: [0.08, 0, 0],
  })
  part(c, new THREE.BoxGeometry(sx * 2.07, 0.06, 0.036), ctx.m.trim, { p: [0, -0.99, -0.06] })
  for (const s of [-1, 1]) {
    part(ctx.rig.spine, new THREE.CylinderGeometry(0.035, 0.035, 0.02, 10), ctx.m.metal, {
      p: [s * sx * 0.6, 0.53, 0.1 * B],
      r: [Math.PI / 2, 0, 0],
    })
  }
}

/** 众神化身的肌肉胸甲：抛光黄金壳 + 两块胸大肌 + 一道发光纹 */
function cuirass(ctx: KitCtx) {
  const { sx, waistX, B } = ctx.dims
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
    ctx.rig.spine,
    new THREE.LatheGeometry(
      shell.map(([r, y]) => new THREE.Vector2(r, y)),
      12,
    ),
    ctx.m.metal,
    { s: [1, 1, 0.66] },
  )
  for (const px of [-1, 1]) {
    part(ctx.rig.spine, new THREE.SphereGeometry(0.15 * B, 7, 5), ctx.m.metal, {
      p: [px * 0.1 * B, 0.37, 0.12 * B],
      s: [1.0, 0.7, 0.45],
      r: [0, 0, px * 0.12],
    })
  }
  if (ctx.m.glow) {
    part(ctx.rig.spine, band(waistX * 1.12, waistX * 1.12, 0.012, 10), ctx.m.glow, {
      p: [0, 0.14, 0],
      s: [1, 1, 0.7],
    })
  }
}

// ── 七个流派的身体装备 ───────────────────────────────────────

export function buildKit(ctx: KitCtx): void {
  const { rig, m, dims, tier } = ctx
  const { B, sx } = dims
  const { spine, hips } = rig
  switch (ctx.gear) {
    case 'murmillo': {
      // 宽金属腰带 + 腰布；肚子上一圈皮护腹；持剑臂整条护臂；左小腿长护胫
      if (tier === 3) cuirass(ctx)
      else part(spine, ctx.torso(1.05, 0, 0.18), m.leather)
      belt(ctx, m.metal, 0.11)
      flap(ctx, m.cloth)
      patches(ctx, [{ parent: hips, p: [0.1 * B, -0.06, 0.15 * B] }])
      manica(ctx, rig.armR, m.metal)
      bracer(ctx, rig.armL)
      greave(ctx, rig.legL.mid, false)
      sleeve(rig.legR.mid, dims.shin, SHIN(B), m.padding, 1.12, 0.02, 0.15, 0.8)
      cape(ctx)
      break
    }
    case 'thraex': {
      // 阵营色短上衣；双腿绗缝绑腿 + 一直包到大腿的高护胫；持剑臂护臂
      if (tier === 3) cuirass(ctx)
      else part(spine, ctx.torso(1.05, 0, 0.47), m.cloth)
      belt(ctx, m.leather, 0.08, m.metal)
      flap(ctx, m.cloth, 0.22)
      patches(ctx, [{ parent: spine, p: [-0.08 * B, 0.22, 0.17 * B] }])
      for (const leg of [rig.legL, rig.legR]) {
        sleeve(leg.root, dims.thigh, THIGH(B), m.padding, 1.1, 0.05, 0, 1)
        for (let i = 0; i < 3; i++) {
          part(leg.root, band(0.12 * B, 0.12 * B, 0.014, 8), m.leather, {
            p: [0, -0.06 - i * 0.1, 0],
            s: [1 - i * 0.08, 1, 1 - i * 0.08],
          })
        }
        greave(ctx, leg.mid, true)
      }
      manica(ctx, rig.armR, m.metal)
      bracer(ctx, rig.armL)
      // 小方盾（parmula）：只有大盾的三分之一，挂在左前臂
      const pm = joint(rig.armL.mid, 'parmula', [0, -dims.fore * 0.55, 0.02])
      pm.rotation.set(Math.PI / 2, 0, 0)
      part(pm, curvedBoard(0.3, 1.2, 0.4, 0.025, 8), m.cloth)
      for (const y of [-0.2, 0.2]) {
        part(pm, curvedBoard(0.296, 1.22, 0.03, 0.035, 8), m.metal, { p: [0, y, 0] })
      }
      part(pm, new THREE.SphereGeometry(0.05, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), m.metal, {
        p: [0, 0, 0.02],
        r: [Math.PI / 2, 0, 0],
      })
      cape(ctx)
      break
    }
    case 'barbarian': {
      // 毛皮披肩把肩线撑成一倍宽；粗绳腰带、绑腿长裤、阵营色战纹
      // 披肩：领口一圈 → 肩上撑开一倍宽 → 背后和两侧垂下来，前胸敞开
      const ring = (r: number, rz: number, y: number, n: number, from = 0, to = 1) =>
        Array.from({ length: n }, (_, i) => {
          const a = (from + ((to - from) * i) / (n - 1)) * Math.PI * 2
          return [Math.sin(a) * r, y, Math.cos(a) * rz] as [number, number, number]
        })
      part(
        spine,
        hull([
          ...ring(0.18, 0.16, 0.72, 10),
          ...ring(sx * 1.8, 0.28 * B, 0.58, 14),
          ...ring(sx * 1.6, 0.27 * B, 0.48, 14, 0.12, 0.88),
          ...ring(sx * 1.3, 0.24 * B, 0.26, 10, 0.3, 0.7),
        ]),
        m.fur,
      )
      // 毛边：一圈往下、往外翘的毛簇
      const tuft = new THREE.ConeGeometry(0.045, 0.14, 4)
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2
        // 前胸那一段的毛边挂在领口下沿；两侧和背后的挂得更低
        const front = Math.cos(a) > 0.75 ? 1 : 0
        const back = Math.cos(a) < 0 ? -Math.cos(a) : 0
        const rx = front ? sx * 1.0 : sx * (1.62 - back * 0.25)
        const x = Math.sin(a) * rx
        const z = Math.cos(a) * 0.27 * B
        const t = part(spine, tuft.clone(), i % 2 ? m.furTip : m.fur, {
          p: [x, front ? 0.53 : 0.44 - back * 0.18, z],
          r: [Math.PI + Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35],
        })
        t.scale.set(1.2, 1, 0.8)
      }
      // 肩头往上支棱的几簇
      for (const s of [-1, 1]) {
        for (let k = 0; k < 3; k++) {
          part(spine, tuft.clone(), m.furTip, {
            p: [s * (sx * 0.95 + k * 0.17), 0.67 - k * 0.04, -0.04 + k * 0.03],
            r: [0, 0, -s * (0.5 + k * 0.35)],
            s: [1.1, 0.9, 1],
          })
        }
      }
      tuft.dispose()
      // 扣在胸前的骨扣 / 金属扣
      part(spine, new THREE.SphereGeometry(0.04, 8, 6), tier >= 1 ? m.metal : m.bone, {
        p: [0, 0.55, 0.2 * B],
        s: [1, 1, 0.5],
      })
      // 胸口两道战纹
      for (const s of [-1, 1]) {
        part(spine, new THREE.BoxGeometry(0.035, 0.18, 0.02), m.cloth, {
          p: [s * 0.09 * B, 0.24, 0.175 * B],
          r: [0.1, 0, s * 0.25],
        })
      }
      // 粗绳腰带：一圈扭着的绳
      part(hips, new THREE.TorusGeometry(dims.waistX * 1.14, 0.024, 6, 14), m.rope, {
        p: [0, 0.07, 0],
        r: [Math.PI / 2, 0, 0],
        s: [1, 0.74, 1],
      })
      flap(ctx, m.cloth, 0.3)
      // 长裤（文化色、粗布）+ 小腿交叉的皮绑带
      const trousers = ctx.mats.get(mix(ctx.look.cloth, '#3a2a1a', 0.35), 'cloth')
      for (const leg of [rig.legL, rig.legR]) {
        sleeve(leg.root, dims.thigh, THIGH(B), trousers, 1.1, 0.06)
        sleeve(leg.mid, dims.shin, SHIN(B), trousers, 1.12, 0.04, 0, 1)
        for (let i = 0; i < 3; i++) {
          part(leg.mid, band(0.1 * B, 0.1 * B, 0.018, 8), m.leather, {
            p: [0, -0.12 - i * 0.08, 0],
            r: [i % 2 ? 0.25 : -0.25, 0, 0],
            s: [1 - i * 0.1, 1, 1 - i * 0.1],
          })
        }
      }
      patches(ctx, [{ parent: rig.legL.root, p: [0, -0.15, 0.12 * B] }])
      for (const arm of [rig.armL, rig.armR]) {
        bracer(ctx, arm)
        part(arm.root, band(0.09 * B, 0.09 * B, 0.03, 8), m.metal, { p: [0, -0.2, 0] })
      }
      break
    }
    case 'hoplo': {
      // 亚麻胸甲 + 阵营色垂片；绗缝长裤 + 短护胫；持枪臂绗缝护臂，左臂一面小圆盾（装饰）
      if (tier === 3) cuirass(ctx)
      else part(spine, ctx.torso(1.06, 0, 0.5), m.linen)
      // 肩甲：两片盖在肩头的亚麻板
      for (const s of [-1, 1]) {
        const arm = s < 0 ? rig.armL : rig.armR
        part(
          arm.root,
          new THREE.BoxGeometry(0.2 * B, 0.03, 0.2 * B),
          tier === 3 ? m.metal : m.linen,
          {
            p: [s * 0.01, 0.03, 0],
            r: [0, 0, -s * 0.25],
          },
        )
      }
      belt(ctx, m.leather, 0.07, m.metal)
      // 垂片（pteruges）：腰下一圈阵营色布条
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2
        const x = Math.sin(a) * dims.waistX * 1.2
        const z = Math.cos(a) * dims.waistX * 0.9
        part(hips, new THREE.BoxGeometry(0.065, 0.17, 0.02), i % 2 ? m.cloth : m.trim, {
          p: [x, -0.04, z],
          r: [Math.cos(a) * 0.12, a, 0],
        })
      }
      for (const leg of [rig.legL, rig.legR]) {
        sleeve(leg.root, dims.thigh, THIGH(B), m.padding, 1.1, 0.06)
        sleeve(leg.mid, dims.shin, SHIN(B), m.padding, 1.1, 0.04, 0, 1)
        for (let i = 0; i < 3; i++) {
          part(leg.root, band(0.125 * B, 0.12 * B, 0.012, 8), m.dark, {
            p: [0, -0.08 - i * 0.1, 0],
            s: [1 - i * 0.08, 1, 1 - i * 0.08],
          })
        }
        greave(ctx, leg.mid, false)
      }
      sleeve(rig.armR.root, dims.upper, UPPER(B), m.padding, 1.12, 0.06)
      bracer(ctx, rig.armR)
      bracer(ctx, rig.armL)
      // 小圆盾（parma）：凸面朝左外侧，阵营色盾面、金属包边和盾心
      const parma = joint(rig.armL.mid, 'parma', [-0.08, -dims.fore * 0.5, 0])
      parma.rotation.set(0, 0, Math.PI / 2)
      part(parma, cap(0.19, 0.5, 8), m.cloth, { s: [1, 0.3, 1] })
      part(parma, new THREE.TorusGeometry(0.19, 0.014, 4, 10), m.metal, {
        r: [Math.PI / 2, 0, 0],
      })
      part(parma, cap(0.06, 0.5, 8), m.metal, { p: [0, 0.05, 0] })
      cape(ctx)
      break
    }
    case 'veles': {
      // 短束腰外衣（阵营色）+ 斜挎皮带；赤脚绑凉鞋；最轻
      part(spine, ctx.torso(1.05, 0, 0.47), m.cloth)
      part(hips, ctx.pelvis(1.1, 0.12), m.cloth)
      // 外衣下摆的镶边
      part(hips, cyl(dims.hipX * 1.3, dims.hipX * 1.38, 0.035, 10), m.trim, {
        p: [0, -0.27, 0.0],
        s: [1, 1, 0.85],
      })
      belt(ctx, m.leather, 0.05, m.metal)
      // 斜挎背带：从右肩到左腰，挂背后的投枪捆
      part(spine, new THREE.BoxGeometry(0.05, 0.66, 0.38 * B), m.leather, {
        p: [0, 0.3, -0.005],
        r: [0, 0, -0.62],
      })
      patches(ctx, [{ parent: spine, p: [0.07 * B, 0.12, 0.17 * B] }])
      for (const leg of [rig.legL, rig.legR]) {
        for (let i = 0; i < 3; i++) {
          part(leg.mid, band(0.075 * B, 0.075 * B, 0.014, 8), m.leather, {
            p: [0, -dims.shin * 0.62 - i * 0.06, 0],
            r: [i % 2 ? 0.3 : -0.3, 0, 0],
          })
        }
      }
      bracer(ctx, rig.armR)
      bracer(ctx, rig.armL)
      cape(ctx)
      break
    }
    case 'archer': {
      // 鳞甲短背心：一排排往下张开的鳞片带，每带上亮下暗 = 鳞片纹
      // 普通、优秀是皮鳞，天才以上才是金属鳞
      const scale = tier <= 1 ? m.leatherLight : m.metal
      const rows = 5
      for (let i = 0; i < rows; i++) {
        const y0 = (i * 0.46) / rows
        const y1 = y0 + 0.46 / rows + 0.025
        part(spine, ctx.torso(1.045 + (rows - i) * 0.004, y0, y1), scale)
      }
      // 阵营色长袖 + 长裤，皮靴
      for (const arm of [rig.armL, rig.armR]) {
        sleeve(arm.root, dims.upper, UPPER(B), m.cloth, 1.12, 0.06)
        sleeve(arm.mid, dims.fore, FORE(B), m.cloth, 1.1, 0.03, 0, 0.6)
        bracer(ctx, arm)
      }
      part(
        spine,
        new THREE.CylinderGeometry(dims.waistX * 1.2, dims.waistX * 1.25, 0.09, 10),
        m.trim,
        {
          p: [0, 0.03, 0],
          s: [1, 1, 0.76],
        },
      )
      part(hips, ctx.pelvis(1.06, 0.05), m.cloth)
      belt(ctx, m.leather, 0.06, m.metal)
      for (const leg of [rig.legL, rig.legR]) {
        sleeve(leg.root, dims.thigh, THIGH(B), m.cloth, 1.1, 0.06)
        sleeve(leg.mid, dims.shin, SHIN(B), m.leather, 1.14, 0.03, 0, 1)
      }
      patches(ctx, [{ parent: rig.legR.root, p: [0, -0.12, 0.12 * B] }])
      cape(ctx)
      break
    }
    case 'pugil': {
      // 赤膊（唯一允许大面积露肉的流派）；阵营色短裤；前臂缠皮到肘；脖子更粗
      part(hips, ctx.pelvis(1.08, 0.08), m.cloth)
      belt(ctx, m.leather, 0.06, tier >= 1 ? m.metal : undefined)
      part(spine, cyl(0.105 * B, 0.13 * B, 0.16), m.skin, { p: [0, 0.62, -0.01] })
      for (const arm of [rig.armL, rig.armR]) {
        for (let i = 0; i < 5; i++) {
          part(arm.mid, band(0.09 * B, 0.088 * B, 0.05, 8), i % 2 ? m.leatherLight : m.leather, {
            p: [0, -0.03 - i * 0.05, 0],
            r: [i % 2 ? 0.18 : -0.18, 0, 0],
          })
        }
      }
      patches(ctx, [{ parent: hips, p: [-0.1 * B, -0.12, 0.15 * B] }])
      break
    }
  }
}

// ── 头盔 ─────────────────────────────────────────────────────

/** 圆顶：前沿抬到眉骨上面，绝不压住眼睛 */
function dome(head: THREE.Object3D, mat: THREE.Material, r = R * 1.18) {
  part(head, cap(r, 0.5, 10), mat, {
    p: [0, CY + 0.03, -0.005],
    r: [-0.22, 0, 0],
    s: [1, 1.1, 1.06],
  })
}

/** 刻纹（天才）与发光纹（众神化身）：绕盔一圈的细线 */
function helmetBands(ctx: KitCtx, head: THREE.Object3D) {
  if (ctx.tier >= 2) {
    part(head, new THREE.TorusGeometry(R * 1.2, 0.006, 3, 10), ctx.m.engrave, {
      p: [0, CY + 0.06, 0],
      r: [Math.PI / 2 - 0.22, 0, 0],
      s: [1, 1.06, 1],
    })
  }
  if (ctx.m.glow) {
    part(head, new THREE.TorusGeometry(R * 1.21, 0.006, 3, 10), ctx.m.glow, {
      p: [0, CY + 0.1, -0.01],
      r: [Math.PI / 2 - 0.22, 0, 0],
      s: [1, 1.06, 1],
    })
  }
}

/** 网格面罩：一块深色弧面罩住整张脸，上面压着金属的横竖条 —— 远看就是「格子脸」 */
function visor(ctx: KitCtx, head: THREE.Object3D) {
  const rr = R * 1.1
  part(head, curvedBoard(rr, 2.0, 0.19, 0.008, 6), ctx.m.dark, { p: [0, CY - 0.03, rr - 0.012] })
  for (let i = -2; i <= 2; i++) {
    const a = i * 0.32
    part(head, new THREE.BoxGeometry(0.012, 0.2, 0.014), ctx.m.metal, {
      p: [Math.sin(a) * (rr + 0.006), CY - 0.03, Math.cos(a) * (rr + 0.006) - 0.012],
      r: [0, a, 0],
    })
  }
  for (const y of [-0.03, 0.03]) {
    part(head, curvedBoard(rr + 0.004, 2.0, 0.012, 0.01, 6), ctx.m.metal, {
      p: [0, CY - 0.03 + y, rr - 0.008],
    })
  }
  // 面罩包边
  part(head, curvedBoard(rr + 0.004, 2.1, 0.02, 0.012, 6), ctx.m.metal, {
    p: [0, CY + 0.065, rr - 0.008],
  })
}

/** 宽帽檐：后面宽、前面窄，往下斜 */
function brim(ctx: KitCtx, head: THREE.Object3D, w: number) {
  part(head, cyl(R * w, R * w, 0.016, 14), ctx.m.metal, {
    p: [0, CY + 0.07, -0.03],
    r: [0.12, 0, 0],
    s: [1.05, 1, 1.12],
  })
}

export function buildHelmet(head: THREE.Group, ctx: KitCtx): void {
  const { m, tier } = ctx
  const big = tier >= 2 ? 1.25 : 1
  switch (ctx.gear) {
    case 'murmillo': {
      dome(head, m.metal)
      brim(ctx, head, 1.7)
      visor(ctx, head)
      helmetBands(ctx, head)
      // 鳍形盔冠：一道竖起的金属鳍从额头扫到后脑
      const H = 0.13 * big
      part(
        head,
        hull([
          [0.014, CY + 0.13, 0.1],
          [-0.014, CY + 0.13, 0.1],
          [0.014, CY + 0.17 + H, -0.02],
          [-0.014, CY + 0.17 + H, -0.02],
          [0.01, CY + 0.12 + H * 0.8, -0.17],
          [-0.01, CY + 0.12 + H * 0.8, -0.17],
          [0.014, CY + 0.12, -0.15],
          [-0.014, CY + 0.12, -0.15],
        ]),
        m.metal,
      )
      // 鳍顶的阵营色鬃毛
      const crest = joint(head, 'crest', [0, CY + 0.15 + H, -0.04])
      mane(
        crest,
        [
          [0, -0.04, 0.12],
          [0, 0.03, 0.04],
          [0, 0.035, -0.06],
          [0, -0.02, -0.15],
        ],
        m.cloth,
        { count: 8, r: 0.036 * big, width: 0.7 },
      )
      break
    }
    case 'thraex': {
      dome(head, m.metal)
      brim(ctx, head, 1.5)
      visor(ctx, head)
      helmetBands(ctx, head)
      // 鹰首盔冠：从后脑升起、高高向前探的弯脖子 + 鹰头 + 下钩的尖喙
      const g = big
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, CY + 0.13, -0.11),
        new THREE.Vector3(0, CY + 0.28 * g, -0.1),
        new THREE.Vector3(0, CY + 0.38 * g, 0.0),
        new THREE.Vector3(0, CY + 0.36 * g, 0.12),
      ])
      part(head, new THREE.TubeGeometry(curve, 9, 0.036 * g, 6), m.metal)
      const tip = curve.getPointAt(1)
      part(head, new THREE.SphereGeometry(0.06 * g, 8, 5), m.metal, {
        p: [tip.x, tip.y, tip.z],
        s: [0.75, 0.9, 1.15],
      })
      part(head, new THREE.ConeGeometry(0.035 * g, 0.12 * g, 6), m.metal, {
        p: [0, tip.y - 0.035 * g, tip.z + 0.08 * g],
        r: [Math.PI / 2 + 0.7, 0, 0],
      })
      // 脖子后面一道阵营色鬃毛
      const crest = joint(head, 'crest', [0, CY + 0.2, -0.13])
      mane(
        crest,
        [
          [0, -0.05, -0.03],
          [0, 0.07 * big, -0.03],
          [0, 0.17 * big, 0.05],
        ],
        m.cloth,
        { count: 7, r: 0.032 * big, width: 0.7 },
      )
      break
    }
    case 'hoplo': {
      dome(head, m.metal)
      helmetBands(ctx, head)
      // 护颊：两片弧形板，脸整个露出来
      for (const s of [-1, 1]) {
        part(head, new THREE.BoxGeometry(0.018, 0.11, 0.08), m.metal, {
          p: [s * R * 1.08, CY - 0.03, 0.04],
          r: [0.1, s * 0.3, 0],
        })
      }
      // 两侧插的长羽（阵营色）：张成一个 V
      for (const s of [-1, 1]) {
        const f = joint(head, 'feather', [s * R * 1.05, CY + 0.09, -0.02])
        f.rotation.set(-0.1, 0, -s * 0.32)
        part(f, new THREE.SphereGeometry(1, 6, 5), m.cloth, {
          p: [0, 0.15 * big, 0],
          s: [0.022, 0.16 * big, 0.04],
        })
        part(f, cyl(0.014, 0.018, 0.05, 6), m.metal, { p: [0, 0.0, 0] })
      }
      // 中间短冠
      const crest = joint(head, 'crest', [0, CY + 0.16, -0.01])
      mane(
        crest,
        [
          [0, 0.0, 0.09],
          [0, 0.04, 0.0],
          [0, 0.0, -0.1],
        ],
        m.trim,
        { count: 6, r: 0.026, width: 0.7, taper: 0.4 },
      )
      break
    }
    case 'archer': {
      // 东方式尖顶盔 + 护颈布
      dome(head, m.metal)
      helmetBands(ctx, head)
      part(head, new THREE.ConeGeometry(0.11, 0.2 * big, 10), m.metal, {
        p: [0, CY + 0.2 + 0.05 * big, -0.015],
      })
      part(head, new THREE.SphereGeometry(0.02, 6, 5), tier >= 2 ? m.trim : m.metal, {
        p: [0, CY + 0.3 + 0.12 * big, -0.015],
      })
      const rr = R * 1.25
      part(head, curvedBoard(rr, 3.3, 0.17, 0.012, 10), m.cloth, {
        p: [0, CY - 0.05, -rr],
        r: [0, Math.PI, 0],
      })
      break
    }
    case 'veles': {
      // 阵营色头巾 + 脑后两条飘带（弹簧甩）
      part(head, new THREE.TorusGeometry(R * 1.04, 0.02, 5, 14), m.cloth, {
        p: [0, CY + 0.055, -0.005],
        r: [Math.PI / 2 - 0.2, 0, 0],
        s: [0.97, 1.08, 1],
      })
      part(head, new THREE.SphereGeometry(0.03, 7, 5), m.cloth, { p: [0, CY + 0.03, -0.13] })
      for (const s of [-1, 1]) {
        const rb = joint(head, 'ribbon', [s * 0.02, CY + 0.03, -0.135])
        rb.rotation.z = s * 0.2
        part(rb, new THREE.BoxGeometry(0.045, 0.3, 0.012), m.cloth, { p: [0, -0.15, 0] })
        part(rb, new THREE.BoxGeometry(0.047, 0.035, 0.014), m.trim, { p: [0, -0.29, 0] })
      }
      break
    }
    case 'barbarian': {
      if (tier >= 2) {
        // 角盔
        dome(head, m.metal, R * 1.16)
        helmetBands(ctx, head)
        for (const s of [-1, 1]) {
          const c = new THREE.QuadraticBezierCurve3(
            new THREE.Vector3(s * 0.1, CY + 0.1, 0),
            new THREE.Vector3(s * 0.24, CY + 0.14, 0.02),
            new THREE.Vector3(s * 0.25, CY + 0.3, 0.05),
          )
          part(head, new THREE.TubeGeometry(c, 8, 0.026, 6), m.bone)
          part(head, new THREE.ConeGeometry(0.026, 0.07, 6), m.bone, {
            p: [s * 0.25, CY + 0.33, 0.05],
          })
        }
      }
      break
    }
    case 'pugil':
      break
  }
}
