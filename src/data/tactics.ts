// 战前军令（战斗策略）。点将时给每个出战的人下一道令，整场有效。
// 详见 docs/02 §9.1、docs/07 §19。
//
// 每一道令都是取舍，没有白给的：
//   死斗     —— 不许投降、下手更狠，看台沸腾、赢了声望 ×1.5；代价是打到最后一口气，死得也多
//   强攻     —— 伤害高、闪避低，更晚认输；观众爱看
//   标准     —— 原来的打法
//   稳守     —— 闪避高、伤害低，敌人不近身就原地等；看台嫌闷
//   游斗     —— 多走两步、远程一律边退边打（不需要「灵活脚步」）；伤害略低
//   见好就收 —— 血掉到一半就容易认输：保命、少受重伤，但每次投降照扣声望，赢了声望也打折
//
// id 是英文（像票价那样），name 是中文显示名；翻译在 i18n/messages/arena.ts 的 tactic.*。

export type TacticId =
  | 'standard'
  | 'deathmatch'
  | 'aggressive'
  | 'defensive'
  | 'skirmish'
  | 'cautious'

export interface TacticDef {
  id: TacticId
  name: string
  /**
   * 投降：never = 不许投降（规则型不会投，LLM 要投也会被引擎驳回）；
   * 否则 hp 低于 surrenderHp × 上限后每回合检定，`Random(0,50) + surrenderEase > 意志 × 2` 就认输。
   */
  surrender: 'never' | 'check'
  surrenderHp: number
  surrenderEase: number
  /** 整场伤害倍率（作为一条 modifier 挂上，和技能的倍率相乘） */
  damageMult: number
  /** 被攻击时闪避判定的加减（命中 vs 闪避那一掷，单位同 hitProb） */
  evade: number
  /** 每回合移动点加减 */
  move: number
  /** 远程时边退边打（等同「灵活脚步」） */
  kite: boolean
  /** 敌人在 holdRadius 格内、又还够不着时，原地等他上来（最多连等 holdMax 次） */
  hold: boolean
  /** 看台入场情绪加减：所有上场的人取平均后加到起始情绪上 */
  crowdMood: number
  /** 胜利声望倍率：己方出战的人取平均，只乘胜利那一份 */
  prestigeMult: number
}

export const TACTIC_ORDER: readonly TacticId[] = [
  'standard',
  'deathmatch',
  'aggressive',
  'defensive',
  'skirmish',
  'cautious',
]

export const TACTICS: Record<TacticId, TacticDef> = {
  standard: {
    id: 'standard',
    name: '照常',
    surrender: 'check',
    surrenderHp: 0.3,
    surrenderEase: 0,
    damageMult: 1,
    evade: 0,
    move: 0,
    kite: false,
    hold: false,
    crowdMood: 0,
    prestigeMult: 1,
  },
  deathmatch: {
    id: 'deathmatch',
    name: '死斗',
    surrender: 'never',
    surrenderHp: 0,
    surrenderEase: 0,
    damageMult: 1.1,
    evade: -3,
    move: 0,
    kite: false,
    hold: false,
    crowdMood: 10,
    prestigeMult: 1.5,
  },
  aggressive: {
    id: 'aggressive',
    name: '强攻',
    surrender: 'check',
    surrenderHp: 0.2,
    surrenderEase: 0,
    damageMult: 1.15,
    evade: -5,
    move: 1,
    kite: false,
    hold: false,
    crowdMood: 5,
    prestigeMult: 1.2,
  },
  defensive: {
    id: 'defensive',
    name: '稳守',
    surrender: 'check',
    surrenderHp: 0.3,
    surrenderEase: 0,
    damageMult: 0.9,
    evade: 6,
    move: 0,
    kite: false,
    hold: true,
    crowdMood: -5,
    prestigeMult: 0.9,
  },
  skirmish: {
    id: 'skirmish',
    name: '游斗',
    surrender: 'check',
    surrenderHp: 0.3,
    surrenderEase: 0,
    damageMult: 0.95,
    evade: 3,
    move: 2,
    kite: true,
    hold: false,
    crowdMood: -2,
    prestigeMult: 0.95,
  },
  cautious: {
    id: 'cautious',
    name: '见好就收',
    surrender: 'check',
    surrenderHp: 0.5,
    surrenderEase: 20,
    damageMult: 1,
    evade: 0,
    move: 0,
    kite: false,
    hold: false,
    crowdMood: -4,
    prestigeMult: 0.8,
  },
}

/** 稳守的「等他上来」：敌人在几格内才等、最多连等几次（防止两边都稳守干耗到鸣金） */
export const TACTIC_HOLD = { radius: 4, max: 2 } as const

/**
 * 电脑对手按权重抽一道令。死斗少见 —— 撞上了，开赛前名帖上看得见。
 * 权重之和不必是 100。
 */
export const OPPONENT_TACTIC_WEIGHTS: Record<TacticId, number> = {
  standard: 40,
  deathmatch: 8,
  aggressive: 18,
  defensive: 12,
  skirmish: 10,
  cautious: 12,
}

export function getTactic(id: TacticId | undefined): TacticDef {
  return TACTICS[id ?? 'standard'] ?? TACTICS.standard
}

/**
 * 走位（不分军令，人人都会）：挑落脚格时把「站在那儿会被几个人打到」算成路费。
 * 每被一个敌人的当前兵器够得着，就当多走 threatCost 移动点 —— 于是同样能出手的格子里，
 * AI 会挑对手打不到的死角：拳斗士贴住投枪手（1 格内扔不出去）、长枪隔 2-3 格戳剑手、
 * 弓手被贴脸时退到自己射得着、对方够不着的地方。docs/02 §9.2
 */
export const POSITION_AI = {
  threatCost: 6,
  /** 被贴脸后撤时，多退一格值几个移动点（远程退得越远，对面越难一步跟上） */
  retreatReach: 3,
} as const
