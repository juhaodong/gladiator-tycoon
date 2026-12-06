// G1：动漫底模（VRM）斗士。底模来自授权允许修改再分发的 VRoid 模型（见 CREDITS.md），
// 现代服装藏掉，换上代码生成的角斗士装备；姿势直接写 VRM 的标准化人形骨骼。
//
// 只读 data/ 的类型，不碰 store / services / domain。

import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { VRMLoaderPlugin, VRMUtils, type VRM, type VRMHumanBoneName } from '@pixiv/three-vrm'

import { buildMurmilloKit } from './kit'
import { applyVrmPose, MURMILLO_HERO } from './pose'

/** 藏掉的现代服装（材质名里带这些字的网格） */
const HIDE = ['Tops_', 'Bottoms_', 'Shoes_', 'Onepice_', 'Accessory_']

const cache = new Map<string, Promise<VRM>>()
function loadVrm(url: string): Promise<VRM> {
  let p = cache.get(url)
  if (!p) {
    const loader = new GLTFLoader()
    loader.register((parser) => new VRMLoaderPlugin(parser))
    p = loader.loadAsync(url).then((gltf) => {
      const vrm = gltf.userData.vrm as VRM
      // VRM 0.x 面朝 −Z，转成和 1.0 一样面朝 +Z
      VRMUtils.rotateVRM0(vrm)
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
    cache.set(url, p)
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

export interface VrmFighterProps {
  url?: string
  team?: string
  position?: [number, number, number]
  rotationY?: number
  expression?: Partial<Record<string, number>>
}

export function VrmFighter({
  url = `${import.meta.env.BASE_URL}models/AvatarSample_E.vrm`,
  team = '#2F6BFF',
  position,
  rotationY = 0,
  expression,
}: VrmFighterProps) {
  const [vrm, setVrm] = useState<VRM | null>(null)
  // 冷峻：女 angry 0.3 + 眯眼；男底模的默认嘴角上扬，angry 给大一点压住
  const face =
    expression ??
    (url.includes('Male') ? { angry: 0.55, blink: 0.12 } : { angry: 0.3, blink: 0.18 })
  const camera = useThree((st) => st.camera)
  useEffect(() => {
    let live = true
    loadVrm(url).then((v) => {
      if (!live) return
      tintSkin(v, url.includes('Male') ? SKIN_TONE.wheat : SKIN_TONE.fair)
      // 眼睛看镜头
      if (v.lookAt) v.lookAt.target = camera
      // 装备只挂一次
      if (!v.scene.userData.kit && !new URLSearchParams(location.search).has('nokit')) {
        buildMurmilloKit(v, team, MURMILLO_HERO, { female: !url.includes('Male') })
        v.scene.userData.kit = true
      }
      ;(window as unknown as { __vrm?: VRM }).__vrm = v
      setVrm(v)
    })
    return () => {
      live = false
    }
  }, [url, team, camera])
  useFrame((_, dt) => {
    if (!vrm) return
    applyVrmPose(vrm, MURMILLO_HERO)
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
