// 后期：调色 + 暗角 + SMAA（+ 高画质的轻微泛光）。一个 EffectComposer，效果合并成尽量少的 pass。
//
// 调色是代码写的一条曲线（等价于一张 LUT）：轻微冷暖分离，对比 +10%，饱和 +12%，暗角很轻。省电档只留调色 + 暗角 + SMAA，描边和边缘光在材质里，不受影响。

import { Bloom, EffectComposer, SMAA, Vignette, wrapEffect } from '@react-three/postprocessing'
import { BlendFunction, Effect } from 'postprocessing'

const GRADE = /* glsl */ `
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = inputColor.rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // 冷暖分离：暗部青紫、亮部暖金
  vec3 coolShadow = vec3(0.94, 0.96, 1.05);
  vec3 warmHigh = vec3(1.03, 1.0, 0.96);
  c *= mix(coolShadow, warmHigh, smoothstep(0.08, 0.55, l));
  // 对比 +10%（绕中灰）
  c = (c - 0.18) * 1.1 + 0.18;
  // 饱和 +12%：二次元要干净明亮
  float l2 = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l2), c, 1.12);
  outputColor = vec4(max(c, 0.0), inputColor.a);
}
`

class GradeEffectImpl extends Effect {
  constructor() {
    super('GradeEffect', GRADE, { blendFunction: BlendFunction.NORMAL })
  }
}

const Grade = wrapEffect(GradeEffectImpl)

export function PostFX({ high }: { high: boolean }) {
  return high ? (
    <EffectComposer multisampling={0}>
      <Grade />
      <Bloom luminanceThreshold={0.85} intensity={0.35} mipmapBlur />
      <Vignette offset={0.45} darkness={0.28} />
      <SMAA />
    </EffectComposer>
  ) : (
    <EffectComposer multisampling={0}>
      <Grade />
      <Vignette offset={0.45} darkness={0.28} />
      <SMAA />
    </EffectComposer>
  )
}
