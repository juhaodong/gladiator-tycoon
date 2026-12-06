// 风格化卡通渲染的材质：分段光照 + 色调偏移 + 菲涅尔边缘光 + 金属硬高光 + 反向外壳描边。
//
// 全部在 shader 里现算，不加载任何贴图文件：
//   · 光照分三段（暗 / 中 / 亮，按法线与太阳夹角硬分界），暗部偏冷紫、亮部偏暖黄、交界带一点红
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

/** MeshToonMaterial 要一张 ramp；真正的分段在 TOON_FRAGMENT 里按法线重算，这张只是占位的三格 */
export function toonRamp(): THREE.DataTexture {
  if (ramp) return ramp
  const v = [60, 150, 255]
  const data = new Uint8Array(v.flatMap((x) => [x, x, x, 255]))
  ramp = new THREE.DataTexture(data, v.length, 1, THREE.RGBAFormat)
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
  // 受击闪白：rgb = 颜色 × 强度，直接加在最后的颜色上（卡通着色把 emissive 吃掉了，所以自己加）
  const flash = { value: new THREE.Vector3() }
  const body = new THREE.MeshToonMaterial({
    vertexColors: true,
    gradientMap: toonRamp(),
    side: THREE.DoubleSide,
  })
  body.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = { value: RIM_COLOR }
    shader.uniforms.uSil = SILHOUETTE
    shader.uniforms.uFlash = flash
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float aMetal;\nattribute vec3 aAxis;\nvarying float vMetal;\nvarying vec3 vAxis;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMetal = aMetal;')
      .replace('#include <skinnormal_vertex>', SKIN_AXIS)
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform vec3 uRim;\nuniform float uSil;\nuniform vec3 uFlash;\nvarying float vMetal;\nvarying vec3 vAxis;',
      )
      .replace('#include <opaque_fragment>', TOON_FRAGMENT + '\n#include <opaque_fragment>')
  }
  body.userData.flash = flash
  body.customProgramCacheKey = () => 'gt-toon-3'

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

// 光照分段直接按法线和太阳方向算（人身上不接收投影，自阴影的锯齿会把 ramp 打成一圈圈色带）：
//   暗（背光，冷紫）· 中 · 亮（正对太阳，暖）三段，外加交界处一条窄的偏红带。
// 三档整体压暗（中间档 ≈ 本色 × 0.5，线性空间）：人物中间调要比沙地暗 25% 以上，灰度图里才不融进地面。
// 皮肤、布、皮革没有任何镜面高光；只有金属有一块小而硬的高光，颜色按金属种类（vMetal：1 铁 2 青铜 3 金 4 发光纹）。
const TOON_FRAGMENT = /* glsl */ `
{
  vec3 N = normalize(normal);
  vec3 V = normalize(vViewPosition);
  vec3 base = diffuseColor.rgb;
  float dl = 0.0;
  vec3 L = vec3(0.0, 1.0, 0.0);
  #if NUM_DIR_LIGHTS > 0
    L = directionalLights[0].direction;
    dl = dot(N, L);
  #endif
  float litT = smoothstep(0.0, 0.04, dl);
  float hiT = smoothstep(0.58, 0.62, dl);
  vec3 dark = base * vec3(0.27, 0.24, 0.38);
  vec3 mid = base * vec3(0.49, 0.43, 0.37);
  vec3 col = mix(dark, mid, litT) * (1.0 + 0.14 * hiT);
  // 明暗交界：一条窄的偏红暖带（假的次表面散射）
  float term = smoothstep(-0.02, 0.02, dl) * (1.0 - smoothstep(0.08, 0.13, dl));
  col += base * vec3(0.22, 0.04, 0.0) * term;
  if (vMetal > 0.5) {
    // 代码画的 matcap：法线朝上亮、朝下暗
    float env = smoothstep(-0.35, 0.55, N.y);
    col *= mix(0.7, 1.3, env);
    vec3 spec = vMetal < 1.5 ? vec3(0.79, 0.85, 0.91)
      : vMetal < 2.5 ? vec3(1.0, 0.69, 0.25)
      : vec3(1.0, 0.87, 0.43);
    // 各向异性的硬高光：沿零件的长轴拉成一条（圆柱是竖条、盔顶是一道弧），不是一个圆点
    vec3 H = normalize(L + V);
    vec3 A = normalize(vAxis + vec3(1e-4));
    vec3 Np = normalize(N - dot(N, A) * A + vec3(1e-4));
    vec3 Hp = normalize(H - dot(H, A) * A + vec3(1e-4));
    float sp = smoothstep(0.965, 0.985, dot(Np, Hp)) * smoothstep(0.55, 0.8, dot(N, H)) * litT;
    col = mix(col, spec, sp * 0.85);
    if (vMetal > 3.5) col = base * 1.6; // 众神化身的发光纹：亮过阈值，Bloom 会让它泛光
  }
  // 边缘光：背光一侧一条细线，天光色
  float fr = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.5);
  float line = smoothstep(0.5, 0.62, fr);
  float back = 1.0 - smoothstep(-0.1, 0.25, dl);
  col += uRim * 0.35 * line * back;
  col += uFlash;
  outgoingLight = mix(col, vec3(0.0), uSil);
}
`

// 零件长轴跟着骨骼转到视空间（片元里用它把高光拉长）
const SKIN_AXIS = /* glsl */ `
#include <skinnormal_vertex>
vec3 axisObj = aAxis;
#ifdef USE_SKINNING
  axisObj = (skinMatrix * vec4(aAxis, 0.0)).xyz;
#endif
vAxis = normalize(normalMatrix * axisObj);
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
