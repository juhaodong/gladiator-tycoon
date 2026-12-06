// 七种武器的模型。同样是代码拼的低多边形。
//
// 约定：武器自身的 +Y 是「刃 / 枪尖」方向，原点是握把中心。
// 挂到手上时绕 X 转 90°，手臂自然下垂时刃朝前（+Z）。
// 盾挂在左前臂，弓握在左手，其余都在右手。
// 材质沿用流派装备那一套（kit.ts）：刃口永远是铁，护手、盾边、钉子跟稀有度走。

import * as THREE from 'three'

import type { WeaponType } from '../../data/weapons'
import type { KitCtx } from './kit'
import { band, curvedBoard, cyl, part } from './parts'
import type { Rig } from './rig'

type M = KitCtx['m']

/** 一把直剑：刃长 bladeLen，握把 gripLen。原点在握把中间。 */
function sword(m: M, bladeLen: number, gripLen: number, guardW: number, w: number): THREE.Group {
  const g = new THREE.Group()
  const y0 = gripLen / 2 + 0.02
  part(g, new THREE.BoxGeometry(w, bladeLen, 0.016), m.iron, { p: [0, y0 + bladeLen / 2, 0] })
  // 剑脊：一道细线，让刃面有个转折
  part(g, new THREE.BoxGeometry(w * 0.18, bladeLen * 0.9, 0.022), m.iron, {
    p: [0, y0 + bladeLen * 0.47, 0],
  })
  const tip = part(g, new THREE.ConeGeometry(w * 0.72, w * 1.8, 4), m.iron, {
    p: [0, y0 + bladeLen + w * 0.9, 0],
    r: [0, Math.PI / 4, 0],
  })
  tip.scale.set(1, 1, 0.26)
  part(g, new THREE.BoxGeometry(guardW, 0.035, 0.05), m.metal, { p: [0, gripLen / 2 + 0.005, 0] })
  part(g, new THREE.CylinderGeometry(0.02, 0.022, gripLen, 6), m.leather)
  part(g, new THREE.IcosahedronGeometry(0.034, 0), m.metal, { p: [0, -gripLen / 2 - 0.02, 0] })
  tipAt(g, [0, y0 + bladeLen + w * 1.6, 0])
  return g
}

/** 刃尖 / 枪尖的位置记号（刀光拖尾从握把画到这里） */
function tipAt(g: THREE.Object3D, p: [number, number, number]): void {
  const t = new THREE.Group()
  t.name = 'tip'
  t.position.set(...p)
  g.add(t)
}

/** 色雷斯弯刀（sica）：刃往前弯成一道钩，刃口亮 */
function sica(m: M): THREE.Group {
  const g = new THREE.Group()
  const shape = new THREE.Shape()
  // 刃的轮廓：脊在 -X 侧，刃口在 +X 侧，往 +X 弯
  shape.moveTo(-0.022, 0)
  shape.quadraticCurveTo(-0.03, 0.3, 0.1, 0.5)
  shape.lineTo(0.06, 0.44)
  shape.quadraticCurveTo(0.03, 0.26, 0.026, 0)
  shape.lineTo(-0.022, 0)
  const blade = new THREE.ExtrudeGeometry(shape, {
    depth: 0.014,
    bevelEnabled: false,
    curveSegments: 6,
  })
  blade.translate(0, 0, -0.007)
  part(g, blade, m.iron, { p: [0, 0.075, 0] })
  part(g, new THREE.BoxGeometry(0.1, 0.03, 0.05), m.metal, { p: [0, 0.065, 0] })
  part(g, new THREE.CylinderGeometry(0.02, 0.022, 0.1, 6), m.leather)
  part(g, new THREE.IcosahedronGeometry(0.03, 0), m.metal, { p: [0, -0.07, 0] })
  tipAt(g, [0.1, 0.575, 0])
  return g
}

/** 一根杆子 + 金属头。butt 是握点到尾端的长度。 */
function pole(m: M, len: number, butt: number, r: number, headLen: number): THREE.Group {
  const g = new THREE.Group()
  part(g, new THREE.CylinderGeometry(r, r * 1.1, len, 6), m.wood, { p: [0, len / 2 - butt, 0] })
  const head = part(g, new THREE.ConeGeometry(r * 2.6, headLen, 4), m.iron, {
    p: [0, len - butt + headLen / 2, 0],
    r: [0, Math.PI / 4, 0],
  })
  head.scale.set(1, 1, 0.5)
  part(g, new THREE.CylinderGeometry(r * 1.5, r * 1.5, 0.05, 6), m.metal, {
    p: [0, len - butt - 0.01, 0],
  })
  part(g, new THREE.CylinderGeometry(r * 1.3, r * 1.1, 0.06, 6), m.metal, { p: [0, -butt, 0] })
  tipAt(g, [0, len - butt + headLen, 0])
  return g
}

/**
 * 罗马大方盾（scutum）：一块有厚度、明显弯曲的板（侧面看得出弧度），
 * 阵营色盾面 + 文化色横条 + 金属包边 + 中心盾凸。半人高。
 */
function scutum(ctx: KitCtx): THREE.Group {
  const { m } = ctx
  const g = new THREE.Group()
  const R = 0.36
  const arc = 1.7
  const h = 1.02
  part(g, curvedBoard(R, arc, h, 0.03, 10), m.cloth)
  part(g, curvedBoard(R + 0.03, arc * 0.98, 0.1, 0.006, 10), m.trim)
  // 包边：上下两条 + 左右两条竖边
  for (const y of [-h / 2, h / 2]) {
    part(g, curvedBoard(R - 0.004, arc + 0.02, 0.035, 0.04, 10), m.metal, { p: [0, y, 0] })
  }
  for (const s of [-1, 1]) {
    const a = (s * arc) / 2
    part(g, new THREE.BoxGeometry(0.03, h, 0.045), m.metal, {
      p: [Math.sin(a) * (R + 0.015), 0, Math.cos(a) * (R + 0.015) - R],
      r: [0, a, 0],
    })
  }
  // 盾凸 + 一道竖脊（spina）
  part(g, new THREE.SphereGeometry(0.1, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2), m.metal, {
    p: [0, 0, 0.025],
    r: [Math.PI / 2, 0, 0],
    s: [1, 0.7, 1],
  })
  part(g, new THREE.BoxGeometry(0.035, h * 0.8, 0.02), m.metal, { p: [0, 0, 0.035] })
  if (ctx.tier >= 2) {
    // 天才以上：盾面上一对金属翼纹
    for (const s of [-1, 1]) {
      part(g, new THREE.BoxGeometry(0.17, 0.03, 0.012), ctx.m.glow ?? m.metal, {
        p: [s * 0.13, 0.22, 0.012 - (s * s * 0.13 * 0.13) / (2 * R)],
        r: [0, s * 0.18, s * 0.45],
      })
    }
  }
  return g
}

/** 反曲弓：弓臂中段往前鼓，两头的弓梢往回翻；弓弦可见 */
function recurveBow(m: M): THREE.Group {
  const g = new THREE.Group()
  const L = 0.6
  for (const s of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.06, 0),
      new THREE.Vector3(0, -0.12, s * L * 0.45),
      new THREE.Vector3(0, -0.06, s * L * 0.85),
      new THREE.Vector3(0, 0.05, s * L),
    ])
    part(g, new THREE.TubeGeometry(curve, 8, 0.02, 5), m.wood)
    // 弓梢包角
    part(g, new THREE.ConeGeometry(0.022, 0.07, 5), m.metal, {
      p: [0, 0.07, s * L],
      r: [0, 0, 0],
    })
  }
  // 弓弦：连着两头的弓梢
  part(g, new THREE.CylinderGeometry(0.006, 0.006, L * 2, 4), m.linen, {
    p: [0, 0.05, 0],
    r: [Math.PI / 2, 0, 0],
  })
  // 握把
  part(g, new THREE.CylinderGeometry(0.03, 0.03, 0.12, 6), m.leather, {
    p: [0, -0.06, 0],
    r: [Math.PI / 2, 0, 0],
  })
  return g
}

/** 挂在腰上的箭囊：一筒箭，箭羽是阵营色 */
function hipQuiver(m: M): THREE.Group {
  const g = new THREE.Group()
  part(g, cyl(0.06, 0.05, 0.42, 8), m.leather)
  part(g, cyl(0.064, 0.064, 0.03, 8), m.metal, { p: [0, 0.2, 0] })
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.022
    part(g, new THREE.CylinderGeometry(0.006, 0.006, 0.2, 3), m.wood, { p: [x, 0.28, 0] })
    part(g, new THREE.BoxGeometry(0.005, 0.08, 0.035), m.cloth, { p: [x, 0.36, 0] })
  }
  return g
}

/** 背在身后的一捆三支投枪：枪尖高出头顶一截，剪影里一眼就是「背着枪」 */
function javelinBundle(m: M): THREE.Group {
  const g = new THREE.Group()
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.05
    const tilt = (i - 1) * 0.16
    const j = new THREE.Group()
    j.position.set(x, 0, 0)
    j.rotation.z = tilt
    g.add(j)
    part(j, new THREE.CylinderGeometry(0.014, 0.014, 1.5, 5), m.wood, { p: [0, 0.4, 0] })
    part(j, new THREE.ConeGeometry(0.03, 0.14, 4), m.iron, { p: [0, 1.21, 0] })
    // 飘带
    part(j, new THREE.BoxGeometry(0.035, 0.06, 0.008), m.cloth, { p: [0.02, 1.08, 0] })
  }
  // 捆绳
  for (const y of [0.0, 0.45]) {
    part(g, new THREE.BoxGeometry(0.16, 0.035, 0.05), m.leather, { p: [0, y, 0] })
  }
  return g
}

/** 拳套（caestus）：头那么大的一团缠皮，指节一圈金属箍和铜钉 */
function caestus(ctx: KitCtx, hand: THREE.Object3D, side: number) {
  const { m } = ctx
  part(hand, new THREE.SphereGeometry(0.15, 10, 7), m.leather, {
    p: [0, -0.12, 0.01],
    s: [0.95, 1.12, 0.95],
  })
  // 缠皮的几道棱
  for (let i = 0; i < 3; i++) {
    part(hand, band(0.146, 0.146, 0.026, 10), m.leatherLight, {
      p: [0, -0.05 - i * 0.06, 0.01],
      r: [0.15 * (i % 2 ? 1 : -1), 0, 0],
      s: [0.98, 1, 0.98],
    })
  }
  // 指节箍：横在拳面前下方
  part(hand, new THREE.CylinderGeometry(0.09, 0.09, 0.25, 10), m.metal, {
    p: [0, -0.21, 0.04],
    r: [0, 0, Math.PI / 2],
    s: [1, 1, 0.9],
  })
  // 铜钉
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.056
    part(hand, new THREE.ConeGeometry(0.026, 0.07, 5), m.metal, {
      p: [x, -0.25, 0.11],
      r: [Math.PI / 2 + 0.5, 0, 0],
    })
  }
  // 拇指一块鼓包
  part(hand, new THREE.SphereGeometry(0.055, 8, 6), m.leather, {
    p: [-side * 0.11, -0.1, 0.07],
  })
  // 腕口
  part(hand, cyl(0.1, 0.11, 0.06, 10), m.metal, { p: [0, 0.0, 0] })
  tipAt(hand, [0, -0.24, 0.05])
}

/**
 * 挂到右手。tilt 是握法：
 *   π/2  刃与前臂垂直（正手握剑 —— 前臂平端时剑竖起来）
 *   π    刃顺着前臂往前（端枪）
 */
function inRightHand(rig: Rig, obj: THREE.Object3D, tilt = Math.PI / 2): void {
  obj.name = 'weapon'
  obj.position.set(0, -0.07, 0.0)
  obj.rotation.set(tilt, 0, 0)
  rig.armR.end.add(obj)
  rig.held = obj
}

export function buildWeapon(rig: Rig, type: WeaponType, ctx: KitCtx): void {
  const m = ctx.m
  buildWeaponParts(rig, type, ctx, m)
  // 刀光拖尾跟着右手那件的尖走（拳斗士是右拳）
  rig.tip = (rig.armR.end.getObjectByName('tip') ?? undefined) as THREE.Object3D | undefined
}

function buildWeaponParts(rig: Rig, type: WeaponType, ctx: KitCtx, m: M): void {
  switch (type) {
    case 'BareHand':
      caestus(ctx, rig.armL.end, -1)
      caestus(ctx, rig.armR.end, 1)
      break
    case 'Single':
      inRightHand(rig, sica(m), Math.PI * 0.72)
      break
    case 'Double':
      // 比人还宽的大剑
      inRightHand(rig, sword(m, 1.15, 0.28, 0.32, 0.085), Math.PI * 0.62)
      break
    case 'Shield': {
      inRightHand(rig, sword(m, 0.44, 0.1, 0.11, 0.06), Math.PI * 0.78)
      const s = scutum(ctx)
      s.name = 'shield'
      // 盾的握把横在盾凸后面，前臂就是盾面的法线
      s.rotation.set(Math.PI / 2, 0, 0)
      s.position.set(0.0, -0.36, 0.0)
      rig.armL.mid.add(s)
      break
    }
    case 'Long':
      inRightHand(rig, pole(m, 2.4, 0.8, 0.021, 0.26), Math.PI * 0.97)
      break
    case 'Spire': {
      // 手里一支，背后一捆三支
      inRightHand(rig, pole(m, 1.4, 0.55, 0.016, 0.14), 0.1)
      const q = javelinBundle(m)
      q.position.set(0.04, 0.1, -0.2)
      q.rotation.set(0.12, 0, -0.32)
      rig.spine.add(q)
      break
    }
    case 'Arrow': {
      const b = recurveBow(m)
      b.name = 'weapon'
      b.position.set(0, -0.07, 0)
      rig.armL.end.add(b)
      rig.held = b
      // 箭囊斜挂在右胯
      const q = hipQuiver(m)
      q.position.set(0.22 * ctx.dims.B, -0.1, -0.06)
      q.rotation.set(-0.35, 0, -0.25)
      rig.hips.add(q)
      break
    }
  }
}
