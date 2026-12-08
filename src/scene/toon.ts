// 二次元赛璐璐材质：二分明暗 + 手挑阴影色 + 暗部屏幕排线 + 双色硬边光 + 金属高光带 + 描边。
//
// 全部在 shader 里现算，不加载任何贴图文件：
//   · 明暗只有两档、硬边。亮面 = 顶点色（材质本色），暗面 = 顶点属性 aShade（每种材质手挑的阴影色，
//     不是本色压暗：皮肤暗面偏红，蓝布暗面偏紫……由 rig.ts 烘焙时按材质种类算好）
//   · 暗面叠一层屏幕空间的斜排线（漫画签名）。强度 uHatch 由 FighterModel 按人物在屏幕上的像素高度给：
//     人小于 60px 时为 0，远处自动淡出
//   · 边缘光：亮面一侧一道暖白硬边光，暗面一侧一道阵营色的冷光（uTeam）
//   · 金属：二分明暗 + 一条沿零件长轴拉长的硬高光带；发光纹直接亮过 Bloom 阈值
//   · 头发：一道「天使环」—— 视空间里法线朝上那一圈的硬边亮带
//   · 描边：同一份几何体沿法线在屏幕空间外扩，只画背面。颜色 = 阴影色再压暗，不用纯黑
//
// 剪影模式（工坊 ?silhouette=1）：uSil = 1 时整个人输出纯黑，用来做 48px 剪影测试。

import * as THREE from 'three'

/** 屏幕像素尺寸（绘制缓冲区），描边厚度按它换算。SceneCanvas 每帧更新 */
export const RESOLUTION = { value: new THREE.Vector2(1280, 720) }
/** 描边厚度（像素，外轮廓）：2.5 CSS 像素，高 DPI 下按像素比放大 */
export const OUTLINE_PX = { value: 2.5 }
/** 排线间距（绘制缓冲区像素）：随像素比放大，手机和桌面看起来一样密 */
export const HATCH_PX = { value: 5 }
/** 全局剪影开关 */
export const SILHOUETTE = { value: 0 }

/** 阵营冷光色：我方钴蓝、敌方朱红，提亮一档 */
export const TEAM_RIM = { blue: '#7FA6FF', red: '#FF7A7E' } as const

export interface FighterMaterials {
  body: THREE.ShaderMaterial
  outline: THREE.ShaderMaterial
}

/** 一个斗士独占的一套材质（受击闪白、死后淡出、排线强度、阵营冷光只影响他一个人） */
export function fighterMaterials(teamRim = '#9FC4FF'): FighterMaterials {
  const body = new THREE.ShaderMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    lights: true,
    fog: true,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.lights,
      THREE.UniformsLib.fog,
      {
        uSil: { value: 0 },
        uFlash: { value: new THREE.Vector3() },
        uTeam: { value: new THREE.Color(teamRim) },
        uHatch: { value: 1 },
        uHatchPx: { value: 5 },
        uOpacity: { value: 1 },
      },
    ]),
    vertexShader: BODY_VERTEX,
    fragmentShader: BODY_FRAGMENT,
  })
  // 全局开关共享同一个对象：改一处，所有人跟着变
  body.uniforms.uSil = SILHOUETTE
  body.uniforms.uHatchPx = HATCH_PX
  body.userData.flash = body.uniforms.uFlash

  const outline = new THREE.ShaderMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    transparent: false,
    uniforms: {
      uRes: RESOLUTION,
      uPx: OUTLINE_PX,
      uSil: SILHOUETTE,
      uOpacity: { value: 1 },
      uScale: { value: 1 },
    },
    vertexShader: OUTLINE_VERTEX,
    fragmentShader: OUTLINE_FRAGMENT,
  })
  return { body, outline }
}

const BODY_VERTEX = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
#include <fog_pars_vertex>
attribute float aMetal;
attribute vec3 aAxis;
attribute vec3 aShade;
varying float vMetal;
varying vec3 vAxis;
varying vec3 vNormal;
varying vec3 vViewPosition;
varying vec3 vCol;
varying vec3 vShade;
void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  vec3 axisObj = aAxis;
  #ifdef USE_SKINNING
    axisObj = (skinMatrix * vec4(aAxis, 0.0)).xyz;
  #endif
  vAxis = normalize(normalMatrix * axisObj);
  vNormal = normalize(normalMatrix * objectNormal);
  #include <begin_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  #include <fog_vertex>
  vViewPosition = -mvPosition.xyz;
  vMetal = aMetal;
  vCol = color;
  vShade = aShade;
}
`

// 光照：只取第一盏方向光（太阳）的方向，硬分亮 / 暗两档
const BODY_FRAGMENT = /* glsl */ `
#include <common>
#include <lights_pars_begin>
#include <fog_pars_fragment>
uniform float uSil;
uniform vec3 uFlash;
uniform vec3 uTeam;
uniform float uHatch;
uniform float uHatchPx;
uniform float uOpacity;
varying float vMetal;
varying vec3 vAxis;
varying vec3 vNormal;
varying vec3 vViewPosition;
varying vec3 vCol;
varying vec3 vShade;
void main() {
  vec3 N = normalize(vNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(vViewPosition);
  vec3 L = vec3(0.0, 1.0, 0.0);
  #if NUM_DIR_LIGHTS > 0
    L = directionalLights[0].direction;
  #endif
  float dl = dot(N, L);
  // 脸（aMetal = 6）：明暗交界往背光侧推，脸大部分是亮的，暗面只剩远侧一条
  if (vMetal > 5.5) dl += 0.55;
  // 钢（aMetal = 1）：刀刃大部分是亮钢色，暗面只剩背光的一条棱
  else if (vMetal > 0.5 && vMetal < 1.5) dl += 0.45;
  float lit = smoothstep(-0.02, 0.02, dl);
  vec3 col = mix(vShade, vCol, lit);
  float shadowAmt = 1.0 - lit;

  if (vMetal > 5.5) {
    // 脸：不加别的
  } else if (vMetal > 4.5) {
    // 头发：天使环 —— 视空间法线 y 落在一圈窄带里，亮面才有
    float ring = smoothstep(0.42, 0.46, N.y) * (1.0 - smoothstep(0.6, 0.64, N.y));
    col = mix(col, vCol * 1.55 + vec3(0.08), ring * lit * 0.9);
  } else if (vMetal > 3.5) {
    col = vCol * 1.7; // 众神化身的发光纹：亮过阈值，Bloom 让它泛光
    shadowAmt = 0.0;
  } else if (vMetal > 0.5) {
    vec3 spec = vMetal < 1.5 ? vec3(0.9, 0.95, 1.0)
      : vMetal < 2.5 ? vec3(1.0, 0.85, 0.54)
      : vec3(1.0, 0.94, 0.69);
    // 沿零件长轴拉长的硬高光带（圆柱是竖条、盔顶是一道弧）
    vec3 H = normalize(L + V);
    vec3 A = normalize(vAxis + vec3(1e-4));
    vec3 Np = normalize(N - dot(N, A) * A + vec3(1e-4));
    vec3 Hp = normalize(H - dot(H, A) * A + vec3(1e-4));
    float d = dot(Np, Hp);
    float band1 = step(0.975, d) * step(0.45, dot(N, H));
    // 第二条细带：反射天空的一道冷光，在暗面也有
    float band2 = step(0.992, dot(Np, normalize(V + vec3(0.0, 0.9, 0.0)))) * 0.6;
    col = mix(col, spec, max(band1 * lit, band2 * 0.7));
  }

  // 暗面排线：屏幕空间 45°，线宽约 1.2 像素
  float h = mod(gl_FragCoord.x + gl_FragCoord.y, uHatchPx);
  float lineMask = 1.0 - smoothstep(0.6, 1.6, h);
  col = mix(col, vShade * 0.42, lineMask * shadowAmt * uHatch * 0.75);

  // 边缘光：只在朝着光的那一侧外轮廓上留一道细的暖白硬边（不是每条轮廓都描白线）；
  // 背着光的那一侧外轮廓是一道细的阵营冷光
  float fr = 1.0 - clamp(dot(N, V), 0.0, 1.0);
  float edge = step(0.87, fr);
  float toLight = dot(normalize(N.xy + vec2(1e-4)), normalize(L.xy + vec2(1e-4)));
  col = mix(col, vec3(1.0, 0.96, 0.86), edge * lit * step(0.35, toLight) * smoothstep(0.25, 0.5, dl) * 0.75);
  col = mix(col, uTeam, edge * shadowAmt * step(toLight, -0.35) * 0.6);

  col += uFlash;
  gl_FragColor = vec4(mix(col, vec3(0.0), uSil), uOpacity);
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`

const OUTLINE_VERTEX = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
attribute vec3 aShade;
uniform vec2 uRes;
uniform float uPx;
uniform float uScale;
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
  if (len > 1e-5) gl_Position.xy += d / len * uPx * uScale * 2.0 / uRes * gl_Position.w;
  vCol = aShade;
}
`

const OUTLINE_FRAGMENT = /* glsl */ `
uniform float uSil;
uniform float uOpacity;
varying vec3 vCol;
void main() {
  // 阴影色再压暗，偏一点墨紫
  vec3 ink = vCol * vec3(0.32, 0.28, 0.34) + vec3(0.012, 0.008, 0.02);
  gl_FragColor = vec4(mix(ink, vec3(0.0), uSil), uOpacity);
  #include <colorspace_fragment>
}
`

/**
 * 每种材质的阴影色：手挑规则，不是本色压暗。
 *   皮肤：色相往红偏 15°、降饱和、明度 ×0.8 —— #F2C6A0 → 约 #C98272
 *   布 / 头发 / 皮革：色相往蓝紫偏 6°、明度 ×0.55 —— 蓝布 #3D6FD1 → 约 #23366E
 *   金属：明度 ×0.5，略偏冷
 * 在 sRGB 空间算（设计稿的颜色都是 sRGB）。
 */
export function shadeOf(c: THREE.Color, kind: string): THREE.Color {
  const hsl = { h: 0, s: 0, l: 0 }
  c.getHSL(hsl, THREE.SRGBColorSpace)
  const out = new THREE.Color()
  if (kind === 'skin') {
    out.setHSL((hsl.h - 15 / 360 + 1) % 1, hsl.s * 0.62, hsl.l * 0.79, THREE.SRGBColorSpace)
  } else if (kind === 'metal' || kind === 'polished') {
    out.setHSL(hsl.h + (0.62 - hsl.h) * 0.08, hsl.s * 0.9, hsl.l * 0.5, THREE.SRGBColorSpace)
  } else if (kind === 'glow') {
    out.copy(c)
  } else {
    // 往 250°（蓝紫）方向偏 6°
    const target = 250 / 360
    let dh = target - hsl.h
    if (dh > 0.5) dh -= 1
    if (dh < -0.5) dh += 1
    const h = (hsl.h + Math.sign(dh) * Math.min(Math.abs(dh), 6 / 360) + 1) % 1
    out.setHSL(h, Math.min(1, hsl.s * 0.9), hsl.l * 0.55, THREE.SRGBColorSpace)
  }
  return out
}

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
