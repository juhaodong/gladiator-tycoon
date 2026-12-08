// 4 个稀有度。详见 docs/01-fighter-system.md §1 与 docs/07-data-tables.md §2。
// 抽取算法：滚 Random(40, 100)，从普通往后第一个 threshold >= r 命中。
// 实际概率 ≈ 50.8 / 32.8 / 11.5 / 4.9，与 GDD 设计意图一致。

export type RareType = '普通' | '优秀' | '天才' | '众神化身'

export interface Rare {
  type: RareType
  talent: number // 天赋数 = 技能槽数
  baseProperty: number // 6 项属性的 baseline
  baseWeapon: number // 7 项熟练度的 baseline
  threshold: number // 阈值匹配（命名沿用原型的 chance）
  baseValue: number // 估价 gold
  colorClass: string // tailwind 文字色板
  badgeClass: string // tailwind 标签底色
}

export const RARES: readonly Rare[] = [
  {
    type: '普通',
    talent: 1,
    baseProperty: 5,
    baseWeapon: 15,
    threshold: 70,
    baseValue: 20,
    colorClass: 'text-stone-300',
    badgeClass: 'bg-stone-700 text-stone-200',
  },
  {
    type: '优秀',
    talent: 2,
    baseProperty: 10,
    baseWeapon: 20,
    threshold: 90,
    baseValue: 100,
    colorClass: 'text-blood-600',
    badgeClass: 'bg-blood-700 text-parchment-100',
  },
  {
    type: '天才',
    talent: 3,
    baseProperty: 15,
    baseWeapon: 30,
    threshold: 97,
    baseValue: 500,
    colorClass: 'text-indigo-300',
    badgeClass: 'bg-indigo-900 text-indigo-100',
  },
  {
    type: '众神化身',
    talent: 4,
    baseProperty: 20,
    baseWeapon: 40,
    threshold: 100,
    baseValue: 2000,
    colorClass: 'text-bronze-400',
    badgeClass: 'bg-bronze-600 text-parchment-50',
  },
]

/** 抽稀有度时掷的骰子范围（含两端）。百科按它和 threshold 算各档的出现概率。 */
export const RARE_ROLL = { min: 40, max: 100 } as const

export function getRare(type: RareType): Rare {
  const r = RARES.find((x) => x.type === type)
  if (!r) throw new Error(`Unknown rare: ${type}`)
  return r
}
