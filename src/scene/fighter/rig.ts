// 斗士的 3D 模型 —— 全部用代码拼出来，没有任何外部模型文件。
//
// 做法：一套关节层级（Group），每个关节上挂几块低多边形零件。
// 关节只管转，零件只管长相；动画（pose.ts）只改关节的 rotation，从不碰零件。
//
//   root            脚底在 y=0，面朝 +Z
//   └ body          整个人倒地 / 后仰时绕脚底转
//     └ hips        骨盆，y≈0.92
//       ├ legL/R    髋 → 膝
//       └ spine     腰 → 胸
//         ├ head
//         └ armL/R  肩 → 肘 → 手（hand 上挂武器）
//
// 风格：低多边形 + flatShading，颜色用顶点外的材质色，不贴图。
// 每个斗士自己一份材质 —— 受击泛红、死后淡出只影响他一个人。

import * as THREE from 'three'

import type { WeaponType } from '../../data/weapons'
import { PALETTE } from '../palette'
import type { FighterLook } from './look'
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
  /** 该斗士独占的全部材质 —— 受击泛红、淡出时一起改 */
  materials: THREE.MeshStandardMaterial[]
  /** 腿长（髋到脚底），pose 用它算蹲下时骨盆该降多少 */
  legLength: number
  hipsY: number
  /** 手里拿着的那件（投枪出手后要藏起来）；徒手为空 */
  held?: THREE.Object3D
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
}

/** 材质工厂：同一个斗士同色共用一份 */
class Mats {
  private cache = new Map<string, THREE.MeshStandardMaterial>()
  readonly all: THREE.MeshStandardMaterial[] = []

  get(color: string, kind: 'matte' | 'metal' | 'cloth' = 'matte'): THREE.MeshStandardMaterial {
    const key = `${color}|${kind}`
    let m = this.cache.get(key)
    if (!m) {
      m = new THREE.MeshStandardMaterial({
        color,
        flatShading: true,
        roughness: kind === 'metal' ? 0.38 : kind === 'cloth' ? 0.95 : 0.8,
        metalness: kind === 'metal' ? 0.65 : 0,
        side: kind === 'cloth' ? THREE.DoubleSide : THREE.FrontSide,
      })
      this.cache.set(key, m)
      this.all.push(m)
    }
    return m
  }
}

interface Place {
  p?: [number, number, number]
  r?: [number, number, number]
  s?: [number, number, number]
}

function part(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  { p, r, s }: Place = {},
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat)
  if (p) m.position.set(...p)
  if (r) m.rotation.set(...r)
  if (s) m.scale.set(...s)
  m.castShadow = true
  m.receiveShadow = true
  parent.add(m)
  return m
}

function joint(parent: THREE.Object3D, name: string, p: [number, number, number]): THREE.Group {
  const g = new THREE.Group()
  g.name = name
  g.position.set(...p)
  parent.add(g)
  return g
}

/** 低多边形圆柱：上下半径不同，默认 6 棱 */
const cyl = (rt: number, rb: number, h: number, seg = 6) =>
  new THREE.CylinderGeometry(rt, rb, h, seg, 1)

/** 半球帽：发型、头盔共用 */
const cap = (r: number, cover = 0.5, seg = 8) =>
  new THREE.SphereGeometry(r, seg, 5, 0, Math.PI * 2, 0, Math.PI * cover)

function mix(a: string, b: string, t: number): string {
  return '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()
}

export function buildRig(look: FighterLook, weapon: WeaponType): Rig {
  const mats = new Mats()
  const skin = mats.get(look.skin)
  const skinShade = mats.get(mix(look.skin, '#3a2412', 0.18))
  const hair = mats.get(look.hair)
  const cloth = mats.get(look.cloth, 'cloth')
  const leather = mats.get(PALETTE.leather)
  const bronze = mats.get(PALETTE.bronze, 'metal')
  const iron = mats.get(PALETTE.iron, 'metal')
  const accent = mats.get(look.accent)
  const dark = mats.get(PALETTE.ink)

  const B = look.bulk
  const F = look.female
  // 英雄比例：宽肩、窄腰、大头、粗手大脚 —— 远景里一眼看出是个能打的
  const shoulderW = (F ? 0.215 : 0.27) * (0.9 + 0.1 * B)
  const hipW = F ? 0.105 : 0.1

  const root = new THREE.Group()
  root.name = 'fighter'
  root.scale.setScalar(look.height)
  const body = joint(root, 'body', [0, 0, 0])

  const thighLen = 0.44
  const shinLen = 0.42
  const footH = 0.06
  const legLength = thighLen + shinLen + footH
  const hipsY = legLength
  const hips = joint(body, 'hips', [0, hipsY, 0])

  // ── 骨盆：腰布 + 腰带 ─────────────────────
  part(hips, cyl(0.15 * B, (F ? 0.19 : 0.17) * B, 0.16, 8), cloth, {
    p: [0, -0.04, 0],
    s: [1, 1, 0.72],
  })
  // 前垂的一片布（subligaculum 的前襟）
  part(hips, new THREE.BoxGeometry(0.16 * B, 0.2, 0.02), cloth, { p: [0, -0.16, 0.115 * B] })
  part(
    hips,
    cyl(0.158 * B, 0.158 * B, 0.05, 8),
    look.armor >= 1 ? leather : mats.get(PALETTE.leatherLight),
    {
      p: [0, 0.05, 0],
      s: [1, 1, 0.74],
    },
  )
  // 腰带扣：稀有度颜色
  part(hips, new THREE.BoxGeometry(0.05, 0.04, 0.02), look.armor >= 2 ? bronze : accent, {
    p: [0, 0.05, 0.12 * B],
  })

  // ── 腿 ─────────────────────────────
  const legs = ([-1, 1] as const).map((side) => {
    const hip = joint(hips, side < 0 ? 'hipL' : 'hipR', [side * hipW, -0.04, 0])
    part(hip, cyl(0.092 * B, 0.064 * B, thighLen, 7), skin, { p: [0, -thighLen / 2, 0] })
    const knee = joint(hip, side < 0 ? 'kneeL' : 'kneeR', [0, -thighLen, 0])
    part(knee, cyl(0.064 * B, 0.044 * B, shinLen, 7), skin, { p: [0, -shinLen / 2, 0] })
    // 小腿肚
    part(knee, new THREE.IcosahedronGeometry(0.06 * B, 0), skin, {
      p: [0, -0.12, -0.012],
      s: [1, 1.6, 1],
    })
    // 膝盖：补上大腿和小腿之间的缝
    part(knee, new THREE.IcosahedronGeometry(0.058 * B, 0), skin)
    // 护胫：二档以上青铜，一档皮绑腿，只绑一条腿（左腿在前，罗马式）
    if (look.armor >= 2 || (look.armor === 1 && side < 0)) {
      part(knee, cyl(0.068 * B, 0.054 * B, shinLen * 0.62, 7), look.armor >= 2 ? bronze : leather, {
        p: [0, -shinLen * 0.42, 0.006],
      })
    }
    const foot = joint(knee, side < 0 ? 'footL' : 'footR', [0, -shinLen, 0])
    // 凉鞋
    part(foot, new THREE.BoxGeometry(0.1, footH, 0.23), leather, { p: [0, -footH / 2, 0.05] })
    part(foot, cyl(0.046, 0.05, 0.04), mats.get(PALETTE.leatherLight), { p: [0, 0.01, 0] })
    return { root: hip, mid: knee, end: foot }
  })

  // ── 躯干 ─────────────────────────────
  const spine = joint(hips, 'spine', [0, 0.08, 0])
  part(spine, cyl(0.15 * B, 0.135 * B, 0.2, 7), skin, { p: [0, 0.09, 0], s: [1, 1, 0.72] })
  const chestTop = shoulderW * 0.92
  part(spine, cyl(chestTop * B * 1.08, 0.15 * B, 0.3, 7), skin, {
    p: [0, 0.33, 0],
    s: [1, 1, 0.66],
  })
  if (F) {
    // 胸带
    part(spine, cyl(0.168 * B, 0.165 * B, 0.1, 7), cloth, { p: [0, 0.36, 0], s: [1, 1, 0.72] })
  }
  // 斜方肌：脖子到肩膀的那道坡，不再是一根杆子插在箱子上
  part(spine, cyl(0.07 * B, chestTop * B * 0.95, 0.1, 7), skin, {
    p: [0, 0.51, -0.01],
    s: [1, 1, 0.6],
  })

  if (look.armor === 1) {
    // 一条斜挎的皮带
    part(spine, new THREE.BoxGeometry(0.05, 0.46, 0.21 * B), leather, {
      p: [0, 0.3, 0],
      r: [0, 0, 0.62],
    })
  }
  if (look.armor >= 3) {
    // 整副胸甲：比胸口略大一圈的青铜壳 + 一条肌肉线
    part(spine, cyl(chestTop * B * 1.03, 0.165 * B, 0.36, 7), bronze, {
      p: [0, 0.3, 0],
      s: [1, 1, 0.72],
    })
    part(spine, new THREE.BoxGeometry(0.012, 0.22, 0.02), mats.get(PALETTE.bronzeDark, 'metal'), {
      p: [0, 0.3, 0.122 * B],
    })
    // 披风：挂在肩后，往下垂
    const cape = joint(spine, 'cape', [0, 0.47, -0.1 * B])
    part(cape, new THREE.PlaneGeometry(shoulderW * 2.1, 0.95, 1, 3), cloth, {
      p: [0, -0.46, -0.02],
      r: [0.08, 0, 0],
    })
  }

  // ── 头 ─────────────────────────────
  part(spine, cyl(0.058 * B, 0.066 * B, 0.1), skin, { p: [0, 0.56, 0] })
  const head = joint(spine, 'head', [0, 0.6, 0])
  // 头放大一圈：低多边形小人头大才有表情、才认得出是谁
  const skull = joint(head, 'skull', [0, 0, 0])
  skull.scale.setScalar(1.17)
  buildHead(skull, look, mats, { skin, skinShade, hair, cloth, bronze, iron, accent, dark })

  // ── 手臂 ────────────────────────────
  const upperLen = 0.29
  const foreLen = 0.27
  const arms = ([-1, 1] as const).map((side) => {
    const sh = joint(spine, side < 0 ? 'shoulderL' : 'shoulderR', [side * shoulderW * B, 0.46, 0])
    part(sh, new THREE.IcosahedronGeometry(0.078 * B, 0), skin, {
      p: [0, -0.02, 0],
      s: [1, 1.15, 1],
    })
    part(sh, cyl(0.068 * B, 0.054 * B, upperLen, 7), skin, { p: [0, -upperLen / 2, 0] })
    const el = joint(sh, side < 0 ? 'elbowL' : 'elbowR', [0, -upperLen, 0])
    part(el, cyl(0.058 * B, 0.042 * B, foreLen, 7), skin, { p: [0, -foreLen / 2, 0] })
    part(el, new THREE.IcosahedronGeometry(0.05 * B, 0), skin)
    // 右臂护臂（manica）：二档以上，分节的金属环
    if (side > 0 && look.armor >= 2) {
      for (let i = 0; i < 4; i++) {
        part(sh, cyl(0.068 * B, 0.064 * B, 0.06, 7), iron, { p: [0, -0.05 - i * 0.062, 0] })
      }
      part(el, cyl(0.058 * B, 0.05 * B, foreLen * 0.7, 7), iron, { p: [0, -foreLen * 0.4, 0] })
    } else if (look.armor >= 1) {
      // 皮护腕
      part(el, cyl(0.054 * B, 0.048 * B, 0.1, 7), leather, { p: [0, -foreLen * 0.75, 0] })
    }
    const hand = joint(el, side < 0 ? 'handL' : 'handR', [0, -foreLen, 0])
    part(hand, new THREE.BoxGeometry(0.08, 0.1, 0.075), skin, { p: [0, -0.045, 0] })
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
    materials: mats.all,
    legLength,
    hipsY,
    tint: { flash: 0, fade: 0 },
    phase: look.phase,
    energy: look.energy,
    springs: [],
  }
  head.traverse((o) => {
    if (o.name === 'crest') rig.springs.push({ node: o, rest: 0, gain: 0.6, angle: 0, vel: 0 })
    if (o.name === 'hair') rig.springs.push({ node: o, rest: 0, gain: 0.6, angle: 0, vel: 0 })
  })
  const cape = spine.getObjectByName('cape')
  if (cape) rig.springs.push({ node: cape, rest: 0, gain: 0.5, angle: 0, vel: 0 })

  buildWeapon(rig, weapon, {
    cloth,
    bronze,
    iron,
    leather,
    wood: mats.get(PALETTE.wood),
    dark,
    accent,
    mats: (c, k) => mats.get(c, k),
  })
  return rig
}

interface HeadMats {
  skin: THREE.Material
  skinShade: THREE.Material
  hair: THREE.Material
  cloth: THREE.Material
  bronze: THREE.Material
  iron: THREE.Material
  accent: THREE.Material
  dark: THREE.Material
}

function buildHead(head: THREE.Group, look: FighterLook, mats: Mats, m: HeadMats): void {
  const R = 0.12
  const cy = 0.1
  // 头：二十面体，下巴略收
  part(head, new THREE.IcosahedronGeometry(R, 1), m.skin, {
    p: [0, cy, 0],
    s: [look.female ? 0.92 : 0.97, 1.13, 1.02],
  })
  // 鼻子、眼睛、耳朵 —— 小到只剩一个暗示，远景里能看出"脸朝哪边"就够了
  part(head, new THREE.BoxGeometry(0.03, 0.05, 0.04), m.skin, { p: [0, cy - 0.005, R * 0.98] })
  for (const sx of [-1, 1]) {
    part(head, new THREE.BoxGeometry(0.018, 0.009, 0.01), m.dark, {
      p: [sx * 0.038, cy + 0.022, R * 1.0],
    })
    part(head, new THREE.BoxGeometry(0.02, 0.045, 0.03), m.skin, { p: [sx * R * 0.97, cy, 0] })
  }
  if (look.scar) {
    part(head, new THREE.BoxGeometry(0.008, 0.06, 0.008), mats.get('#7a2a20'), {
      p: [0.05, cy + 0.01, R * 0.88],
      r: [0, 0, 0.35],
    })
  }

  // 胡子
  if (look.beard === 'stubble') {
    part(head, cap(R * 1.01, 0.45, 8), m.skinShade, {
      p: [0, cy - 0.005, 0.004],
      r: [Math.PI, 0, 0],
    })
  } else if (look.beard === 'goatee') {
    part(head, new THREE.ConeGeometry(0.03, 0.07, 5), m.hair, {
      p: [0, cy - 0.12, R * 0.62],
      r: [Math.PI - 0.3, 0, 0],
    })
  } else if (look.beard === 'full') {
    part(head, cap(R * 1.06, 0.42, 8), m.hair, {
      p: [0, cy - 0.02, 0.012],
      r: [Math.PI, 0, 0],
      s: [1, 1.25, 1],
    })
  }

  const helmet = ['roman', 'crested', 'horned', 'mask'].includes(look.headgear)
  const hood = look.headgear === 'hood'
  const turban = look.headgear === 'turban'

  // 头发：被头盔 / 兜帽 / 头巾盖住的部分不画，长发辫子还是从后面露出来
  if (!helmet && !hood && !turban && look.hairStyle !== 'bald') {
    if (look.hairStyle === 'mohawk') {
      part(head, new THREE.BoxGeometry(0.035, 0.07, 0.24), m.hair, { p: [0, cy + 0.11, -0.01] })
    } else {
      // 发帽的缩放跟头一致（头是拉长的二十面体），否则头皮会从头发里戳出来
      part(head, cap(R * 1.09, 0.5, 9), m.hair, {
        p: [0, cy + 0.012, -0.012],
        r: [-0.25, 0, 0],
        s: [1.0, 1.16, 1.06],
      })
    }
  }
  // 长发、辫子挂在后脑一个枢轴上，跑动、挨打时会甩
  if (look.hairStyle === 'long' || look.hairStyle === 'braids') {
    const pivot = joint(head, 'hair', [0, cy + 0.04, -0.08])
    if (look.hairStyle === 'long') {
      part(pivot, new THREE.BoxGeometry(0.2, 0.28, 0.05), m.hair, { p: [0, -0.13, -0.01] })
    } else {
      for (const sx of [-1, 1]) {
        part(pivot, cyl(0.024, 0.016, 0.32, 5), m.hair, { p: [sx * 0.08, -0.2, 0.02] })
      }
    }
  } else if (look.hairStyle === 'bun' && !helmet && !hood) {
    part(head, new THREE.IcosahedronGeometry(0.05, 0), m.hair, { p: [0, cy + 0.08, -0.1] })
  }

  // 头饰
  switch (look.headgear) {
    case 'roman':
    case 'crested': {
      part(head, cap(R * 1.16, 0.5, 9), m.bronze, { p: [0, cy + 0.01, 0] })
      // 帽檐：后面宽、前面窄 —— 盖斗士盔的样子
      part(head, cyl(R * 1.45, R * 1.45, 0.014, 9), m.bronze, {
        p: [0, cy + 0.0, -0.02],
        s: [1, 1, 1.1],
      })
      for (const sx of [-1, 1]) {
        part(head, new THREE.BoxGeometry(0.014, 0.09, 0.07), m.bronze, {
          p: [sx * R * 1.08, cy - 0.04, 0.03],
        })
      }
      const crestH = look.headgear === 'crested' ? 0.12 : 0.05
      // 盔缨挂在盔顶，跟着头甩
      const crest = joint(head, 'crest', [0, cy + R * 1.1, -0.01])
      part(crest, new THREE.BoxGeometry(0.035, crestH, 0.24), m.accent, { p: [0, crestH / 2, 0] })
      if (look.headgear === 'crested') {
        // 后面拖一束马鬃
        part(crest, new THREE.BoxGeometry(0.03, 0.16, 0.05), m.accent, {
          p: [0, -0.02, -0.14],
          r: [0.5, 0, 0],
        })
      }
      break
    }
    case 'horned':
      part(head, cap(R * 1.14, 0.5, 8), m.iron, { p: [0, cy + 0.01, 0] })
      for (const sx of [-1, 1]) {
        part(head, new THREE.ConeGeometry(0.028, 0.17, 5), mats.get(PALETTE.parchment), {
          p: [sx * 0.13, cy + 0.08, 0],
          r: [0, 0, -sx * 0.9],
        })
      }
      break
    case 'mask':
      part(head, cap(R * 1.15, 0.55, 8), m.bronze, { p: [0, cy + 0.01, 0] })
      part(head, new THREE.BoxGeometry(0.2, 0.17, 0.03), m.bronze, { p: [0, cy - 0.01, R * 1.03] })
      part(head, new THREE.BoxGeometry(0.15, 0.018, 0.01), m.dark, {
        p: [0, cy + 0.025, R * 1.05 + 0.012],
      })
      break
    case 'hood':
      part(head, new THREE.ConeGeometry(0.16, 0.34, 7, 1, true), m.cloth, {
        p: [0, cy + 0.05, -0.03],
        r: [-0.18, 0, 0],
      })
      part(head, cap(R * 1.12, 0.6, 8), m.cloth, { p: [0, cy + 0.0, -0.02], r: [-0.4, 0, 0] })
      break
    case 'circlet':
      part(head, new THREE.TorusGeometry(R * 1.02, 0.011, 4, 12), m.bronze, {
        p: [0, cy + 0.05, 0],
        r: [Math.PI / 2, 0, 0],
      })
      break
    case 'turban':
      part(head, new THREE.TorusGeometry(R * 0.95, 0.042, 5, 10), m.cloth, {
        p: [0, cy + 0.07, -0.005],
        r: [Math.PI / 2 - 0.12, 0, 0],
      })
      part(head, cap(R * 1.05, 0.5, 8), m.cloth, { p: [0, cy + 0.06, -0.01] })
      break
    case 'none':
      break
  }
}

/** 释放一具模型的几何体与材质。战斗结束、工坊重抽时调用。 */
export function disposeRig(rig: Rig): void {
  rig.root.traverse((o) => {
    if (o instanceof THREE.Mesh) o.geometry.dispose()
  })
  for (const m of rig.materials) m.dispose()
}
