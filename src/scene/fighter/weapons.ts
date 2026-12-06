// 七种武器的模型。同样是代码拼的低多边形。
//
// 约定：武器自身的 +Y 是「刃 / 枪尖」方向，原点是握把中心。
// 挂到手上时绕 X 转 90°，手臂自然下垂时刃朝前（+Z）。
// 盾挂在左前臂，弓握在左手，其余都在右手。

import * as THREE from 'three'

import type { WeaponType } from '../../data/weapons'
import { PALETTE } from '../palette'
import type { Rig } from './rig'

export interface WeaponMats {
  /** 阵营主色（没有阵营时是文化布色） */
  cloth: THREE.Material
  /** 文化色镶边 */
  trim: THREE.Material
  bronze: THREE.Material
  iron: THREE.Material
  leather: THREE.Material
  wood: THREE.Material
  dark: THREE.Material
  accent: THREE.Material
  mats(color: string, kind?: 'matte' | 'metal' | 'cloth' | 'skin'): THREE.Material
}

function add(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  p: [number, number, number] = [0, 0, 0],
  r: [number, number, number] = [0, 0, 0],
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat)
  m.position.set(...p)
  m.rotation.set(...r)
  m.castShadow = true
  parent.add(m)
  return m
}

/** 一把剑：刃长 bladeLen，握把 gripLen。原点在握把中间。 */
function sword(m: WeaponMats, bladeLen: number, gripLen: number, guardW: number): THREE.Group {
  const g = new THREE.Group()
  const w = bladeLen > 0.7 ? 0.06 : 0.055
  add(g, new THREE.BoxGeometry(w, bladeLen, 0.014), m.iron, [
    0,
    gripLen / 2 + 0.02 + bladeLen / 2,
    0,
  ])
  // 剑尖：四棱锥压扁
  const tip = add(
    g,
    new THREE.ConeGeometry(w * 0.72, 0.1, 4),
    m.iron,
    [0, gripLen / 2 + 0.02 + bladeLen + 0.05, 0],
    [0, Math.PI / 4, 0],
  )
  tip.scale.set(1, 1, 0.26)
  add(g, new THREE.BoxGeometry(guardW, 0.03, 0.045), m.bronze, [0, gripLen / 2 + 0.005, 0])
  add(g, new THREE.CylinderGeometry(0.018, 0.02, gripLen, 6), m.wood)
  add(g, new THREE.IcosahedronGeometry(0.03, 0), m.bronze, [0, -gripLen / 2 - 0.02, 0])
  return g
}

/** 一根杆子 + 金属头。butt 是握点到尾端的长度。 */
function pole(m: WeaponMats, len: number, butt: number, r: number, headLen: number): THREE.Group {
  const g = new THREE.Group()
  add(g, new THREE.CylinderGeometry(r, r * 1.1, len, 6), m.wood, [0, len / 2 - butt, 0])
  const head = add(
    g,
    new THREE.ConeGeometry(r * 2.4, headLen, 4),
    m.iron,
    [0, len - butt + headLen / 2, 0],
    [0, Math.PI / 4, 0],
  )
  head.scale.set(1, 1, 0.5)
  add(g, new THREE.CylinderGeometry(r * 1.4, r * 1.4, 0.05, 6), m.bronze, [0, len - butt - 0.01, 0])
  return g
}

/** 罗马长方盾（scutum）：一片弯曲的板 + 中心盾凸 + 一圈包边。 */
function scutum(m: WeaponMats): THREE.Group {
  const g = new THREE.Group()
  const R = 0.55
  const arc = 0.95
  const h = 0.92
  const board = new THREE.CylinderGeometry(R, R, h, 10, 1, true, -arc / 2, arc)
  board.translate(0, 0, -R)
  // 盾面 = 阵营色，中间一道文化色横条
  const face = new THREE.Mesh(board, m.cloth)
  face.castShadow = true
  g.add(face)
  // 盾面用文化色画一道横条，看得出是谁家的
  const band = new THREE.CylinderGeometry(R + 0.004, R + 0.004, 0.12, 10, 1, true, -arc / 2, arc)
  band.translate(0, 0, -R)
  const bandMesh = new THREE.Mesh(band, m.trim)
  g.add(bandMesh)
  const rim = new THREE.CylinderGeometry(R + 0.006, R + 0.006, 0.03, 10, 1, true, -arc / 2, arc)
  rim.translate(0, 0, -R)
  for (const y of [-h / 2, h / 2]) {
    const r = new THREE.Mesh(rim, m.bronze)
    r.position.y = y
    g.add(r)
  }
  add(
    g,
    new THREE.SphereGeometry(0.085, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2),
    m.bronze,
    [0, 0, 0.0],
    [Math.PI / 2, 0, 0],
  )
  return g
}

/** 弓：一条弧 + 弦。弓身沿 Z 轴，向 -Y（前方）鼓出。 */
function bow(m: WeaponMats): THREE.Group {
  const g = new THREE.Group()
  const L = 0.62
  const curve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0, 0.02, -L),
    new THREE.Vector3(0, -0.32, 0),
    new THREE.Vector3(0, 0.02, L),
  )
  const limb = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.017, 5), m.wood)
  limb.castShadow = true
  g.add(limb)
  add(
    g,
    new THREE.CylinderGeometry(0.004, 0.004, L * 2, 3),
    m.mats(PALETTE.parchment),
    [0, 0.02, 0],
    [Math.PI / 2, 0, 0],
  )
  add(
    g,
    new THREE.CylinderGeometry(0.024, 0.024, 0.1, 6),
    m.leather,
    [0, -0.155, 0],
    [Math.PI / 2, 0, 0],
  )
  return g
}

/** 背在身后的箭筒 / 投枪袋 */
function quiver(m: WeaponMats, javelins: boolean): THREE.Group {
  const g = new THREE.Group()
  add(g, new THREE.CylinderGeometry(0.055, 0.045, 0.46, 6), m.leather)
  const n = javelins ? 2 : 5
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 0.022
    if (javelins) {
      add(g, new THREE.CylinderGeometry(0.012, 0.012, 1.2, 5), m.wood, [x, 0.4, 0])
      add(g, new THREE.ConeGeometry(0.026, 0.1, 4), m.iron, [x, 1.05, 0])
    } else {
      add(g, new THREE.CylinderGeometry(0.006, 0.006, 0.6, 3), m.wood, [x, 0.12, 0])
      add(g, new THREE.BoxGeometry(0.004, 0.08, 0.03), m.accent, [x, 0.38, 0])
    }
  }
  return g
}

/**
 * 挂到右手。tilt 是握法：
 *   π/2  刃与前臂垂直（正手握剑 —— 前臂平端时剑竖起来）
 *   π    刃顺着前臂往前（端枪）
 * 介于两者之间就是手腕前压，剑尖指向对手。
 */
function inRightHand(rig: Rig, obj: THREE.Object3D, tilt = Math.PI / 2): void {
  obj.name = 'weapon'
  obj.position.set(0, -0.07, 0.0)
  obj.rotation.set(tilt, 0, 0)
  rig.armR.end.add(obj)
  rig.held = obj
}

export function buildWeapon(rig: Rig, type: WeaponType, m: WeaponMats): void {
  switch (type) {
    case 'BareHand': {
      // 拳套（cestus）：两只手都缠上皮条
      for (const arm of [rig.armL, rig.armR]) {
        add(arm.end, new THREE.BoxGeometry(0.12, 0.13, 0.115), m.leather, [0, -0.06, 0])
        add(arm.end, new THREE.BoxGeometry(0.125, 0.035, 0.12), m.bronze, [0, -0.11, 0])
      }
      break
    }
    case 'Single':
      inRightHand(rig, sword(m, 0.48, 0.1, 0.11), Math.PI * 0.72)
      break
    case 'Double':
      inRightHand(rig, sword(m, 0.95, 0.24, 0.26), Math.PI * 0.62)
      break
    case 'Shield': {
      inRightHand(rig, sword(m, 0.44, 0.1, 0.1), Math.PI * 0.78)
      const s = scutum(m)
      s.name = 'shield'
      // 盾的握把横在盾凸后面，前臂就是盾面的法线：
      // 盾挂在手前方一点，盾面朝前臂指的方向；盾的"高"沿前臂的 +Z（前臂平端时朝上）
      s.rotation.set(Math.PI / 2, 0, 0)
      s.position.set(0.0, -0.36, 0.0)
      rig.armL.mid.add(s)
      break
    }
    case 'Long':
      inRightHand(rig, pole(m, 2.1, 0.75, 0.02, 0.24), Math.PI * 0.97)
      break
    case 'Spire': {
      // 举过肩的握法：枪身顺着前臂，枪尖朝肘的方向 —— 手在耳边时就指向前方
      inRightHand(rig, pole(m, 1.4, 0.55, 0.016, 0.14), 0.1)
      const q = quiver(m, true)
      q.position.set(0.1, 0.32, -0.22)
      q.rotation.set(0.15, 0, -0.35)
      rig.spine.add(q)
      break
    }
    case 'Arrow': {
      const b = bow(m)
      b.name = 'weapon'
      b.position.set(0, -0.07, 0)
      rig.armL.end.add(b)
      rig.held = b
      const q = quiver(m, false)
      q.position.set(-0.1, 0.34, -0.22)
      q.rotation.set(0.12, 0, 0.4)
      rig.spine.add(q)
      break
    }
  }
}
