// 晴空：一个包住场景的大球，顶上深蓝、地平线泛白；四周一圈风格化的云（代码画的公告板）。
// 不再用黑色背景。云是平涂 + 底部一道浅蓝阴影 + 墨色轮廓，和角色的赛璐璐画法一致。

import { useMemo } from 'react'
import * as THREE from 'three'

const SKY_TOP = '#3E86F0'
const SKY_HORIZON = '#D6ECFF'

function skyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(SKY_TOP) },
      uHorizon: { value: new THREE.Color(SKY_HORIZON) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 c = mix(uHorizon, uTop, pow(smoothstep(0.0, 0.55, h), 0.8));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }
    `,
  })
}

let cloudTex: THREE.CanvasTexture | null = null

/** 一朵云：几团圆鼓起来，底边平，下半截一道浅蓝影，外圈墨蓝描边 */
function cloudTexture(): THREE.CanvasTexture {
  if (cloudTex) return cloudTex
  const W = 512
  const H = 256
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  const puffs: [number, number, number][] = [
    [120, 170, 62],
    [200, 135, 85],
    [295, 120, 95],
    [380, 155, 70],
    [440, 180, 45],
    [70, 190, 40],
  ]
  const shape = (grow: number) => {
    g.beginPath()
    for (const [x, y, r] of puffs) {
      g.moveTo(x + r + grow, y)
      g.arc(x, y, r + grow, 0, Math.PI * 2)
    }
    g.rect(40 - grow, 180 - grow, 430 + grow * 2, 40 + grow * 2)
  }
  // 描边：整个形状外扩一圈
  shape(5)
  g.fillStyle = '#7FA2D6'
  g.fill()
  shape(0)
  g.fillStyle = '#FFFFFF'
  g.fill()
  // 下半截的影
  g.save()
  shape(0)
  g.clip()
  g.fillStyle = '#C6DAF4'
  g.beginPath()
  g.moveTo(0, 175)
  for (let x = 0; x <= W; x += 32) g.quadraticCurveTo(x + 16, 160, x + 32, 175)
  g.lineTo(W, H)
  g.lineTo(0, H)
  g.fill()
  g.restore()
  cloudTex = new THREE.CanvasTexture(c)
  cloudTex.colorSpace = THREE.SRGBColorSpace
  return cloudTex
}

export function Sky() {
  const mat = useMemo(() => skyMaterial(), [])
  const clouds = useMemo(() => {
    const out: { p: [number, number, number]; s: number; flip: boolean }[] = []
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3
      const d = 70 + (i % 3) * 12
      const y = 10 + ((i * 7) % 5) * 3.5
      out.push({
        p: [Math.sin(a) * d, y, -Math.cos(a) * d],
        s: 16 + (i % 4) * 5,
        flip: i % 2 === 0,
      })
    }
    return out
  }, [])
  const tex = cloudTexture()
  return (
    <group>
      <mesh material={mat} renderOrder={-10}>
        <sphereGeometry args={[150, 24, 12]} />
      </mesh>
      {clouds.map((c, i) => (
        <sprite key={i} position={c.p} scale={[c.flip ? -c.s : c.s, c.s * 0.5, 1]}>
          <spriteMaterial map={tex} fog={false} depthWrite={false} />
        </sprite>
      ))}
    </group>
  )
}

export const HORIZON_COLOR = SKY_HORIZON
