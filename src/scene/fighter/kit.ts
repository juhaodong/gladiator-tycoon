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
import { FORE_P, INK, SHIN_P, THIGH_P, UPPER_P, type Rig } from './rig'

// 墨线用的材质（只当颜色记号，烘焙后就丢掉）
const INK_MATS = new Mats()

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
  /** 金色包边（配色里的金 #F5C451） */
  gold: THREE.Material
  /** 刃口永远是铁 */
  iron: THREE.Material
  /** 绗缝布（护腿、护臂里衬） */
  padding: THREE.Material
  linen: THREE.Material
  fur: THREE.Material
  furTip: THREE.Material
  rope: THREE.Material
  ink: THREE.Material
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
    hair: mats.get(animeHair(look.hair), 'hair'),
    cloth: mats.get(clothHex, 'cloth'),
    trim: mats.get(tier === 3 ? '#7A1418' : look.cloth, 'cloth'),
    patch: mats.get(mix(teamHex, '#6b5a48', 0.55), 'cloth'),
    leather: mats.get('#4A2C1A', 'leather'),
    leatherLight: mats.get(PALETTE.leatherLight, 'leather'),
    metal,
    engrave: mats.get(tier === 3 ? '#8A5A14' : '#6A4314', 'metal'),
    iron: mats.get(METAL.iron, 'metal'),
    gold: mats.get(METAL.gold, 'polished'),
    padding: mats.get('#8C7A5C', 'cloth'),
    linen: mats.get('#EDE3CC', 'cloth'),
    fur: mats.get('#86684C', 'cloth'),
    furTip: mats.get('#A3825F', 'cloth'),
    rope: mats.get('#8A7048', 'leather'),
    ink: mats.get(INK, 'matte'),
    bone: mats.get('#D8C9A0', 'matte'),
    wood: mats.get(PALETTE.wood),
    dark: mats.get('#1E1611'),
    glow: tier === 3 ? mats.get('#FFC860', 'glow') : null,
  }
}

/**
 * 二次元发色：太黑的头发在赛璐璐下面看不出体积（天使环、暗面都没了），
 * 提到深蓝灰 / 深棕的明度；本来就亮的头发略提饱和。
 */
function animeHair(hex: string): string {
  const c = new THREE.Color(hex)
  const hsl = { h: 0, s: 0, l: 0 }
  c.getHSL(hsl, THREE.SRGBColorSpace)
  if (hsl.l < 0.2) {
    // 黑发 → 墨蓝
    c.setHSL(0.62, 0.28, 0.24, THREE.SRGBColorSpace)
  } else {
    c.setHSL(hsl.h, Math.min(1, hsl.s * 1.2), Math.max(0.3, hsl.l * 1.12), THREE.SRGBColorSpace)
  }
  return '#' + c.getHexString(THREE.SRGBColorSpace)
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
  /** 阵营主色（hex） */
  teamHex: string
  /** 躯干曲面往外撑 grow 倍、截 [yMin, yMax] 一段：上衣、背心、胸甲 */
  torso(grow: number, yMin: number, yMax: number, zGrow?: number): THREE.BufferGeometry
  /** 衣服从腰盖到 yMax：光肉躯干只留上面一截 */
  coverTorso(yMax: number): void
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
    7,
  )
  part(parent, g, mat, { p: [0, -len * from, 0] })
  // 裤腿在膝盖前面一道 V 字折痕（墨线）
  if (parent.name.startsWith('knee') && from === 0) {
    const r = (pr[0]?.[1] ?? 0.05) * 1.02
    // 一个扁的倒三角锥（3 个面）当 V 字折痕
    part(parent, new THREE.ConeGeometry(0.03, 0.04, 3, 1, true), INK_MATS.get(INK), {
      p: [0, -0.045, r],
      r: [Math.PI, 0, 0],
      s: [1, 1, 0.15],
    })
  }
  // 整节都盖住了：下面那节光肉不用再画（省面数）
  if (from === 0 && to === 1) {
    for (const c of [...parent.children]) if (c.userData.bare) c.removeFromParent()
  }
}

/** 护胫：一片包住小腿前面的弧形金属板 + 护膝；包边一道金 */
function greave(ctx: KitCtx, knee: THREE.Object3D, high: boolean) {
  const { B, shin } = ctx.dims
  const r = 0.072 * B
  const h = shin * 0.74
  part(knee, curvedBoard(r, 3.3, h, 0.012, 7), ctx.m.metal, {
    p: [0, -shin * 0.47, r - 0.004],
  })
  part(knee, curvedBoard(r + 0.01, 3.3, 0.016, 0.012, 7), ctx.m.gold, {
    p: [0, -shin * 0.1, r - 0.004],
  })
  // 护膝：一块尖尖的盖
  part(knee, cap(0.058 * B, 0.5, 7), ctx.m.metal, {
    p: [0, -0.015, 0.038 * B],
    r: [Math.PI / 2 - 0.2, 0, 0],
    s: [1, 0.6, 1.25],
  })
  if (high) {
    // 色雷斯式：护胫一直包到大腿中段
    const hip = knee.parent!
    part(hip, curvedBoard(0.088 * B, 2.6, ctx.dims.thigh * 0.42, 0.012, 7), ctx.m.metal, {
      p: [0, -ctx.dims.thigh * 0.74, 0.088 * B - 0.014],
    })
  }
}

/** 分节护臂（manica）：一圈圈互相压着的环，一直到手腕；每三环一道金边 */
function manica(ctx: KitCtx, arm: Rig['armR'], mat: THREE.Material) {
  const { B, upper, fore } = ctx.dims
  for (let i = 0; i < 3; i++) {
    const r = 0.07 * B - i * 0.006 * B
    part(arm.root, band(r * 1.02, r * 1.12, upper * 0.32, 7), i === 0 ? ctx.m.gold : mat, {
      p: [0, -0.06 - i * upper * 0.3, 0],
    })
  }
  for (let i = 0; i < 3; i++) {
    const r = 0.058 * B - i * 0.005 * B
    part(arm.mid, band(r * 1.02, r * 1.12, fore * 0.32, 7), i === 2 ? ctx.m.gold : mat, {
      p: [0, -0.04 - i * fore * 0.3, 0],
    })
  }
  for (const j of [arm.root, arm.mid]) {
    for (const c of [...j.children]) if (c.userData.bare) c.removeFromParent()
  }
}

/**
 * 单边肩甲：两片往下叠的弧形板，最上面一片最大、外沿金属包边。
 * 不对称是这一版服装的关键：只有一边肩膀有。
 */
function pauldron(ctx: KitCtx, arm: Rig['armR'], side: -1 | 1, mat: THREE.Material, size = 1) {
  const { B } = ctx.dims
  const sh = joint(arm.root, 'pauldron', [side * 0.012, 0.0, 0])
  sh.rotation.set(0, 0, side * 0.35)
  for (let i = 0; i < 2; i++) {
    const r = (0.095 - i * 0.01) * B * size
    const plate = curvedBoard(r, 2.4, 0.085 * size, 0.012, 5)
    // 板的凸面朝外（+Z 转到肩外侧）
    part(sh, plate, mat, { p: [0, 0.02 - i * 0.06 * size, 0], r: [0, (side * Math.PI) / 2, 0] })
    part(sh, curvedBoard(r + 0.004, 2.4, 0.014, 0.014, 5), ctx.m.gold, {
      p: [0, 0.02 - i * 0.06 * size - 0.04 * size, 0],
      r: [0, (side * Math.PI) / 2, 0],
    })
  }
  // 顶上一块圆盖包住肩头
  part(sh, cap(0.085 * B * size, 0.5, 7), mat, { p: [0, 0.035, 0], s: [1.05, 0.75, 1.05] })
}

/** 皮护腕 + 金属包边 */
function bracer(ctx: KitCtx, arm: Rig['armR'], mat = ctx.m.leather) {
  const { B, fore } = ctx.dims
  part(arm.mid, band(0.05 * B, 0.042 * B, fore * 0.46, 8), mat, { p: [0, -fore * 0.72, 0] })
  part(arm.mid, band(0.052 * B, 0.052 * B, 0.014, 8), ctx.m.gold, { p: [0, -fore * 0.5, 0] })
}

/** 腰带：一圈有厚度的带子 + 带扣 */
function belt(ctx: KitCtx, mat: THREE.Material, wide: number, buckle?: THREE.Material) {
  const { B, waistX } = ctx.dims
  const hips = ctx.rig.hips
  part(hips, cyl(waistX * 1.14, waistX * 1.18, wide, 10), mat, {
    p: [0, 0.07, 0],
    s: [1, 1, 0.82],
  })
  if (buckle) {
    part(hips, new THREE.BoxGeometry(0.07, wide * 1.05, 0.025), buckle, {
      p: [0, 0.07, 0.112 * B],
    })
  }
  if (ctx.m.glow) {
    part(hips, band(waistX * 1.19, waistX * 1.19, 0.01, 10), ctx.m.glow, {
      p: [0, 0.07, 0],
      s: [1, 1, 0.83],
    })
  }
}

/** 前襟：一片挂在腰带下的布（弹簧，跑起来甩），下沿镶金边 */
function flap(ctx: KitCtx, mat: THREE.Material, len = 0.26) {
  const { B } = ctx.dims
  const f = joint(ctx.rig.hips, 'flap', [0, 0.03, 0.115 * B])
  part(f, new THREE.BoxGeometry(0.15 * B, len, 0.022), mat, { p: [0, -len / 2, 0.01] })
  part(f, new THREE.BoxGeometry(0.155 * B, 0.026, 0.028), ctx.m.gold, {
    p: [0, -len + 0.014, 0.012],
  })
}

/**
 * 腰后长布条：两条从腰后垂到小腿的阵营色布，尾端剪成燕尾、金边。挂弹簧，跑起来甩。
 * 二次元造型里最便宜、最有效的「动势」来源。
 */
function tails(ctx: KitCtx, len = 0.62, offset = 0) {
  const { B, waistX } = ctx.dims
  // 三节，每节一个弹簧关节（都叫 ribbon）：一节一节往后甩，不再像一根硬条
  const root = joint(ctx.rig.hips, 'ribbon', [offset, 0.05, -waistX * 0.95])
  for (const s of [-1, 1]) {
    const l = (len * (s < 0 ? 1 : 0.82)) / 3
    let parent = root
    for (let k = 0; k < 3; k++) {
      const w = 0.075 * B * (1 - k * 0.12)
      // 扁的四棱筒当布条（8 个面，比方盒省）
      part(parent, new THREE.CylinderGeometry(0.7, 0.7, l, 4, 1, true), ctx.m.cloth, {
        p: [s * 0.045 * B, -l / 2, -0.01],
        s: [w, 1, 0.016],
      })
      if (k < 2) parent = joint(parent, 'ribbon', [0, -l, 0])
    }
  }
}

/**
 * 单侧披风：从一边肩头斜挂下来，盖住半个背和这一侧的手臂外面；阵营色、金边、背面一枚纹章。
 * side = -1 挂左肩，1 挂右肩。
 */
function sideCape(ctx: KitCtx, side: -1 | 1, len = 0.95) {
  const { sx, B } = ctx.dims
  const c = joint(ctx.rig.spine, 'cape', [side * sx * 0.55, 0.47, -0.1 * B])
  c.rotation.set(0, 0, side * 0.12)
  const w = sx * 1.25
  part(c, new THREE.BoxGeometry(w, len, 0.022), ctx.m.cloth, {
    p: [side * w * 0.28, -len / 2, -0.02],
    r: [0.1, 0, 0],
  })
  part(c, new THREE.BoxGeometry(w + 0.01, 0.035, 0.028), ctx.m.gold, {
    p: [side * w * 0.28, -len + 0.02, -0.065],
    r: [0.1, 0, 0],
  })
  // 肩头的扣：一块金属圆章
  part(ctx.rig.spine, new THREE.CylinderGeometry(0.03, 0.03, 0.016, 8), ctx.m.gold, {
    p: [side * sx * 0.62, 0.47, 0.085 * B],
    r: [Math.PI / 2, 0, 0],
  })
  // 背面的纹章
  const e = joint(c, 'emblem', [side * w * 0.28, -len * 0.42, -0.075])
  e.rotation.set(0.1, Math.PI, 0)
  emblem(e, ctx, w * 0.32)
}

/**
 * 纹章：代码生成的几何纹（金色），按人哈希挑一种 —— 放射日轮 / 双翼 / 雷纹。
 * 盾面、披风背面用。原点在纹章中心，正面朝 +Z。
 */
export function emblem(parent: THREE.Object3D, ctx: KitCtx, size: number): void {
  const kind = Math.floor(ctx.look.phase * 3000) % 3
  const mat = ctx.m.glow ?? ctx.m.gold
  const ex = (shape: THREE.Shape) => {
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: 0.01,
      bevelEnabled: false,
      curveSegments: 4,
    })
    g.translate(0, 0, -0.002)
    return g
  }
  if (kind === 0) {
    // 日轮：圆心 + 8 道尖芒
    part(parent, new THREE.CylinderGeometry(size * 0.28, size * 0.28, 0.012, 10), mat, {
      r: [Math.PI / 2, 0, 0],
    })
    const ray = new THREE.Shape()
    ray.moveTo(-size * 0.07, size * 0.3)
    ray.lineTo(0, size * 0.62)
    ray.lineTo(size * 0.07, size * 0.3)
    ray.lineTo(-size * 0.07, size * 0.3)
    const g = ex(ray)
    for (let i = 0; i < 8; i++) part(parent, g.clone(), mat, { r: [0, 0, (i / 8) * Math.PI * 2] })
    g.dispose()
  } else if (kind === 1) {
    // 双翼：左右各三道往上张开的羽，中间一颗菱形
    const feather = new THREE.Shape()
    feather.moveTo(0, 0)
    feather.lineTo(size * 0.55, size * 0.12)
    feather.lineTo(size * 0.5, size * 0.2)
    feather.lineTo(0, size * 0.08)
    const g = ex(feather)
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        part(parent, g.clone(), mat, {
          p: [s * size * 0.08, -size * 0.12 + i * size * 0.14, 0],
          r: [0, s < 0 ? Math.PI : 0, 0.15 + i * 0.28],
        })
      }
    }
    g.dispose()
    part(parent, new THREE.OctahedronGeometry(size * 0.14, 0), mat, { s: [0.8, 1.2, 0.3] })
  } else {
    // 雷纹：一道折线闪电穿过一个圆环
    part(parent, new THREE.TorusGeometry(size * 0.42, size * 0.05, 3, 10), mat)
    const bolt = new THREE.Shape()
    bolt.moveTo(size * 0.12, size * 0.55)
    bolt.lineTo(-size * 0.16, 0)
    bolt.lineTo(size * 0.02, 0.02 * size)
    bolt.lineTo(-size * 0.12, -size * 0.55)
    bolt.lineTo(size * 0.17, size * 0.06)
    bolt.lineTo(-size * 0.01, size * 0.04)
    bolt.lineTo(size * 0.12, size * 0.55)
    part(parent, ex(bolt), mat)
  }
}

/** 普通档：粗布上的补丁 */
function patches(ctx: KitCtx, at: { parent: THREE.Object3D; p: [number, number, number] }[]) {
  if (ctx.tier !== 0) return
  for (const { parent, p } of at) {
    part(parent, new THREE.BoxGeometry(0.05, 0.045, 0.01), ctx.m.patch, { p, r: [0, 0, 0.3] })
  }
}

/** 众神化身的肌肉胸甲：抛光黄金壳 + 两块胸大肌 + 一道发光纹 */
function cuirass(ctx: KitCtx, mat = ctx.m.metal) {
  const { sx, waistX, B } = ctx.dims
  ctx.coverTorso(0.43)
  part(ctx.rig.spine, ctx.torso(1.07, 0.0, 0.46), mat)
  for (const px of [-1, 1]) {
    part(ctx.rig.spine, new THREE.SphereGeometry(0.1 * B, 6, 4), mat, {
      p: [px * 0.075 * B, 0.33, 0.1 * B],
      s: [1.0, 0.62, 0.42],
      r: [0, 0, px * 0.12],
    })
  }
  part(ctx.rig.spine, band(sx * 0.62, sx * 0.62, 0.014, 10), ctx.m.gold, {
    p: [0, 0.455, 0],
    s: [1, 1, 0.8],
  })
  if (ctx.m.glow) {
    part(ctx.rig.spine, band(waistX * 1.1, waistX * 1.1, 0.012, 10), ctx.m.glow, {
      p: [0, 0.12, 0],
      s: [1, 1, 0.85],
    })
  }
}

// ── 七个流派的身体装备（二次元版：不对称、飘带、金属包边、纹章）─────────

export function buildKit(ctx: KitCtx): void {
  const { rig, m, dims, tier } = ctx
  const { B, sx } = dims
  const { spine, hips } = rig
  const TH = THIGH_P(B, dims.F)
  const SH = SHIN_P(B)
  const UP = UPPER_P(B, dims.F)
  const FO = FORE_P(B, dims.F)
  switch (ctx.gear) {
    case 'murmillo': {
      // 赤膊 + 斜挎的宽皮带；持剑臂整条分节护臂 + 一大块单边肩甲；宽金属腰带、前襟、腰后长布条；左小腿长护胫
      if (tier === 3) cuirass(ctx)
      else {
        part(spine, ctx.torso(1.04, 0, 0.13), m.leather)
        // 斜挎皮带：左肩到右腰
        part(spine, new THREE.BoxGeometry(0.045, 0.56, 0.3 * B), m.leather, {
          p: [0, 0.27, 0],
          r: [0, 0, 0.5],
        })
      }
      belt(ctx, m.metal, 0.09, m.gold)
      flap(ctx, m.cloth)
      tails(ctx, 0.6)
      patches(ctx, [{ parent: hips, p: [0.08 * B, -0.06, 0.115 * B] }])
      manica(ctx, rig.armR, m.metal)
      pauldron(ctx, rig.armR, 1, m.metal, 1.15)
      bracer(ctx, rig.armL)
      greave(ctx, rig.legL.mid, false)
      sleeve(rig.legR.mid, dims.shin, SH, m.padding, 1.12, 0.02, 0.15, 0.8)
      if (tier >= 2) sideCape(ctx, -1)
      break
    }
    case 'thraex': {
      // 单肩短上衣（只盖左肩）；持剑臂护臂；双腿绗缝绑腿 + 高护胫；腰带长布条
      if (tier === 3) cuirass(ctx)
      else {
        part(spine, ctx.torso(1.04, 0, 0.36), m.cloth)
        // 左肩的一片：从胸口斜上到左肩
        part(spine, new THREE.BoxGeometry(0.09, 0.3, 0.27 * B), m.cloth, {
          p: [-sx * 0.42, 0.38, -0.005],
          r: [0, 0, -0.32],
        })
        part(spine, new THREE.BoxGeometry(0.02, 0.32, 0.275 * B), m.gold, {
          p: [-sx * 0.2, 0.37, 0],
          r: [0, 0, -0.32],
        })
      }
      ctx.coverTorso(0.36)
      belt(ctx, m.leather, 0.07, m.gold)
      flap(ctx, m.cloth, 0.2)
      tails(ctx, 0.55)
      patches(ctx, [{ parent: spine, p: [-0.06 * B, 0.2, 0.13 * B] }])
      for (const leg of [rig.legL, rig.legR]) {
        sleeve(leg.root, dims.thigh, TH, m.padding, 1.1, 0.05, 0, 1)
        greave(ctx, leg.mid, true)
      }
      manica(ctx, rig.armR, m.metal)
      pauldron(ctx, rig.armR, 1, m.metal, 0.9)
      bracer(ctx, rig.armL)
      // 小方盾（parmula）：挂在左前臂，阵营色 + 纹章
      const pm = joint(rig.armL.mid, 'parmula', [0, -dims.fore * 0.55, 0.02])
      pm.rotation.set(Math.PI / 2, 0, 0)
      part(pm, curvedBoard(0.28, 1.1, 0.34, 0.02, 7), m.cloth)
      for (const y of [-0.17, 0.17]) {
        part(pm, curvedBoard(0.276, 1.12, 0.026, 0.03, 7), m.gold, { p: [0, y, 0] })
      }
      const pe = joint(pm, 'emblem', [0, 0, 0.03])
      emblem(pe, ctx, 0.13)
      if (tier >= 2) sideCape(ctx, 1, 0.8)
      break
    }
    case 'barbarian': {
      // 毛皮只披在左肩（不对称）：一块贴着肩的毛皮底，外缘一圈往下垂的尖毛簇（锯齿剪影），暖灰褐色
      {
        const x0 = -sx
        // 毛皮底：一团压扁的椭球扣在肩上，有厚度、顶面圆鼓；往外侧斜着耷拉下去
        part(spine, new THREE.SphereGeometry(1, 9, 6), m.fur, {
          p: [x0 * 0.82, 0.47, 0],
          r: [0, 0, 0.5],
          s: [0.17 * B, 0.085 * B, 0.17 * B],
        })
        // 外缘：从胸前绕过肩头到背后，12 簇往外下方戳的尖毛（越往外侧越长、越垂）
        const rim: [number, number, number][] = []
        for (let i = 0; i < 12; i++) {
          const a = -Math.PI * 0.5 + (i / 11) * Math.PI // 前 → 外 → 后
          const outward = Math.cos(a) // 1 = 肩外侧
          rim.push([x0 * (0.75 + 0.7 * outward), 0.44 - 0.16 * outward, -Math.sin(a) * 0.17 * B])
        }
        const ctr = new THREE.Vector3(x0 * 0.8, 0.5, 0)
        rim.forEach((r, i) => {
          const p = new THREE.Vector3(...r)
          const out = p.clone().sub(ctr).setY(0).normalize()
          const len = (0.1 + (i % 3) * 0.03) * B
          const tip = p
            .clone()
            .addScaledVector(out, len * 0.55)
            .add(new THREE.Vector3(0, -len, 0))
          const side = new THREE.Vector3(-out.z, 0, out.x).multiplyScalar(0.05 * B)
          part(
            spine,
            hull([
              p.clone().add(side).toArray(),
              p.clone().sub(side).toArray(),
              p
                .clone()
                .add(new THREE.Vector3(0, 0.035, 0))
                .addScaledVector(out, -0.03)
                .toArray(),
              p.clone().addScaledVector(out, 0.015).toArray(),
              tip.toArray(),
            ] as [number, number, number][]),
            i % 2 ? m.furTip : m.fur,
          )
        })
      }
      // 斜挎在胸前的皮带：毛皮从这里系住
      part(spine, new THREE.BoxGeometry(0.04, 0.55, 0.3 * B), m.leather, {
        p: [0.0, 0.27, 0],
        r: [0, 0, -0.55],
      })
      part(spine, new THREE.SphereGeometry(0.03, 7, 5), tier >= 1 ? m.gold : m.bone, {
        p: [-0.07, 0.44, 0.13 * B],
        s: [1, 1, 0.5],
      })
      pauldron(ctx, rig.armR, 1, m.metal, 0.8)
      part(hips, new THREE.TorusGeometry(dims.waistX * 1.14, 0.02, 5, 12), m.rope, {
        p: [0, 0.07, 0],
        r: [Math.PI / 2, 0, 0],
        s: [1, 0.82, 1],
      })
      flap(ctx, m.cloth, 0.3)
      tails(ctx, 0.66)
      // 长裤（文化色、粗布）+ 小腿交叉的皮绑带
      const trousers = ctx.mats.get(mix(ctx.look.cloth, '#3a2a1a', 0.35), 'cloth')
      for (const leg of [rig.legL, rig.legR]) {
        sleeve(leg.root, dims.thigh, TH, trousers, 1.12, 0.06)
        sleeve(leg.mid, dims.shin, SH, trousers, 1.14, 0.04, 0, 1)
        for (let i = 0; i < 3; i++) {
          part(leg.mid, band(0.07 * B, 0.07 * B, 0.016, 7), m.leather, {
            p: [0, -0.14 - i * 0.08, 0],
            r: [i % 2 ? 0.25 : -0.25, 0, 0],
            s: [1 - i * 0.1, 1, 1 - i * 0.1],
          })
        }
      }
      patches(ctx, [{ parent: rig.legL.root, p: [0, -0.15, 0.09 * B] }])
      bracer(ctx, rig.armL)
      part(rig.armR.root, band(0.06 * B, 0.06 * B, 0.025, 8), m.gold, { p: [0, -0.18, 0] })
      break
    }
    case 'hoplo': {
      // 亚麻胸甲（金边）+ 阵营色垂片；左肩一大块层叠肩甲，右臂绗缝袖；左臂小圆盾
      // 众神化身的胸甲用青铜（金色只做镶边，不做主色）
      if (tier === 3) cuirass(ctx, ctx.mats.get(METAL.bronze, 'polished'))
      else {
        part(spine, ctx.torso(1.05, 0, 0.44), m.linen)
        part(spine, band(sx * 0.6, sx * 0.6, 0.016, 10), m.gold, {
          p: [0, 0.44, 0],
          s: [1, 1, 0.8],
        })
        // 胸口一块阵营色的护心
        part(spine, new THREE.BoxGeometry(0.13, 0.12, 0.02), m.cloth, {
          p: [0, 0.3, 0.155 * B * 1.04],
          r: [-0.1, 0, Math.PI / 4],
        })
      }
      ctx.coverTorso(0.44)
      pauldron(
        ctx,
        rig.armL,
        -1,
        tier === 3 ? ctx.mats.get(METAL.bronze, 'polished') : m.linen,
        1.1,
      )
      belt(ctx, m.leather, 0.06, m.gold)
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2
        const x = Math.sin(a) * dims.waistX * 1.22
        const z = Math.cos(a) * dims.waistX * 0.98
        part(hips, new THREE.BoxGeometry(0.05, 0.15, 0.016), i % 2 ? m.cloth : m.trim, {
          p: [x, -0.03, z],
          r: [Math.cos(a) * 0.12, a, 0],
        })
      }
      tails(ctx, 0.5)
      for (const leg of [rig.legL, rig.legR]) {
        sleeve(leg.root, dims.thigh, TH, m.padding, 1.1, 0.06)
        sleeve(leg.mid, dims.shin, SH, m.padding, 1.1, 0.04, 0, 1)
        greave(ctx, leg.mid, false)
      }
      sleeve(rig.armR.root, dims.upper, UP, m.padding, 1.14, 0.06)
      bracer(ctx, rig.armR)
      bracer(ctx, rig.armL)
      // 小圆盾（parma）：凸面朝左外侧，阵营色盾面、金包边、纹章
      const parma = joint(rig.armL.mid, 'parma', [-0.06, -dims.fore * 0.5, 0])
      parma.rotation.set(0, 0, Math.PI / 2)
      part(parma, cap(0.16, 0.5, 8), m.cloth, { s: [1, 0.28, 1] })
      part(parma, new THREE.TorusGeometry(0.16, 0.012, 3, 8), m.gold, {
        r: [Math.PI / 2, 0, 0],
      })
      const pe = joint(parma, 'emblem', [0, 0.046, 0])
      pe.rotation.set(-Math.PI / 2, 0, 0)
      emblem(pe, ctx, 0.08)
      if (tier >= 2) sideCape(ctx, 1, 0.85)
      break
    }
    case 'veles': {
      // 单肩短外衣（只盖右肩）+ 斜挎背带；左臂缠布一直到肘；腰间一条长飘带
      part(spine, ctx.torso(1.04, 0, 0.36), m.cloth)
      part(spine, new THREE.BoxGeometry(0.085, 0.28, 0.26 * B), m.cloth, {
        p: [sx * 0.42, 0.38, -0.005],
        r: [0, 0, 0.32],
      })
      ctx.coverTorso(0.36)
      part(hips, ctx.pelvis(1.1, 0.1), m.cloth)
      part(hips, cyl(dims.hipX * 1.3, dims.hipX * 1.38, 0.03, 10), m.gold, {
        p: [0, -0.24, 0.0],
        s: [1, 1, 0.85],
      })
      belt(ctx, m.leather, 0.045, m.gold)
      tails(ctx, 0.7, 0.04)
      // 斜挎背带：从右肩到左腰，挂背后的投枪捆
      part(spine, new THREE.BoxGeometry(0.04, 0.56, 0.3 * B), m.leather, {
        p: [0, 0.26, -0.005],
        r: [0, 0, -0.55],
      })
      patches(ctx, [{ parent: spine, p: [0.05 * B, 0.12, 0.13 * B] }])
      for (const leg of [rig.legL, rig.legR]) {
        for (let i = 0; i < 3; i++) {
          part(leg.mid, band(0.055 * B, 0.055 * B, 0.012, 7), m.leather, {
            p: [0, -dims.shin * 0.62 - i * 0.055, 0],
            r: [i % 2 ? 0.3 : -0.3, 0, 0],
          })
        }
      }
      sleeve(rig.armL.mid, dims.fore, FO, m.linen, 1.12, 0.03, 0, 1)
      bracer(ctx, rig.armR)
      if (tier >= 2) sideCape(ctx, -1, 0.7)
      break
    }
    case 'archer': {
      // 鳞甲短背心；持弓的左臂一条长袖，右臂露出来戴射手护臂；腰后一片开衩长下摆
      const scale = tier <= 1 ? m.leatherLight : m.metal
      const rows = 4
      for (let i = 0; i < rows; i++) {
        const y0 = (i * 0.4) / rows
        const y1 = y0 + 0.4 / rows + 0.022
        part(spine, ctx.torso(1.045 + (rows - i) * 0.004, y0, y1), scale)
      }
      part(spine, band(sx * 0.6, sx * 0.62, 0.016, 10), m.gold, { p: [0, 0.4, 0], s: [1, 1, 0.8] })
      ctx.coverTorso(0.4)
      sleeve(rig.armL.root, dims.upper, UP, m.cloth, 1.14, 0.06)
      sleeve(rig.armL.mid, dims.fore, FO, m.cloth, 1.12, 0.03, 0, 0.62)
      bracer(ctx, rig.armL)
      bracer(ctx, rig.armR, m.metal)
      pauldron(ctx, rig.armL, -1, scale, 0.85)
      part(hips, ctx.pelvis(1.06, 0.05), m.cloth)
      belt(ctx, m.leather, 0.05, m.gold)
      // 开衩长下摆：腰后两片，到膝盖下
      const coat = joint(hips, 'cape', [0, 0.05, -dims.waistX * 0.9])
      for (const s of [-1, 1]) {
        part(coat, new THREE.BoxGeometry(0.13 * B, 0.62, 0.018), m.cloth, {
          p: [s * 0.075 * B, -0.31, -0.02],
          r: [0.08, 0, s * 0.08],
        })
        part(coat, new THREE.BoxGeometry(0.135 * B, 0.024, 0.024), m.gold, {
          p: [s * 0.075 * B + s * 0.05, -0.61, -0.07],
          r: [0.08, 0, s * 0.08],
        })
      }
      for (const leg of [rig.legL, rig.legR]) {
        sleeve(leg.root, dims.thigh, TH, m.cloth, 1.1, 0.06)
        sleeve(leg.mid, dims.shin, SH, m.leather, 1.16, 0.03, 0, 1)
      }
      patches(ctx, [{ parent: rig.legR.root, p: [0, -0.12, 0.09 * B] }])
      break
    }
    case 'pugil': {
      // 赤膊（腹肌、胸肌下缘用排线画）；阵营色短裤 + 腰后长布条；前臂缠皮；脖子更粗
      part(hips, ctx.pelvis(1.08, 0.07), m.cloth)
      belt(ctx, m.leather, 0.06, tier >= 1 ? m.gold : undefined)
      tails(ctx, 0.58)
      part(spine, cyl(0.06 * B, 0.08 * B, 0.13), m.skin, { p: [0, 0.54, -0.01] })
      for (const arm of [rig.armL, rig.armR]) {
        for (let i = 0; i < 4; i++) {
          part(arm.mid, band(0.058 * B, 0.056 * B, 0.045, 7), i % 2 ? m.leatherLight : m.leather, {
            p: [0, -0.03 - i * 0.045, 0],
            r: [i % 2 ? 0.18 : -0.18, 0, 0],
          })
        }
      }
      if (tier >= 2) pauldron(ctx, rig.armL, -1, m.metal, 0.8)
      patches(ctx, [{ parent: hips, p: [-0.08 * B, -0.1, 0.115 * B] }])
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

/** 半盔：只扣住头顶一块、往后仰，前额的刘海、两鬓和后脑的头发都露在外面；下沿一道金边 */
function halfHelm(ctx: KitCtx, head: THREE.Object3D, mat: THREE.Material) {
  const r = R * 1.12
  part(head, cap(r, 0.3, 10), mat, {
    p: [0, CY + 0.07, -0.03],
    r: [-0.45, 0, 0],
    s: [0.95, 1.15, 1.05],
  })
  part(head, new THREE.TorusGeometry(r * 0.78, 0.008, 3, 12), ctx.m.gold, {
    p: [0, CY + 0.1, -0.005],
    r: [Math.PI / 2 - 0.45, 0, 0],
    s: [1.2, 1.32, 1],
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

/**
 * 面罩盔（鱼盔、色雷斯盔）：一整件 —— 盔体包住后脑和两颊，正面只在眼睛那一条开网格，
 * 下面是连着盔体的护颊一直包到下巴。帽檐后宽前窄、往后下斜。
 */
function visorHelmet(ctx: KitCtx, head: THREE.Object3D, brimW: number) {
  const { m } = ctx
  // 盔体：比半球多包一截，一直盖到下颌
  part(head, cap(R * 1.2, 0.64, 10), m.metal, { p: [0, CY + 0.02, -0.004], s: [1, 1.12, 1.08] })
  // 眼睛那一条：深色底 + 金属横竖条，嵌在盔面上
  const rr = R * 1.32
  part(head, curvedBoard(rr, 1.5, 0.07, 0.006, 6), m.dark, { p: [0, CY + 0.012, rr - 0.004] })
  for (let i = -2; i <= 2; i++) {
    const a = i * 0.28
    part(head, new THREE.BoxGeometry(0.01, 0.075, 0.012), m.metal, {
      p: [Math.sin(a) * (rr + 0.004), CY + 0.012, Math.cos(a) * (rr + 0.004) - 0.004],
      r: [0, a, 0],
    })
  }
  part(head, curvedBoard(rr + 0.002, 1.5, 0.01, 0.01, 6), m.metal, {
    p: [0, CY + 0.012, rr - 0.002],
  })
  // 护颊：从网格下沿包到下巴，和盔体连成一件
  part(head, curvedBoard(R * 1.22, 2.6, 0.1, 0.014, 8), m.metal, {
    p: [0, CY - 0.07, R * 1.22 - 0.012],
    r: [-0.12, 0, 0],
  })
  // 帽檐：前沿刚过面罩，后面宽，往后下斜
  part(head, cyl(R * brimW, R * brimW, 0.016, 12), m.metal, {
    p: [0, CY + 0.06, -0.045],
    r: [-0.12, 0, 0],
    s: [1.0, 1, 1.12],
  })
}

export function buildHelmet(head: THREE.Group, ctx: KitCtx): void {
  const { m, tier } = ctx
  const big = tier >= 2 ? 1.25 : 1
  switch (ctx.gear) {
    case 'murmillo': {
      visorHelmet(ctx, head, 1.75)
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
      visorHelmet(ctx, head, 1.55)
      helmetBands(ctx, head)
      // 鹰首盔冠：从后脑升起、高高向前探的弯脖子 + 鹰头 + 下钩的尖喙
      const g = big
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, CY + 0.13, -0.11),
        new THREE.Vector3(0, CY + 0.28 * g, -0.1),
        new THREE.Vector3(0, CY + 0.38 * g, 0.0),
        new THREE.Vector3(0, CY + 0.36 * g, 0.12),
      ])
      part(head, new THREE.TubeGeometry(curve, 6, 0.036 * g, 5), m.metal)
      const tip = curve.getPointAt(1)
      part(head, new THREE.SphereGeometry(0.06 * g, 6, 4), m.metal, {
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
      halfHelm(ctx, head, m.metal)
      // 两侧插的羽毛（阵营色）：短、弯，向外、向后各倾 30°
      for (const s of [-1, 1]) {
        const f = joint(head, 'feather', [s * R * 0.95, CY + 0.12, -0.04])
        f.rotation.set(-0.52, 0, -s * 0.52)
        mane(
          f,
          [
            [0, 0.0, 0],
            [s * 0.012, 0.06 * big, -0.01],
            [s * 0.035, 0.11 * big, -0.035],
          ],
          m.cloth,
          { count: 3, r: 0.032, width: 0.55, taper: 0.4 },
        )
        part(f, cyl(0.014, 0.018, 0.04, 5), m.metal)
      }
      // 中间短冠
      const crest = joint(head, 'crest', [0, CY + 0.19, -0.04])
      mane(
        crest,
        [
          [0, 0.0, 0.07],
          [0, 0.04, 0.0],
          [0, 0.0, -0.1],
        ],
        m.trim,
        { count: 4, r: 0.03, width: 0.7, taper: 0.4 },
      )
      break
    }
    case 'archer': {
      // 东方式尖顶半盔：扣在头顶往后仰，尖顶高高竖起；后面垂一片护颈布
      halfHelm(ctx, head, m.metal)
      part(head, new THREE.ConeGeometry(0.075, 0.22 * big, 8), m.metal, {
        p: [0, CY + 0.25 + 0.06 * big, -0.07],
        r: [-0.35, 0, 0],
      })
      part(head, new THREE.SphereGeometry(0.02, 5, 4), tier >= 2 ? m.trim : m.gold, {
        p: [0, CY + 0.34 + 0.13 * big, -0.115 - 0.04 * big],
      })
      const rr = R * 1.15
      part(head, curvedBoard(rr, 2.6, 0.13, 0.01, 8), m.cloth, {
        p: [0, CY - 0.03, -rr - 0.01],
        r: [0.15, Math.PI, 0],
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
          // 短而往前弯的牛角（原来的一对太大，像月牙）
          const c = new THREE.QuadraticBezierCurve3(
            new THREE.Vector3(s * 0.1, CY + 0.1, 0),
            new THREE.Vector3(s * 0.17, CY + 0.13, 0.03),
            new THREE.Vector3(s * 0.17, CY + 0.19, 0.11),
          )
          part(head, new THREE.TubeGeometry(c, 6, 0.024, 6), m.bone)
          const tip = c.getPoint(1)
          const dir = c.getTangent(1)
          const cone = part(head, new THREE.ConeGeometry(0.024, 0.06, 6), m.bone, {
            p: [tip.x + dir.x * 0.03, tip.y + dir.y * 0.03, tip.z + dir.z * 0.03],
          })
          cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
        }
      }
      break
    }
    case 'pugil':
      break
  }
}
