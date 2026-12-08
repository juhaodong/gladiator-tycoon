// G1：动漫底模（VRM）斗士。底模来自授权允许修改再分发的 VRoid 模型（见 CREDITS.md），
// 现代服装藏掉，换上代码生成的角斗士装备；姿势直接写 VRM 的标准化人形骨骼。
//
// 只读 data/ 的类型，不碰 store / services / domain。

import type { ClipPose } from '../anim/clips'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {
  VRMExpression,
  VRMExpressionMorphTargetBind,
  VRMLoaderPlugin,
  VRMUtils,
  type VRM,
  type VRMHumanBoneName,
} from '@pixiv/three-vrm'

import { EXTRA_HEADS, FRAME_FOCUS, LIVE_BOXES } from '../stage'
import { buildVrmKit, type VrmKit } from './kit'
import {
  applyVrmPose,
  vrmAttackPose,
  vrmDownBody,
  vrmDownPose,
  vrmHurtPose,
  VRM_ATTACK,
  VRM_HERO,
  lerpPose,
  type VrmGear,
  type VrmPose,
} from './pose'
import { VrmAttackFx } from './VrmFx'

/** 藏掉的现代服装（材质名里带这些字的网格） */
const HIDE = ['Tops_', 'Bottoms_', 'Shoes_', 'Onepice_', 'Accessory_']

const cache = new Map<string, Promise<VRM>>()
/** instance：同一个底模要同时站好几个人时，各自加载一份（场景图不能共用） */
function loadVrm(url: string, instance = ''): Promise<VRM> {
  let p = cache.get(url + '#' + instance)
  if (!p) {
    const loader = new GLTFLoader()
    loader.register((parser) => new VRMLoaderPlugin(parser))
    p = loader.loadAsync(url).then((gltf) => {
      const vrm = gltf.userData.vrm as VRM
      // VRM 0.x 面朝 −Z，转成和 1.0 一样面朝 +Z
      VRMUtils.rotateVRM0(vrm)
      // 形变名（three 的 morphTargetDictionary 在这批模型上只有序号），留给自定义表情用
      type Ex = { extras?: { targetNames?: string[] } }
      const json = gltf.parser.json as { meshes?: (Ex & { primitives?: Ex[] })[] }
      vrm.scene.userData.targetNames = (json.meshes ?? [])
        .map((m) => m.extras?.targetNames ?? m.primitives?.[0]?.extras?.targetNames)
        .find((t) => t?.some((n) => n.endsWith('Fcl_MTH_Close')))
      VRMUtils.removeUnnecessaryVertices(gltf.scene)
      VRMUtils.combineSkeletons(gltf.scene)
      mergeSkinned(gltf.scene)
      vrm.scene.traverse((o) => {
        const m = o as THREE.Mesh
        if (!m.isMesh) return
        m.frustumCulled = false
        m.castShadow = true
        const mats = Array.isArray(m.material) ? m.material : [m.material]
        if (
          !new URLSearchParams(location.search).has('keep') &&
          mats.some((x) => HIDE.some((h) => x.name.includes(h)))
        )
          m.visible = false
      })
      return vrm
    })
    cache.set(url + '#' + instance, p)
  }
  return p
}

/** 肤色：乘到底模皮肤材质上（底模原色偏瓷白）。默认小麦色；以后按文化分档 */
const SKIN_TONE = {
  wheat: new THREE.Color(0.95, 0.8, 0.66),
  fair: new THREE.Color(1.0, 0.92, 0.85),
  deep: new THREE.Color(0.74, 0.55, 0.42),
}

/** 各流派的长相：肤色三档 + 发色（四个男的、三个女的不再像同一个人） */
const LOOK: Record<VrmGear, { skin: keyof typeof SKIN_TONE; hair?: string }> = {
  murmillo: { skin: 'wheat' },
  thraex: { skin: 'fair' },
  barbarian: { skin: 'fair', hair: '#B5532E' },
  hoplo: { skin: 'deep', hair: '#4A3224' },
  veles: { skin: 'deep', hair: '#20202A' },
  archer: { skin: 'wheat', hair: '#E8D6A8' },
  pugil: { skin: 'wheat', hair: '#D9B46A' },
}

/** 染发：按原贴图亮度重新上色（保留发丝明暗），阴影色跟着换 */
function dyeHair(vrm: VRM, hex: string) {
  const c = new THREE.Color(hex)
  vrm.scene.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    for (const mat of ([] as THREE.Material[]).concat(m.material)) {
      if (!mat.name.includes('HAIR') || mat.userData.dyed) continue
      const mt = mat as THREE.Material & {
        map?: THREE.Texture | null
        color?: THREE.Color
        shadeColorFactor?: THREE.Color
        shadeMultiplyTexture?: THREE.Texture | null
      }
      const img = mt.map?.image as CanvasImageSource & { width: number; height: number }
      if (img?.width) {
        const cv = document.createElement('canvas')
        cv.width = img.width
        cv.height = img.height
        const g = cv.getContext('2d')!
        g.drawImage(img, 0, 0)
        const d = g.getImageData(0, 0, cv.width, cv.height)
        let mx = 1
        for (let i = 0; i < d.data.length; i += 4)
          mx = Math.max(mx, d.data[i] * 0.3 + d.data[i + 1] * 0.59 + d.data[i + 2] * 0.11)
        for (let i = 0; i < d.data.length; i += 4) {
          const l = (d.data[i] * 0.3 + d.data[i + 1] * 0.59 + d.data[i + 2] * 0.11) / mx
          const k = 0.45 + 0.75 * l
          d.data[i] = Math.min(255, c.r * 255 * k)
          d.data[i + 1] = Math.min(255, c.g * 255 * k)
          d.data[i + 2] = Math.min(255, c.b * 255 * k)
        }
        g.putImageData(d, 0, 0)
        const t = new THREE.CanvasTexture(cv)
        t.colorSpace = mt.map!.colorSpace
        t.flipY = mt.map!.flipY
        t.wrapS = mt.map!.wrapS
        t.wrapT = mt.map!.wrapT
        mt.map = t
        if (mt.shadeMultiplyTexture) mt.shadeMultiplyTexture = t
      }
      mt.color?.setRGB(1, 1, 1)
      mt.shadeColorFactor?.setRGB(0.55, 0.45, 0.55)
      mat.needsUpdate = true
      mat.userData.dyed = true
    }
  })
}
function tintSkin(vrm: VRM, tone: THREE.Color) {
  vrm.scene.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    for (const mat of ([] as THREE.Material[]).concat(m.material)) {
      if (!mat.name.includes('SKIN') || mat.userData.tinted) continue
      const mt = mat as THREE.Material & { color?: THREE.Color; shadeColorFactor?: THREE.Color }
      mt.color?.multiply(tone)
      mt.shadeColorFactor?.multiply(tone)
      mat.userData.tinted = true
    }
  })
}

/**
 * VRoid 脸上有分部位的形变（眉 / 眼 / 嘴各自的 Angry、闭嘴、嘴角下压），预设表情只有整脸组合
 * （ALL_Angry 会把嘴一起咧开）。把要用的几块注册成自定义表情，好单独调。
 */
const FCL_PARTS: Record<string, string> = {
  browAngry: 'BRW_Angry',
  eyeAngry: 'EYE_Angry',
  mouthClose: 'MTH_Close',
  mouthDown: 'MTH_Down',
}
function addFclParts(vrm: VRM) {
  const em = vrm.expressionManager
  const names = vrm.scene.userData.targetNames as string[] | undefined
  if (!em || !names) return
  for (const [key, suffix] of Object.entries(FCL_PARTS)) {
    if (em.getExpression(key)) continue
    const i = names.findIndex((n) => n.endsWith('Fcl_' + suffix))
    if (i < 0) continue
    const ex = new VRMExpression(key)
    vrm.scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.morphTargetInfluences?.length === names.length)
        ex.addBind(new VRMExpressionMorphTargetBind({ primitives: [m], index: i, weight: 1 }))
    })
    em.registerExpression(ex)
  }
}

/**
 * VRoid 的头发是几十条发束，每条一个蒙皮网格、同一个材质。
 * 合骨架之后它们共用一套骨骼，同一父节点、同材质、没有形变的就并成一个：
 * 一个人少七十多次绘制，12 人同屏时手机才扛得住。
 */
function mergeSkinned(root: THREE.Object3D) {
  const groups = new Map<string, THREE.SkinnedMesh[]>()
  root.traverse((o) => {
    const m = o as THREE.SkinnedMesh
    if (!m.isSkinnedMesh || Array.isArray(m.material)) return
    if (Object.keys(m.geometry.morphAttributes).length) return
    const key = `${m.parent?.uuid}|${m.material.uuid}|${m.skeleton.uuid}|${m.bindMatrix.elements.join(',')}`
    const list = groups.get(key) ?? []
    list.push(m)
    groups.set(key, list)
  })
  const ATTRS = ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']
  for (const list of groups.values()) {
    if (list.length < 2) continue
    const geos = list.map((m) => {
      const g = m.geometry.clone()
      for (const k of Object.keys(g.attributes)) if (!ATTRS.includes(k)) g.deleteAttribute(k)
      g.clearGroups()
      return g
    })
    if (geos.some((g) => ATTRS.some((k) => !g.attributes[k]))) continue
    const geo = mergeGeometries(geos)
    if (!geo) continue
    const first = list[0]
    const merged = new THREE.SkinnedMesh(geo, first.material)
    merged.name = first.name
    merged.position.copy(first.position)
    merged.quaternion.copy(first.quaternion)
    merged.scale.copy(first.scale)
    merged.bind(first.skeleton, first.bindMatrix)
    first.parent!.add(merged)
    for (const m of list) m.removeFromParent()
  }
}

export interface VrmFighterProps {
  /** 同一底模、同一流派要站好几个人时（12 人场），各自一个实例名 */
  instance?: string
  url?: string
  team?: string
  position?: [number, number, number]
  rotationY?: number
  expression?: Partial<Record<string, number>>
  gear?: VrmGear
  /**
   * 按个人覆盖长相（不给就按流派默认）：skin 是乘到底模皮肤上的颜色，hair 是发色。
   * 换长相要配一个自己的 instance —— 染色是改在材质上的，同一份模型只染一次。
   */
  look?: { skin?: string; hair?: string }
  /**
   * 循环出招（工坊用）：每 cycle 秒出一招，offset 错开几个人；impact = 这个人的命中管冲击帧和推镜。
   * 时间读 time()（秒）：工坊逐帧截图时钉在 window.__wsTime。
   */
  attack?: {
    cycle: number
    offset?: number
    impact?: boolean
    /** 推镜（同屏只能一个人管） */
    push?: boolean
    /** 远程招式：出手前镜头框住自己，命中时硬切到目标（工坊攻击条用） */
    cut?: boolean
    /** 这一下其实是远程（近战斗士换上投枪 / 弓）：不出刀光，不在自己跟前放命中字 */
    asRanged?: () => boolean
    /** 这一下被挡住了（盾 / 兵器架开） */
    clash?: () => boolean
    time: (clock: number) => number
  }
  /** 挨打：每 cycle 秒、在 at 秒（循环内）被打中一次，后仰再回架势 */
  hurt?: { cycle: number; at: number; time: (clock: number) => number }
  /** 脚下阵营色光圈（竞技场里远景分得清谁是哪队） */
  halo?: boolean
  /** 倒地：光圈变灰 */
  down?: boolean
  /**
   * 战斗里用：姿势之间平滑混合（带一点跟随滞后）、待机呼吸、走动步伐。
   * 工坊钉帧截图不开（混合有状态，钉帧就不确定了）。
   */
  fluid?: boolean
  /** 走动：speed 0..1（相对跑步速度），phase 步伐相位（弧度，按走过的距离累加） */
  motion?: () => { speed: number; phase: number }
  /** 接管时钟（秒）：混合和呼吸用它算，逐帧截图时才连得上 */
  time?: () => number
  /**
   * 战斗里的焦点：glow 0..1 = 轮到他（光圈变亮、一张一缩地跳），dim 0..1 = 不是焦点的人压暗多少。
   * 每帧读。
   */
  spot?: () => { glow: number; dim: number }
  /**
   * 战斗里每帧挪人用：外层（位置、朝向，光圈跟着）和内层（只有身体，倒地时转它）。
   * 特效（刀光、拟声字）是按世界坐标画的，所以人不能套在别的有变换的组里，只能这样从里面挪。
   */
  placeRef?: React.Ref<THREE.Group>
  /** 每帧把胸口那根骨头交出去（战斗里插在身上的箭 / 投枪跟着它走） */
  chestRef?: { current: THREE.Object3D | null }
  /** 倒下后多少秒（负数 = 还站着）：三段倒地，身体留在原地 */
  downTime?: () => number
  /** 盾放平多少（0..1）：用片段演倒地时由外面给；不给就按 downTime 算 */
  shieldFlat?: () => number
  /** 用片段演拉弓时弓弦拉开多少（0..1）：每帧读 */
  bowDraw?: () => number
  /** 这一刻把主武器藏起来（近战斗士换上投枪 / 弓出手时，手里的剑先收着）：每帧读 */
  hideWeapon?: () => boolean
  /** 动画片段下右手长杆「竖着拿」的程度 0..1（1 = 不跟手腕转，杆子竖在身侧略往前倾） */
  carry?: () => number
  /**
   * 用现成动画片段摆全身（anim/clips.ts）：每帧读，返回 null 就照旧用手摆的姿势。
   * 片段自己是连续的，不再过姿势混合。
   */
  clip?: () => ClipPose | null
  /** 出招进度 t（0..1）时的片段姿势：特效量刀光、命中点时要把人摆回过去的时刻 */
  clipAt?: (t: number) => ClipPose | null
}

const DOWN_TMP = { q: new THREE.Quaternion(), p: new THREE.Vector3() }
/** 倒地时摆整个身体（模块函数：lint 不让在组件里改 ref 指向的对象） */
function placeBody(g: THREE.Group | null, t: number, height: number) {
  if (!g) return
  if (t < 0) {
    g.quaternion.identity()
    g.position.set(0, 0, 0)
    return
  }
  vrmDownBody(t, height, DOWN_TMP)
  g.quaternion.copy(DOWN_TMP.q)
  g.position.copy(DOWN_TMP.p)
}

/** 这个人身上的材质：复制一份自己的（装备材质是各人共用的缓存），记下原色好压暗 */
interface OwnMat {
  m: THREE.Material & { color?: THREE.Color; shadeColorFactor?: THREE.Color }
  lit?: THREE.Color
  shade?: THREE.Color
}
function ownMaterials(root: THREE.Object3D, key: string): OwnMat[] {
  const out: OwnMat[] = []
  const done = new Map<THREE.Material, THREE.Material>()
  root.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh || mesh.userData.halo) return
    const one = (m: THREE.Material) => {
      let c = done.get(m)
      if (!c) {
        c = m.userData.owner === key ? m : m.clone()
        c.userData.owner = key
        done.set(m, c)
        const cm = c as OwnMat['m']
        out.push({ m: cm, lit: cm.color?.clone(), shade: cm.shadeColorFactor?.clone() })
      }
      return c
    }
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(one) : one(mesh.material)
  })
  return out
}
function dimMaterials(list: OwnMat[], dim: number) {
  for (const o of list) {
    if (o.lit && o.m.color) o.m.color.copy(o.lit).multiplyScalar(1 - dim)
    if (o.shade && o.m.shadeColorFactor) o.m.shadeColorFactor.copy(o.shade).multiplyScalar(1 - dim)
  }
}

/** 每人不同的呼吸相位 */
function seedOf(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return ((h >>> 0) % 1000) / 1000
}

const add3 = (a: [number, number, number] | undefined, b: [number, number, number]) =>
  [(a?.[0] ?? 0) + b[0], (a?.[1] ?? 0) + b[1], (a?.[2] ?? 0) + b[2]] as [number, number, number]

/**
 * 待机：胸口起伏、重心在两脚间慢慢挪、头跟着轻微点一下。幅度很小——只是让站着的人「活着」。
 * a = 0..1 的权重（出招 / 受击时为 0）。
 */
function idleLayer(p: VrmPose, t: number, ph: number, a: number): VrmPose {
  if (a <= 0) return p
  const br = Math.sin((t + ph * 7) * 2.1)
  const sway = Math.sin((t + ph * 5) * 0.9)
  const fk = { ...p.fk }
  fk.chest = add3(fk.chest, [-0.035 * br * a, 0, 0])
  fk.upperChest = add3(fk.upperChest, [-0.02 * br * a, 0.03 * sway * a, 0])
  fk.hips = add3(fk.hips, [0, 0.04 * sway * a, 0.02 * sway * a])
  fk.head = add3(fk.head, [0.025 * br * a, -0.03 * sway * a, 0])
  return {
    ...p,
    fk,
    hipsOffset: add3(p.hipsOffset, [0.025 * sway * a, (0.008 * br - 0.004) * a, 0]),
  }
}

/**
 * 走动：两脚交替迈步（落地时贴地、迈步时抬起），胯和胸反向扭，身体前倾，重心一步一沉。
 * 叠在当前架势上，speed 越大越接近完整步伐。
 */
function walkLayer(p: VrmPose, speed: number, phase: number): VrmPose {
  if (speed <= 0.01) return p
  const k = Math.min(1, speed)
  const s = Math.sin(phase)
  const c = Math.cos(phase)
  const stride = 0.32 * k
  const foot = (limb: VrmPose['leftFoot'], side: number, sgn: number) => {
    if (!limb) return limb
    // 往两脚并拢的跑步站位靠，再按相位前后摆、迈步时抬脚
    const base: [number, number, number] = [
      limb.to[0] + (side * 0.13 - limb.to[0]) * 0.75 * k,
      limb.to[1],
      limb.to[2] + (0 - limb.to[2]) * 0.75 * k,
    ]
    const swing = sgn * s
    const lift = Math.max(0, sgn * c) * 0.16 * k
    return {
      to: [base[0], base[1] + lift, base[2] + swing * stride] as [number, number, number],
      pole: limb.pole,
    }
  }
  const fk = { ...p.fk }
  fk.hips = add3(fk.hips, [0.1 * k, 0.16 * s * k, 0])
  fk.spine = add3(fk.spine, [0.1 * k, -0.1 * s * k, 0])
  fk.chest = add3(fk.chest, [0.04 * k, -0.1 * s * k, 0])
  fk.head = add3(fk.head, [-0.12 * k, 0.1 * s * k, 0])
  return {
    ...p,
    fk,
    hipsOffset: add3(p.hipsOffset, [0, -0.035 * Math.abs(c) * k + 0.03 * k, 0.05 * k]),
    leftFoot: foot(p.leftFoot, 1, 1),
    rightFoot: foot(p.rightFoot, -1, -1),
  }
}

/** 平滑混合：往目标姿势按时间常数 tau 追（出手那一下 tau 很小，保住打击的脆） */
function follow(cur: VrmPose | null, want: VrmPose, dt: number, tau: number) {
  if (!cur) return want
  return lerpPose(cur, want, 1 - Math.exp(-Math.min(dt, 0.1) / tau))
}

let HALO_TEX: THREE.Texture | null = null
/** 光圈贴图：白色实心椭圆、外沿一道亮边，往里渐淡（颜色在材质里染） */
function haloTex() {
  if (HALO_TEX) return HALO_TEX
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 62)
  gr.addColorStop(0, 'rgba(255,255,255,0.35)')
  gr.addColorStop(0.72, 'rgba(255,255,255,0.55)')
  gr.addColorStop(0.8, 'rgba(255,255,255,1)')
  gr.addColorStop(0.92, 'rgba(255,255,255,1)')
  gr.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = gr
  g.fillRect(0, 0, 128, 128)
  HALO_TEX = new THREE.CanvasTexture(c)
  return HALO_TEX
}
const HALO_GEO = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
const GREY = new THREE.Color('#8C8C8C')
const WHITE = new THREE.Color('#FFFFFF')
/** 每帧改光圈颜色（模块函数：lint 不让在组件里改 memo 出来的对象） */
function paintHalo(
  m: THREE.MeshBasicMaterial,
  team: THREE.Color,
  flash: number,
  down: boolean,
  glow = 0,
  dim = 0,
  far = 0,
) {
  if (down) {
    m.color.copy(GREY)
    m.opacity = 0.35
    return
  }
  m.color.copy(team).lerp(WHITE, Math.max(flash, glow * 0.35))
  // 压暗的旁人光圈只淡一点：全景里靠它分两队
  m.opacity = Math.min(1, (0.6 + far * 0.35 + flash * 0.35 + glow * 0.4) * (1 - dim * (1.5 - far)))
}
/**
 * 镜头离得远（全景）时光圈放大、加亮，远处也一眼分得清两队：
 * 6 米内 0，16 米外 1（K3）。
 */
function haloFar(cam: THREE.Camera, at: THREE.Object3D | null) {
  if (!at) return 0
  const d = cam.position.distanceTo(at.getWorldPosition(_hp))
  return Math.min(1, Math.max(0, (d - 6) / 10))
}
const _hp = new THREE.Vector3()
/** 光圈大小：轮到的人一张一缩（每秒约 1.6 次）；远景放大到 1.6 倍 */
function haloScale(mesh: THREE.Mesh | null, base: number, glow: number, now: number, far = 0) {
  if (!mesh) return
  mesh.scale.setScalar(base * (1 + far * 0.6) * (1 + glow * (0.12 + 0.08 * Math.sin(now * 10))))
}

/** 长杆竖着拿时的指向（斗士自己的坐标：上 + 略往前） */
const CARRY_TIP: [number, number, number] = [0, 1, 0.2]

export function VrmFighter({
  url = `${import.meta.env.BASE_URL}models/AvatarSample_E.vrm`,
  team = '#2F6BFF',
  position,
  rotationY = 0,
  expression,
  gear = 'murmillo',
  attack,
  hurt,
  instance,
  halo = false,
  down = false,
  fluid = false,
  motion,
  time: timeFn,
  spot,
  placeRef,
  chestRef,
  downTime,
  shieldFlat,
  bowDraw,
  hideWeapon,
  carry,
  clip,
  clipAt,
  look,
}: VrmFighterProps) {
  const bodyRef = useRef<THREE.Group>(null)
  const [vrm, setVrm] = useState<VRM | null>(null)
  const [kit, setKit] = useState<VrmKit | null>(null)
  const tRef = useRef<number | null>(null)
  const mixRef = useRef<VrmPose | null>(null)
  const lastT = useRef<number | null>(null)
  const haloRef = useRef<THREE.Mesh>(null)
  const gripRef = useRef(false)
  const mats = useRef<{ list: OwnMat[]; dim: number } | null>(null)
  const phase = useMemo(() => seedOf(instance ?? gear), [instance, gear])
  const haloMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: haloTex(),
        transparent: true,
        depthWrite: false,
        color: team,
      }),
    [team],
  )
  const teamColor = useMemo(() => new THREE.Color(team), [team])
  // 冷峻：女 angry 0.3 + 眯眼；男只压眉、眯眼、闭嘴、嘴角略下压（整脸 angry 会咧嘴）
  const face =
    expression ??
    (url.includes('Male')
      ? { browAngry: 0.7, eyeAngry: 0.3, blink: 0.12, mouthClose: 1, mouthDown: 0.3 }
      : { angry: 0.3, blink: 0.18 })
  const camera = useThree((st) => st.camera)
  useEffect(() => {
    let live = true
    loadVrm(url, instance ?? gear).then((v) => {
      if (!live) return
      tintSkin(v, look?.skin ? new THREE.Color(look.skin) : SKIN_TONE[LOOK[gear].skin])
      const hair = look?.hair ?? LOOK[gear].hair
      if (hair) dyeHair(v, hair)
      addFclParts(v)
      // 眼睛看镜头
      if (v.lookAt) v.lookAt.target = camera
      // 装备只挂一次
      if (!v.scene.userData.kit && !new URLSearchParams(location.search).has('nokit')) {
        buildVrmKit(v, team, gear, VRM_HERO[gear], { female: !url.includes('Male') })
        v.scene.userData.kit = true
      }
      v.scene.userData.fighter = true
      // 冲击帧只留交手两人：按这个认人（IMPACT_GATE.keep）
      v.scene.userData.fighterId = instance
      setKit((v.scene.userData.vrmKit as VrmKit | undefined) ?? null)
      ;(window as unknown as { __vrm?: VRM }).__vrm = v
      setVrm(v)
    })
    return () => {
      live = false
    }
    // look 只在换 instance 时才生效（见上面的说明），不进依赖
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, team, camera, gear, instance])
  // 出招时：拟声字躲这个人的脸；自动取景框住整招的包围盒（整招采样一遍，镜头不跟着晃）
  useEffect(() => {
    if (!vrm || !kit || (!attack && !hurt)) return
    const head = vrm.humanoid.getNormalizedBoneNode('head')!
    EXTRA_HEADS.add(head)
    const local = new THREE.Box3()
    const h = vrm.humanoid
    const pts: THREE.Vector3[] = []
    for (let i = 0; i <= 25; i++) {
      const pose = attack ? vrmAttackPose(gear, i / 25) : vrmHurtPose(gear, (i / 25) * 0.3)
      applyVrmPose(vrm, pose)
      kit.update(pose)
      vrm.scene.updateMatrixWorld(true)
      for (const n of ['head', 'leftHand', 'rightHand', 'leftFoot', 'rightFoot', 'hips'] as const)
        pts.push(h.getNormalizedBoneNode(n)!.getWorldPosition(new THREE.Vector3()))
      pts.push(h.getNormalizedBoneNode('head')!.getWorldPosition(new THREE.Vector3()).setY(-1))
      if (kit.weapon) pts.push(kit.tip(new THREE.Vector3()))
      if (kit.weapon) {
        const b = new THREE.Box3().setFromObject(kit.weapon)
        pts.push(b.min, b.max)
      }
    }
    // 头顶（盔缨）往上 0.3m、脚底
    for (const p of pts) local.expandByPoint(vrm.scene.worldToLocal(p.clone()))
    local.max.y += 0.3
    local.min.y = Math.max(0, local.min.y)
    const role = attack ? 'attacker' : 'target'
    const fit = (box: THREE.Box3) => {
      if (FRAME_FOCUS.value !== 'all' && FRAME_FOCUS.value !== role) return
      vrm.scene.updateMatrixWorld(true)
      box.union(local.clone().applyMatrix4(vrm.scene.matrixWorld))
    }
    LIVE_BOXES.add(fit)
    return () => {
      EXTRA_HEADS.delete(head)
      LIVE_BOXES.delete(fit)
    }
  }, [vrm, kit, attack, hurt, gear])
  useFrame(({ clock, camera }, dt) => {
    if (!vrm) return
    let pose = VRM_HERO[gear]
    tRef.current = null
    if (attack && kit) {
      const spec = VRM_ATTACK[gear]
      const time = attack.time(clock.elapsedTime) + (attack.offset ?? 0)
      const local = ((time % attack.cycle) + attack.cycle) % attack.cycle
      const t = local / spec.dur
      if (t <= 1) {
        tRef.current = t
        pose = vrmAttackPose(gear, t)
      }
      if (attack.cut && (spec.kind === 'throw' || spec.kind === 'shoot')) {
        // 命中到命中后 0.25 秒：镜头切到目标；其余时间框住自己
        const onTarget = t >= spec.hit && t <= spec.hit + 0.25 / spec.dur
        const want = onTarget ? 'target' : 'attacker'
        if (FRAME_FOCUS.value !== want) {
          FRAME_FOCUS.value = want
          FRAME_FOCUS.gen++
        }
      }
    }
    const downT = downTime ? downTime() : -1
    if (downT >= 0) {
      tRef.current = null
      pose = vrmDownPose(gear, downT)
    }
    // IK 在身体直立时解（倒地的转动最后再加上去，不然四肢的 IK 会解歪）
    placeBody(bodyRef.current, -1, 0)
    let flash = 0
    if (hurt && tRef.current === null && downT < 0) {
      const time = hurt.time(clock.elapsedTime) - hurt.at
      const a = ((time % hurt.cycle) + hurt.cycle) % hurt.cycle
      if (a < 0.75) pose = vrmHurtPose(gear, a)
      // 受击：光圈白闪一下（0.2 秒内褪回）
      if (a < 0.2) flash = 1 - a / 0.2
    }
    const sp = spot?.()
    const far = halo && spot ? haloFar(camera, haloRef.current) : 0
    if (halo) paintHalo(haloMat, teamColor, flash, down, sp?.glow, sp?.dim, far)
    const base = url.includes('Male') ? 0.95 : 0.8
    if (halo)
      haloScale(haloRef.current, base, sp?.glow ?? 0, timeFn ? timeFn() : clock.elapsedTime, far)
    if (spot) {
      // 第一次用到时才复制材质（工坊不用 spot，不多占）
      mats.current ??= { list: ownMaterials(vrm.scene, instance ?? gear), dim: 0 }
      const d = Math.round((sp?.dim ?? 0) * 50) / 50
      if (d !== mats.current.dim) {
        mats.current.dim = d
        dimMaterials(mats.current.list, d)
      }
    }
    if (fluid) {
      const now = timeFn ? timeFn() : clock.elapsedTime
      const fdt = timeFn ? Math.max(0, Math.min(0.1, now - (lastT.current ?? now))) : dt
      lastT.current = now
      const t = tRef.current
      const spec = VRM_ATTACK[gear]
      const busy = t !== null || flash > 0 || downT >= 0
      // 出手到命中这一段几乎不混（打击要脆）；其余时间 70~110ms 的跟随，过渡不再跳
      const striking = t !== null && t >= spec.strikeFrom - 0.02 && t <= spec.hitstopEnd
      const m = motion?.()
      let want = pose
      if (!busy) want = idleLayer(want, now, phase, 1 - Math.min(1, (m?.speed ?? 0) * 2))
      if (m && t === null && downT < 0) want = walkLayer(want, m.speed, m.phase)
      pose = follow(mixRef.current, want, fdt, striking ? 0.018 : t !== null ? 0.07 : 0.11)
      mixRef.current = pose
    }
    const cp = clip?.()
    if (kit && !!cp !== gripRef.current) {
      gripRef.current = !!cp
      kit.clipGrip(!!cp)
    }
    if (cp) {
      const hero = VRM_HERO[gear]
      const d = bowDraw?.() ?? 0
      const cw = carry?.() ?? 0
      pose = {
        clip: cp,
        leftGrip: hero.leftGrip,
        rightGrip: hero.rightGrip,
        bowDraw: d,
        tipW: d > 0.02 ? 1 : cw,
        ...(cw > 0 ? { rightTip: CARRY_TIP } : {}),
      }
    }
    applyVrmPose(vrm, pose)
    if (attack) kit?.update(pose)
    if (hideWeapon) kit?.showWeapon(!hideWeapon())
    // 倒地：人躺下之后盾也放平（不然盾竖在身边）
    kit?.layShield(
      shieldFlat ? shieldFlat() : downT >= 0 ? Math.min(1, Math.max(0, (downT - 0.6) / 0.5)) : 0,
    )
    if (downT >= 0) placeBody(bodyRef.current, downT, url.includes('Male') ? 1.85 : 1.68)
    const em = vrm.expressionManager
    if (em) for (const [k, v] of Object.entries(face)) em.setValue(k, v ?? 0)
    vrm.update(dt)
    if (chestRef) chestRef.current = vrm.humanoid.getRawBoneNode('chest')
  })
  if (!vrm) return null
  return (
    <>
      <group ref={placeRef} position={position} rotation-y={rotationY}>
        <group ref={bodyRef}>
          <primitive object={vrm.scene} />
        </group>
        {halo && (
          <mesh
            ref={haloRef}
            userData={{ halo: true }}
            geometry={HALO_GEO}
            material={haloMat}
            position-y={0.015}
            scale={url.includes('Male') ? 0.95 : 0.8}
            renderOrder={1}
          />
        )}
      </group>
      {attack && kit && (
        <VrmAttackFx
          vrm={vrm}
          kit={kit}
          gear={gear}
          spec={VRM_ATTACK[gear]}
          at={() => tRef.current}
          poseAt={(t) => {
            // 量完刀光再摆回来时：战斗里摆回混合后的姿势
            const c = clipAt?.(t)
            const hero = VRM_HERO[gear]
            const p = c
              ? {
                  clip: c,
                  leftGrip: hero.leftGrip,
                  rightGrip: hero.rightGrip,
                  bowDraw: bowDraw?.() ?? 0,
                  tipW: (bowDraw?.() ?? 0) > 0.02 ? 1 : 0,
                }
              : fluid && t === tRef.current && mixRef.current
                ? mixRef.current
                : vrmAttackPose(gear, t)
            applyVrmPose(vrm, p)
            kit.update(p)
            vrm.scene.updateMatrixWorld(true)
          }}
          team={team}
          impact={attack.impact}
          push={attack.push ?? attack.impact}
          cut={attack.cut}
          asRanged={attack.asRanged}
          clash={attack.clash}
        />
      )}
    </>
  )
}

export type { VRMHumanBoneName }
