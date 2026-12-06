// 所有 3D 画面共用的画布：光照、雾、阴影、相机控制、画质分档、后期。
//
// 光照按「黄金时刻」打：一颗低角度暖色太阳（影子长）+ 冷蓝天光，冷暖对比；
// 角色身上的边缘光、分段光照、描边都在材质里（toon.ts），所以省电档也不丢风格。
// 手机上：像素比封顶 1.5、阴影贴图减半、不开泛光；
// 触屏单指旋转、双指缩放（OrbitControls 自带），不允许平移 —— 免得把场景拖丢。

import { OrbitControls } from '@react-three/drei'
import { Canvas, useFrame } from '@react-three/fiber'
import type { ReactNode } from 'react'
import * as THREE from 'three'

import type { Quality } from '../store/graphics'
import { PostFX } from './PostFX'
import { HORIZON_COLOR, Sky } from './Sky'
import { HATCH_PX, OUTLINE_PX, RESOLUTION } from './toon'

interface Props {
  quality: Quality
  children: ReactNode
  /** 相机初始位置 */
  camera?: [number, number, number]
  target?: [number, number, number]
  fov?: number
  minDistance?: number
  maxDistance?: number
  className?: string
  /** 剪影模式：白底、纯黑人形，不开后期 */
  silhouette?: boolean
  /** VRM 动漫底模：灯光按 MToon 的习惯调暗 */
  anime?: boolean
}

/** 每帧把绘制缓冲区尺寸交给描边 shader；描边按 CSS 像素算，高 DPI 屏上跟着放大 */
function OutlineSync() {
  useFrame(({ gl }) => {
    gl.getDrawingBufferSize(RESOLUTION.value)
    OUTLINE_PX.value = 2.5 * gl.getPixelRatio()
    HATCH_PX.value = 5 * gl.getPixelRatio()
  })
  return null
}

export function SceneCanvas({
  quality,
  children,
  camera = [0, 2.2, 5],
  target = [0, 0.9, 0],
  fov = 40,
  minDistance = 1.5,
  maxDistance = 14,
  className,
  silhouette = false,
  anime = false,
}: Props) {
  const high = quality === 'high'
  return (
    <Canvas
      className={className}
      shadows={silhouette ? false : high ? 'soft' : true}
      dpr={high ? [1, 2] : [1, 1.5]}
      camera={{ position: camera, fov, near: 0.1, far: 200 }}
      gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
      onCreated={({ gl }) => {
        // 卡通渲染不要电影色调映射：颜色按设计稿直出，调色交给后期
        gl.toneMapping = THREE.NoToneMapping
        if (new URLSearchParams(window.location.search).get('stats') === '1') {
          ;(window as unknown as { __gl: THREE.WebGLRenderer }).__gl = gl
        }
      }}
    >
      <OutlineSync />
      <color attach="background" args={[silhouette ? '#ffffff' : HORIZON_COLOR]} />
      {!silhouette && <fog attach="fog" args={[HORIZON_COLOR, 25, 90]} />}
      {!silhouette && <Sky />}
      {/* 冷蓝天光：阴影里是冷紫，不是黑褐 */}
      {/* VRM 底模（MToon）按 VRoid 默认观感：主光约 1、偏冷的环境光；代码低模那套更亮 */}
      <hemisphereLight args={anime ? ['#C8D8FF', '#8C7A80', 1.1] : ['#9FC4FF', '#6B4F55', 2.2]} />
      {/* 低角度暖太阳：仰角约 35°、方位角约 60°（偏侧面），人身上明暗各占一块，影子拉长 */}
      <directionalLight
        position={[7.1, 5.7, 4.1]}
        intensity={anime ? 1.9 : 5.5}
        color={anime ? '#fff1de' : '#ffd9a0'}
        castShadow
        shadow-mapSize-width={high ? 2048 : 1024}
        shadow-mapSize-height={high ? 2048 : 1024}
        shadow-camera-left={-8}
        shadow-camera-right={8}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
        shadow-bias={-0.001}
        shadow-normalBias={0.04}
      />
      {children}
      {!silhouette && <PostFX high={high} />}
      <OrbitControls
        makeDefault
        target={target}
        enablePan={false}
        minDistance={minDistance}
        maxDistance={maxDistance}
        maxPolarAngle={Math.PI * 0.49}
        enableDamping
      />
    </Canvas>
  )
}
