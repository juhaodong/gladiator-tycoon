// 从斗士档案派生一张"脸" —— 纯函数，同一个斗士永远长同一个样。
// 只产出描述（颜色 / 形状枚举），SVG 的画法在 components/FighterAvatar.tsx。

import {
  HAIR_COLORS,
  RARE_PORTRAIT_ACCENT,
  SKIN_TONES,
  getCultureLook,
  type BeardStyle,
  type EyeShape,
  type HairStyle,
  type Headgear,
} from '../../data/portraits'
import { PROP } from '../../data/properties'
import type { Fighter } from '../../models/Fighter'
import { hashSeed } from '../rng'

export interface Portrait {
  skin: string
  hair: string
  hairStyle: HairStyle
  beard: BeardStyle
  headgear: Headgear
  eyes: EyeShape
  /** 眉毛斜度：直觉/意志高的人眉压得低 */
  brow: number
  /** 脸宽系数 0.9-1.1，体质越高脸越方 */
  jaw: number
  scar: boolean
  earring: boolean
  cloth: string
  ring: string
  bg: string
}

const HAIR_KEYS = Object.keys(HAIR_COLORS) as (keyof typeof HAIR_COLORS)[]

/** 从一个 32-bit 种子里连续取无关的小随机数（不引入 Rng 实例，纯算术） */
function pickFrom<T>(seed: number, salt: number, arr: readonly T[]): T {
  const h = hashSeed(`${seed}:${salt}`)
  return arr[h % arr.length]
}

function unit(seed: number, salt: number): number {
  return (hashSeed(`${seed}#${salt}`) % 1000) / 1000
}

export function portraitOf(f: Fighter): Portrait {
  const seed = hashSeed(`${f.id}|${f.name}${f.familyName}`)
  const look = getCultureLook(f.cultureName)

  const skinKey = pickFrom(seed, 1, look.skins)
  const hairKey = pickFrom(seed, 2, look.hairs.length > 0 ? look.hairs : HAIR_KEYS)
  let hairStyle = pickFrom(seed, 3, look.hairStyles)
  const headgear = pickFrom(seed, 4, look.headgears)

  // 女性斗士不剃光头也不留胡子
  const female = f.gender === '她'
  if (female && (hairStyle === 'bald' || hairStyle === 'mohawk')) hairStyle = 'long'

  const beard: BeardStyle = female
    ? 'none'
    : pickFrom<BeardStyle>(seed, 5, ['none', 'stubble', 'stubble', 'goatee', 'full'])

  // 眼神跟性格属性挂钩，看着更像"这个人"
  const wis = f.properties[PROP.WIS]
  const wil = f.properties[PROP.WIL]
  const int = f.properties[PROP.INT]
  const eyes: EyeShape = wil >= 24 ? 'fierce' : wis >= 24 ? 'narrow' : int >= 24 ? 'wide' : 'calm'

  const con = f.properties[PROP.CON]
  const cha = f.properties[PROP.CHA]
  const accent = RARE_PORTRAIT_ACCENT[f.rare] ?? RARE_PORTRAIT_ACCENT['普通']

  return {
    skin: SKIN_TONES[skinKey],
    hair: HAIR_COLORS[hairKey],
    hairStyle,
    beard,
    headgear,
    eyes,
    brow: (wil - 15) / 30, // -0.5 ~ +0.5
    jaw: 0.92 + Math.min(0.18, con / 200),
    // 老兵脸上有刀疤；魅力高的反而干净
    scar: unit(seed, 6) < 0.3 + Math.max(0, (20 - cha) / 100),
    earring: unit(seed, 7) < 0.25,
    cloth: look.cloth,
    ring: accent.ring,
    bg: accent.bg,
  }
}
