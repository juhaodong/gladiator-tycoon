// 风格化卡通渲染的材质：分段光照 + 色调偏移 + 菲涅尔边缘光 + 金属硬高光 + 反向外壳描边。
//
// 全部在 shader 里现算，不加载任何贴图文件：
//   · 光照分三段（代码生成的 3 格 ramp，NearestFilter），暗部偏冷紫、亮部偏暖黄、交界带一点红
//     —— 假的次表面散射，皮肤一下就有「肉」的感觉
//   · 边缘光是一项 fresnel，任何角度都有，比再加一盏灯便宜
//   · 金属（青铜、铁、金）：一条 step 过的硬高光带 + 按法线朝向的明暗（相当于代码画的 matcap）
//   · 颜色全在顶点色里：一个斗士整个人只有一份材质，一个 draw call
//   · 描边：同一份几何体沿法线在屏幕空间外扩固定像素，只画背面。颜色 = 本色 × 0.3，不用纯黑
//
// 剪影模式（工坊 ?silhouette=1）：uSil = 1 时整个人输出纯黑，用来做 48px 剪影测试。

import * as THREE from 'three'

/** 屏幕像素尺寸（绘制缓冲区），描边厚度按它换算。SceneCanvas 每帧更新 */
export const RESOLUTION = { value: new THREE.Vector2(1280, 720) }
/** 描边厚度（像素）：手机 1.5~2px，桌面高 DPI 下按像素比放大 */
export const OUTLINE_PX = { value: 2 }
/** 全局剪影开关 */
export const SILHOUETTE = { value: 0 }

/** 场景天光色，用作边缘光 */
export const RIM_COLOR = new THREE.Color('#9FC4FF')

let ramp: THREE.DataTexture | null = null

/** 三段光照：暗 / 中 / 亮。只有三个像素，最近邻采样 = 硬分界 */
export function toonRamp(): THREE.DataTexture {
  if (ramp) return ramp
  const data = new Uint8Array([60, 60, 60, 255, 150, 150, 150, 255, 255, 255, 255, 255])
  ramp = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat)
  ramp.minFilter = THREE.NearestFilter
  ramp.magFilter = THREE.NearestFilter
  ramp.generateMipmaps = false
  ramp.needsUpdate = true
  return ramp
}

export interface FighterMaterials {
  body: THREE.MeshToonMaterial
  outline: THREE.ShaderMaterial
}

/** 一个斗士独占的一套材质（受击泛红、死后淡出只影响他一个人） */
export function fighterMaterials(): FighterMaterials {
  const body = new THREE.MeshToonMaterial({
    vertexColors: true,
    gradientMap: toonRamp(),
    side: THREE.DoubleSide,
  })
  body.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = { value: RIM_COLOR }
    shader.uniforms.uSil = SILHOUETTE
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float aMetal;\nvarying float vMetal;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMetal = aMetal;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform vec3 uRim;\nuniform float uSil;\nvarying float vMetal;',
      )
      .replace('#include <opaque_fragment>', TOON_FRAGMENT + '\n#include <opaque_fragment>')
  }
  body.customProgramCacheKey = () => 'gt-toon-1'

  const outline = new THREE.ShaderMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    transparent: false,
    uniforms: {
      uRes: RESOLUTION,
      uPx: OUTLINE_PX,
      uSil: SILHOUETTE,
      uOpacity: { value: 1 },
    },
    vertexShader: OUTLINE_VERTEX,
    fragmentShader: OUTLINE_FRAGMENT,
  })
  return { body, outline }
}

// outgoingLight 已经是三段光照的结果；这里按它相对本色的亮度重新上色
const TOON_FRAGMENT = /* glsl */ `
{
  vec3 N = normalize(normal);
  vec3 V = normalize(vViewPosition);
  vec3 base = diffuseColor.rgb;
  float baseLum = max(dot(base, vec3(0.299, 0.587, 0.114)), 1e-3);
  float k = dot(outgoingLight, vec3(0.299, 0.587, 0.114)) / baseLum;
  // 两段之间的过渡（ramp 已经是硬的，这里只决定冷暖）
  // k 的几档大约是：投影里 ~0.4、暗段 ~0.75、中段 ~1.3、亮段 ~2（取决于灯的强度，见 SceneCanvas）
  float litT = smoothstep(0.9, 1.05, k);
  vec3 dark = base * vec3(0.50, 0.46, 0.66);
  vec3 lit = base * vec3(1.06, 0.99, 0.86);
  vec3 col = mix(dark, lit, litT);
  // 交界带：一圈偏红的暖色
  float term = smoothstep(0.62, 0.8, k) * (1.0 - smoothstep(0.95, 1.15, k));
  col += base * vec3(0.22, 0.03, 0.0) * term;
  // 最亮一段再提一档
  col *= 1.0 + 0.14 * smoothstep(1.6, 1.7, k);
  if (vMetal > 0.5) {
    // 代码画的 matcap：法线朝上亮、朝下暗
    float env = smoothstep(-0.35, 0.55, N.y);
    col *= mix(0.55, 1.3, env);
    #if NUM_DIR_LIGHTS > 0
      vec3 H = normalize(directionalLights[0].direction + V);
      float sp = step(0.9, dot(N, H));
      col += sp * mix(base * 2.0, vec3(1.0, 0.94, 0.8), 0.6);
    #endif
  }
  float fr = 1.0 - clamp(dot(N, V), 0.0, 1.0);
  col = mix(col, col + uRim * 0.6, 0.35 * smoothstep(0.62, 0.78, fr));
  outgoingLight = mix(col, vec3(0.0), uSil);
}
`

const OUTLINE_VERTEX = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
uniform vec2 uRes;
uniform float uPx;
varying vec3 vCol;
void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  vec3 n = normalize(normalMatrix * objectNormal);
  vec2 d = (projectionMatrix * vec4(n, 0.0)).xy;
  float len = length(d);
  if (len > 1e-5) gl_Position.xy += d / len * uPx * 2.0 / uRes * gl_Position.w;
  vCol = color;
}
`

const OUTLINE_FRAGMENT = /* glsl */ `
uniform float uSil;
uniform float uOpacity;
varying vec3 vCol;
void main() {
  gl_FragColor = vec4(mix(vCol * 0.3, vec3(0.0), uSil), uOpacity);
  #include <colorspace_fragment>
}
`

let contactTex: THREE.CanvasTexture | null = null

/** 脚下的接触阴影：径向渐变的一张圆贴片，任何画质都开，脚不再悬空 */
export function contactShadowTexture(): THREE.CanvasTexture {
  if (contactTex) return contactTex
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(40,24,40,0.75)')
  grad.addColorStop(0.5, 'rgba(50,30,50,0.4)')
  grad.addColorStop(1, 'rgba(60,40,60,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  contactTex = new THREE.CanvasTexture(c)
  contactTex.colorSpace = THREE.SRGBColorSpace
  return contactTex
}
