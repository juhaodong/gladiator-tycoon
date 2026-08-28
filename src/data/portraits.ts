// 头像素材表：肤色 / 发色 / 各文化的头饰与配色。
// 头像是程序化 SVG（无位图资源），descriptor 由 domain/avatar/portrait.ts 从斗士 id 派生。
// 详见 docs/07-data-tables.md §12。

export type HairStyle = 'short' | 'long' | 'bun' | 'braids' | 'bald' | 'mohawk'
export type BeardStyle = 'none' | 'stubble' | 'goatee' | 'full'
export type Headgear =
  | 'none'
  | 'roman'
  | 'crested'
  | 'hood'
  | 'circlet'
  | 'horned'
  | 'turban'
  | 'mask'
export type EyeShape = 'calm' | 'fierce' | 'narrow' | 'wide'

export const SKIN_TONES = {
  pale: '#e8c4a4',
  fair: '#dcae8a',
  olive: '#c08d63',
  tan: '#a97244',
  bronze: '#8d5a30',
  dark: '#6b4023',
} as const

export const HAIR_COLORS = {
  black: '#221a14',
  darkBrown: '#3b2717',
  brown: '#5a3a1e',
  auburn: '#7a3315',
  blond: '#b98a3e',
  ash: '#8d8577',
  grey: '#a9a29a',
} as const

export type SkinToneKey = keyof typeof SKIN_TONES
export type HairColorKey = keyof typeof HAIR_COLORS

export interface CultureLook {
  skins: readonly SkinToneKey[]
  hairs: readonly HairColorKey[]
  hairStyles: readonly HairStyle[]
  headgears: readonly Headgear[]
  /** 披风 / 布料的文化色 */
  cloth: string
}

const DEFAULT_LOOK: CultureLook = {
  skins: ['fair', 'olive', 'tan'],
  hairs: ['brown', 'darkBrown', 'black'],
  hairStyles: ['short', 'long'],
  headgears: ['none', 'circlet'],
  cloth: '#6b6257',
}

export const CULTURE_LOOKS: Record<string, CultureLook> = {
  罗马: {
    skins: ['fair', 'olive'],
    hairs: ['darkBrown', 'black', 'brown'],
    hairStyles: ['short'],
    headgears: ['roman', 'crested', 'none'],
    cloth: '#8a1c1c',
  },
  高卢: {
    skins: ['pale', 'fair'],
    hairs: ['blond', 'auburn', 'brown'],
    hairStyles: ['long', 'braids', 'mohawk'],
    headgears: ['none', 'horned'],
    cloth: '#3f5c3a',
  },
  不列颠: {
    skins: ['pale', 'fair'],
    hairs: ['auburn', 'ash', 'brown'],
    hairStyles: ['long', 'braids'],
    headgears: ['hood', 'none'],
    cloth: '#4a5a68',
  },
  蛮族: {
    skins: ['pale', 'fair', 'tan'],
    hairs: ['ash', 'blond', 'darkBrown'],
    hairStyles: ['mohawk', 'long', 'bald'],
    headgears: ['horned', 'none'],
    cloth: '#5a4326',
  },
  东方: {
    skins: ['fair', 'olive'],
    hairs: ['black'],
    hairStyles: ['bun', 'long'],
    headgears: ['none', 'circlet'],
    cloth: '#2f4f6b',
  },
  埃及: {
    skins: ['bronze', 'tan', 'dark'],
    hairs: ['black'],
    hairStyles: ['bald', 'short'],
    headgears: ['turban', 'circlet'],
    cloth: '#c08a3e',
  },
  希腊: {
    skins: ['fair', 'olive'],
    hairs: ['darkBrown', 'black', 'brown'],
    hairStyles: ['short', 'long'],
    headgears: ['crested', 'circlet', 'none'],
    cloth: '#3d6b7a',
  },
  波斯: {
    skins: ['olive', 'tan', 'bronze'],
    hairs: ['black', 'darkBrown'],
    hairStyles: ['long', 'short'],
    headgears: ['turban', 'none'],
    cloth: '#6b2f6b',
  },
  斯拉夫: {
    skins: ['pale', 'fair'],
    hairs: ['ash', 'blond', 'grey'],
    hairStyles: ['long', 'braids'],
    headgears: ['hood', 'none'],
    cloth: '#4f5f74',
  },
  哥特: {
    skins: ['pale', 'fair'],
    hairs: ['darkBrown', 'ash', 'black'],
    hairStyles: ['long', 'bald'],
    headgears: ['hood', 'horned'],
    cloth: '#3a3340',
  },
  耶阿特: {
    skins: ['pale', 'fair'],
    hairs: ['blond', 'auburn', 'ash'],
    hairStyles: ['braids', 'mohawk', 'long'],
    headgears: ['horned', 'none'],
    cloth: '#2f5a5a',
  },
  北非: {
    skins: ['bronze', 'dark', 'tan'],
    hairs: ['black', 'darkBrown'],
    hairStyles: ['short', 'braids', 'bald'],
    headgears: ['turban', 'hood'],
    cloth: '#a8642a',
  },
  汉: {
    skins: ['fair', 'olive'],
    hairs: ['black'],
    hairStyles: ['bun'],
    headgears: ['circlet', 'none'],
    cloth: '#7a2733',
  },
  日本: {
    skins: ['fair', 'pale'],
    hairs: ['black'],
    hairStyles: ['bun', 'short'],
    headgears: ['mask', 'none'],
    cloth: '#2b2b33',
  },
}

export function getCultureLook(cultureName: string): CultureLook {
  return CULTURE_LOOKS[cultureName] ?? DEFAULT_LOOK
}

/** 稀有度 → 头像边框与背景的强调色（和 rares.ts 的 tailwind class 对应的十六进制） */
export const RARE_PORTRAIT_ACCENT: Record<string, { ring: string; bg: string }> = {
  普通: { ring: '#57534e', bg: '#292524' },
  优秀: { ring: '#8a1c1c', bg: '#2b1a1a' },
  天才: { ring: '#818cf8', bg: '#1e1b33' },
  众神化身: { ring: '#c08a3e', bg: '#33280f' },
}
