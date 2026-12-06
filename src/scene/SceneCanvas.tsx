// 所有 3D 画面共用的画布：光照、雾、阴影、相机控制、画质分档。
//
// 手机上：像素比封顶 1.5、关软阴影、阴影贴图减半；
// 触屏单指旋转、双指缩放（OrbitControls 自带），不允许平移 —— 免得把场景拖丢。

import { Environment, Lightformer, OrbitControls } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import type { ReactNode } from 'react'
import * as THREE from 'three'

import type { Quality } from '../store/graphics'
import { PALETTE } from './palette'

interface Props {
  quality: Quality
  children: ReactNode
  /** 相机初始位置 */
  camera?: [number, number, number]
  target?: [number, number, number]
  minDistance?: number
  maxDistance?: number
  className?: string
}

export function SceneCanvas({
  quality,
  children,
  camera = [0, 2.2, 5],
  target = [0, 0.9, 0],
  minDistance = 1.5,
  maxDistance = 14,
  className,
}: Props) {
  const high = quality === 'high'
  return (
    <Canvas
      className={className}
      shadows={high ? 'soft' : true}
      dpr={high ? [1, 2] : [1, 1.5]}
      camera={{ position: camera, fov: 40, near: 0.1, far: 200 }}
      gl={{ antialias: high, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping
        gl.toneMappingExposure = 1.05
      }}
    >
      <color attach="background" args={[PALETTE.sky]} />
      <fog attach="fog" args={[PALETTE.sky, 18, 60]} />
      {/* 暖色天光 + 一颗偏低的午后太阳，影子拉长才有角斗场的味道 */}
      {/* 天光压低：之前太满，皮肤被照成一片白，像石膏人台 */}
      <hemisphereLight args={['#ffe9c4', '#4a3018', 0.5]} />
      <directionalLight
        position={[5, 8, 4]}
        intensity={2.6}
        color="#ffd6a0"
        castShadow
        shadow-mapSize-width={high ? 2048 : 1024}
        shadow-mapSize-height={high ? 2048 : 1024}
        shadow-camera-left={-8}
        shadow-camera-right={8}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
        shadow-bias={-0.001}
        shadow-normalBias={0.045}
      />
      {/* 轮廓光：从背后斜上方打一道冷光，人物边缘亮起来，和沙地、看台分得开 */}
      <directionalLight position={[-5, 4, -7]} intensity={1.8} color="#b8cdff" />
      <directionalLight position={[6, 3, -5]} intensity={0.9} color="#ffc890" />
      {/* 金属要有东西可反射，否则青铜和铁是一团黑。
          用几块发光板现场烘一张环境图，不下载任何 HDR 文件；只烘一次，手机上也不贵。 */}
      <Environment resolution={64} frames={1}>
        <Lightformer intensity={1.0} color="#ffe2b0" position={[0, 5, -6]} scale={[12, 4, 1]} />
        <Lightformer
          intensity={0.45}
          color="#c9a46a"
          position={[0, -3, 0]}
          rotation-x={Math.PI / 2}
          scale={[20, 20, 1]}
        />
        <Lightformer intensity={0.6} color="#8fa6c9" position={[-6, 3, 4]} scale={[6, 6, 1]} />
      </Environment>
      {children}
      <OrbitControls
        target={target}
        enablePan={false}
        minDistance={minDistance}
        maxDistance={maxDistance}
        maxPolarAngle={Math.PI * 0.47}
        enableDamping
      />
    </Canvas>
  )
}
