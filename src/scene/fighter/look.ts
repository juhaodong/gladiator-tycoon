// 斗士的 3D 外观描述 —— 纯数据，从 Portrait + 档案派生。
//
// 3D 模型和 SVG 头像**吃同一份 Portrait**：肤色、发色、发型、胡子、头饰、文化布色
// 全部一致，所以详情页的头像和沙场上的小人是同一个人。
// 头像没管的东西（身形、护甲档次、性别体态）在这里从档案补上。

import type { RareType } from '../../data/rares'
import type { BeardStyle, HairStyle, Headgear } from '../../data/portraits'
import { PROP } from '../../data/properties'
import type { Portrait } from '../../domain/avatar/portrait'

/** 护甲档次：0 赤膊 · 1 皮带护具 · 2 青铜护臂护胫 · 3 整副胸甲 + 披风 */
export type ArmorTier = 0 | 1 | 2 | 3

export interface FighterLook {
  skin: string
  hair: string
  hairStyle: HairStyle
  beard: BeardStyle
  headgear: Headgear
  /** 文化布色：腰布、披风、盾面 */
  cloth: string
  /** 稀有度点缀色：盔缨、腰带扣 */
  accent: string
  female: boolean
  /** 横向粗壮系数 0.86 ~ 1.24，体质越高越壮 */
  bulk: number
  /** 身高系数 0.92 ~ 1.1 */
  height: number
  armor: ArmorTier
  scar: boolean
  /** 动作相位 0~1：一群人站着不会同步晃 */
  phase: number
  /** 精神头 0~1：蛮族、高卢人站不住，东方人、希腊人稳如山 */
  energy: number
  /** 文化名（决定脸的骨相：眼型、鼻型、眉骨、下颌） */
  culture?: string
  /** 阵营：我方蓝、敌方红。空 = 不分阵营（用文化布色） */
  team?: 'blue' | 'red'
}

/** 各文化的精神头（纯表现）。没列的取 0.5 */
const CULTURE_ENERGY: Record<string, number> = {
  蛮族: 0.95,
  高卢: 0.85,
  耶阿特: 0.85,
  斯拉夫: 0.7,
  哥特: 0.65,
  北非: 0.7,
  不列颠: 0.55,
  罗马: 0.5,
  波斯: 0.45,
  埃及: 0.35,
  汉: 0.35,
  希腊: 0.3,
  东方: 0.2,
  日本: 0.25,
}

const ARMOR_BY_RARE: Record<string, ArmorTier> = {
  普通: 0,
  优秀: 1,
  天才: 2,
  众神化身: 3,
}

/** 不用 RNG：从字符串哈希出 0~1，同一个人永远同一个身高 */
function unitHash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return ((h >>> 0) % 10000) / 10000
}

export interface LookSource {
  id: string
  portrait: Portrait
  rare: RareType | string
  properties: readonly number[]
  female: boolean
  cultureName?: string
}

export function lookOf(src: LookSource): FighterLook {
  const p = src.portrait
  const con = src.properties[PROP.CON] ?? 15
  // 体型差拉开：小个子精瘦、大块头宽一圈，一排人站着远看也分得出谁是谁
  const bulk = Math.min(1.24, Math.max(0.86, 0.8 + con / 70))
  return {
    skin: p.skin,
    hair: p.hair,
    hairStyle: p.hairStyle,
    beard: p.beard,
    headgear: p.headgear,
    cloth: p.cloth,
    accent: p.ring,
    female: src.female,
    bulk: src.female ? bulk * 0.92 : bulk,
    height: (src.female ? 0.92 : 0.94) + unitHash(src.id) * 0.16,
    armor: ARMOR_BY_RARE[src.rare] ?? 0,
    scar: p.scar,
    culture: src.cultureName,
    phase: unitHash(src.id + '#phase'),
    energy: Math.min(
      1,
      Math.max(
        0,
        (CULTURE_ENERGY[src.cultureName ?? ''] ?? 0.5) + (unitHash(src.id + '#e') - 0.5) * 0.3,
      ),
    ),
  }
}
