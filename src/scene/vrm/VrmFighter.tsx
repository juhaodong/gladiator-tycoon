// G1：动漫底模（VRM）斗士。底模来自授权允许修改再分发的 VRoid 模型（见 CREDITS.md），
// 现代服装藏掉，换上代码生成的角斗士装备；姿势直接写 VRM 的标准化人形骨骼。
//
// 只读 data/ 的类型，不碰 store / services / domain。

import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import {
  VRMExpression,
  VRMExpressionMorphTargetBind,
  VRMLoaderPlugin,
  VRMUtils,
  type VRM,
  type VRMHumanBoneName,
} from '@pixiv/three-vrm'

import { buildVrmKit } from './kit'
import { applyVrmPose, VRM_HERO, type VrmGear } from './pose'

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

export interface VrmFighterProps {
  url?: string
  team?: string
  position?: [number, number, number]
  rotationY?: number
  expression?: Partial<Record<string, number>>
  gear?: VrmGear
}

export function VrmFighter({
  url = `${import.meta.env.BASE_URL}models/AvatarSample_E.vrm`,
  team = '#2F6BFF',
  position,
  rotationY = 0,
  expression,
  gear = 'murmillo',
}: VrmFighterProps) {
  const [vrm, setVrm] = useState<VRM | null>(null)
  // 冷峻：女 angry 0.3 + 眯眼；男只压眉、眯眼、闭嘴、嘴角略下压（整脸 angry 会咧嘴）
  const face =
    expression ??
    (url.includes('Male')
      ? { browAngry: 0.7, eyeAngry: 0.3, blink: 0.12, mouthClose: 1, mouthDown: 0.3 }
      : { angry: 0.3, blink: 0.18 })
  const camera = useThree((st) => st.camera)
  useEffect(() => {
    let live = true
    loadVrm(url, gear).then((v) => {
      if (!live) return
      tintSkin(v, url.includes('Male') ? SKIN_TONE.wheat : SKIN_TONE.fair)
      addFclParts(v)
      // 眼睛看镜头
      if (v.lookAt) v.lookAt.target = camera
      // 装备只挂一次
      if (!v.scene.userData.kit && !new URLSearchParams(location.search).has('nokit')) {
        buildVrmKit(v, team, gear, VRM_HERO[gear], { female: !url.includes('Male') })
        v.scene.userData.kit = true
      }
      ;(window as unknown as { __vrm?: VRM }).__vrm = v
      setVrm(v)
    })
    return () => {
      live = false
    }
  }, [url, team, camera, gear])
  useFrame((_, dt) => {
    if (!vrm) return
    applyVrmPose(vrm, VRM_HERO[gear])
    const em = vrm.expressionManager
    if (em) for (const [k, v] of Object.entries(face)) em.setValue(k, v ?? 0)
    vrm.update(dt)
  })
  if (!vrm) return null
  return (
    <group position={position} rotation-y={rotationY}>
      <primitive object={vrm.scene} />
    </group>
  )
}

export type { VRMHumanBoneName }
