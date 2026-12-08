// 3D 立绘的「本人长相」：性别选底模，肖像（domain/avatar/portrait）里的肤色、发色染到底模上。
// 斗士的 SVG 肖像和 3D 立绘因此是同一个人。

import type { Fighter } from '../../models/Fighter'
import { portraitOf } from '../../domain/avatar/portrait'

/**
 * 肖像肤色（绝对色，#e8c4a4 … #6b4023）→ 乘到底模皮肤上的颜色。
 * 底模皮肤原色偏瓷白，直接乘绝对色会整个发灰发暗，所以按亮度在「白皙」和「深棕」两档乘色之间插值，
 * 色相取肖像色本身（偏黄 / 偏红）。
 */
export function skinTint(hex: string): string {
  const n = parseInt(hex.slice(1), 16)
  const r = (n >> 16) / 255
  const g = ((n >> 8) & 255) / 255
  const b = (n & 255) / 255
  const lum = 0.3 * r + 0.59 * g + 0.11 * b
  // 肖像里最白 0.8、最深 0.3 左右 → 0 白皙 .. 1 深
  const t = Math.min(1, Math.max(0, (0.8 - lum) / 0.48))
  const light = [1.0, 0.93, 0.86]
  const dark = [0.64, 0.46, 0.34]
  const mix = light.map((l, i) => l + (dark[i] - l) * t)
  // 色相：肖像色相对灰度的偏移，压一半
  const hue = [r, g, b].map((c) => 1 + ((c - lum) / Math.max(lum, 0.1)) * 0.25)
  const out = mix.map((m, i) => Math.round(Math.min(1, m * hue[i]) * 255))
  return `#${out.map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

export interface HeroLook {
  female: boolean
  look: { skin: string; hair: string }
}

export function heroLookOf(f: Fighter): HeroLook {
  const p = portraitOf(f)
  return { female: f.gender === '她', look: { skin: skinTint(p.skin), hair: p.hair } }
}
