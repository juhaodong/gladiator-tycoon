// 战斗日志的文案模板库。
// docs/00-overview.md §风格基调 定的调子：「略带文言味的现代白话」，
// 反例 ✗「造成了 23 点伤害」，正例 ✓「剑锋擦过对手肋间，渗血」。
//
// 所有模板都是纯数据。挑哪一条由 domain/combat/narrate.ts 按事件下标哈希决定 ——
// 不掷骰，所以同一场战斗每次回放读到的句子完全一样。

import type { WeaponType } from './weapons'

/** 伤势分级：按「这一下占目标满血的比例」划。 */
export type WoundTier = 'graze' | 'bleed' | 'heavy' | 'savage'

export const WOUND_TIER_CUTS: readonly { tier: WoundTier; maxRatio: number }[] = [
  { tier: 'graze', maxRatio: 0.04 },
  { tier: 'bleed', maxRatio: 0.1 },
  { tier: 'heavy', maxRatio: 0.2 },
  { tier: 'savage', maxRatio: Number.POSITIVE_INFINITY },
]

/**
 * 中招部位，按伤势分级分组。
 *
 * 分组是必须的：擦伤可以在手腕，撕裂不能 —— 「剑刃斩在手腕，半边身子都染红了」
 * 这种句子会立刻暴露模板是随机拼的。轻伤走四肢，重伤走躯干，致命伤走要害。
 */
export const BODY_PARTS_BY_TIER: Record<WoundTier, readonly string[]> = {
  graze: ['手腕', '小臂', '小腿', '眉骨', '肩头', '手背'],
  bleed: ['肩头', '大腿外侧', '小臂', '肋间', '眉骨', '手腕'],
  heavy: ['肋间', '腹侧', '后背', '大腿根', '锁骨下', '腰眼', '肩胛'],
  savage: ['肋间', '颈侧', '面门', '腹侧', '锁骨下', '胸口'],
}

/**
 * 命中时的动作短语。占位符 `{部位}` 由 narrate 填。
 * 每种武器的动作要能读出兵器的重量与距离感 —— 弓不该「劈」，双手剑不该「点」。
 */
export const WEAPON_STRIKES: Record<WeaponType, readonly string[]> = {
  BareHand: [
    '一记直拳砸在{部位}',
    '抬肘顶上{部位}',
    '欺身贴上去，拳锋捣进{部位}',
    '抓住空当，一记勾拳挂在{部位}',
  ],
  Single: [
    '短剑斜挑，划开{部位}',
    '手腕一翻，剑尖扎向{部位}',
    '剑锋横扫，扫过{部位}',
    '贴身一送，短剑没进{部位}',
  ],
  Double: [
    '双手剑抡圆了劈下，砍进{部位}',
    '沉肩发力，剑刃斩在{部位}',
    '大剑自上而下压落，砸中{部位}',
    '横着一记大扫，剑身抽在{部位}',
  ],
  Shield: ['盾沿磕在{部位}', '整面盾撞上{部位}', '借盾角砸向{部位}', '举盾平推，盾面拍在{部位}'],
  Long: [
    '长枪一送，枪尖扎进{部位}',
    '枪杆横扫，抽在{部位}',
    '压枪突刺，捅穿{部位}',
    '枪尖抖出个圈，挑向{部位}',
  ],
  Spire: ['投枪脱手，钉进{部位}', '标枪破空而至，扎中{部位}', '掷出的短矛贯入{部位}'],
  Arrow: ['箭矢破风，钉在{部位}', '一箭射穿{部位}', '弓弦震响，箭簇没入{部位}', '流矢咬住{部位}'],
}

/** 命中之后的结果短语，按伤势分级。 */
export const WOUND_PHRASES: Record<WoundTier, readonly string[]> = {
  graze: ['只蹭破点皮。', '留下一道白痕，没吃上力。', '力道全泄在甲上。', '擦过去了，不痛不痒。'],
  bleed: ['渗血。', '血珠沁出来。', '皮肉翻开一线。', '一道口子，血顺着往下淌。'],
  heavy: ['血涌出来。', '闷响一声，人晃了晃。', '那一下入肉三分。', '整个人被打得歪了半步。'],
  savage: ['血溅到沙地上。', '骨头有声。', '半边身子都染红了。', '一声闷哼，人几乎折下去。'],
}

/** 目标被打到濒死时追加的一句。docs/07 的 NEAR_DEATH 阈值以下触发。 */
export const NEAR_DEATH_PHRASES = [
  '{名} 撑着兵器才没跪下去。',
  '{名} 呼吸乱了，握不太稳手里的家伙。',
  '{名} 眼神开始散。',
  '看台安静下来 —— 都看出 {名} 撑不了几招了。',
] as const

/** 挥空。 */
export const MISS_PHRASES = [
  '{攻} 挥空，兵器带起一蓬沙。',
  '{攻} 这一下打偏了，擦着 {守} 的影子过去。',
  '{攻} 出手急了，落了空。',
  '{攻} 收势不及，兵器砸在沙地上。',
] as const

/** 被闪开。 */
export const DODGE_PHRASES = [
  '{守} 侧身让开，兵刃贴着衣料过去。',
  '{守} 后仰半寸，堪堪躲过。',
  '{守} 脚下一错，人已不在原处。',
  '{守} 沉肩一让，那一击落了空。',
] as const

/** 被盾挡下。 */
export const BLOCK_PHRASES = [
  '{守} 举盾迎上，一声闷响，力道全卸在盾面。',
  '{守} 侧盾格挡，火星四溅。',
  '{守} 把盾压低半寸，硬吃下这一记。',
] as const

/** 拿兵器架开（没盾的近战对近战）。{兵} = 架的那件兵器。 */
export const PARRY_PHRASES = [
  '{守} 横{兵}一架，刃口相撞，火星迸开。',
  '{守} 抬{兵}迎上，「锵」的一声把这一击荡开。',
  '{守} 用{兵}贴着来势一拨，力道滑了出去。',
] as const

/** 视线被挡（远程）。 */
export const NO_LOS_PHRASES = [
  '中间挡着东西，这一箭失了准头。',
  '视线被截断，箭矢不知去向。',
] as const

/** 够不着。 */
export const OUT_OF_RANGE_PHRASES = [
  '{攻} 探身够了够 —— 距离不对，收了手。',
  '{攻} 举起兵器又放下，{守} 还在够不着的地方。',
] as const

/** 击倒 / 起身 / 失衡 / 稳身。 */
export const STATE_PHRASES: Record<'stun' | 'unstun' | 'skip' | 'unskip', readonly string[]> = {
  stun: ['{名} 被砸翻在地。', '{名} 一个踉跄，跌坐下去。'],
  unstun: ['{名} 撑着地爬起来。', '{名} 抹了把脸，重新站直。'],
  skip: ['{名} 重心散了，一时使不上劲。', '{名} 步子乱了。'],
  unskip: ['{名} 重新站稳。', '{名} 稳住了身形。'],
}

/** 调息。 */
export const REST_PHRASES = [
  '{名} 退开半步，把气匀过来。',
  '{名} 压低兵器，喘了两口。',
  '{名} 沉下肩胛，暂缓一息。',
] as const

/** 换兵器。 */
export const SWITCH_PHRASES = ['{名} 弃了手里的家伙，抽出{兵}。', '{名} 反手换上{兵}。'] as const

/**
 * 兵器脱手（擒抱、缴械）。
 * 不能复用换兵器那几句 —— 「反手换上徒手」读起来像是他自己挑的。
 */
export const DROP_PHRASES = [
  '{名} 手里的家伙脱了手，落在沙地上。',
  '{名} 兵器撒了手。',
  '{名} 空着两手，只剩拳头。',
] as const

/** 死。这几句要收着写 —— 越平静越重。 */
export const DEATH_PHRASES = [
  '{名} 倒在沙地上，不动了。',
  '{名} 跪了下去，然后是整个人。',
  '{名} 松开兵器。沙子很快把血吸干净。',
] as const

/** 投降。 */
export const SURRENDER_PHRASES = [
  '{名} 抛下兵器，伏地不起。',
  '{名} 举起两手 —— 认了。',
  '{名} 退到墙边，扔了兵器。看台嘘声一片。',
] as const

/**
 * 纪事用到的全部模板表。narrate 只认这个形状 —— 其他语言在 i18n/glossary/battle-narration.ts
 * 给出同形的表（**每组条数与中文一致**，同一个下标哈希挑出的就是同一句的译文）。
 */
export interface NarrationPhrases {
  bodyParts: Record<WoundTier, readonly string[]>
  strikes: Record<WeaponType, readonly string[]>
  wounds: Record<WoundTier, readonly string[]>
  nearDeath: readonly string[]
  miss: readonly string[]
  dodge: readonly string[]
  block: readonly string[]
  parry: readonly string[]
  noLos: readonly string[]
  outOfRange: readonly string[]
  state: Record<'stun' | 'unstun' | 'skip' | 'unskip', readonly string[]>
  rest: readonly string[]
  switchWeapon: readonly string[]
  drop: readonly string[]
  death: readonly string[]
  surrender: readonly string[]
}

export const ZH_NARRATION_PHRASES: NarrationPhrases = {
  bodyParts: BODY_PARTS_BY_TIER,
  strikes: WEAPON_STRIKES,
  wounds: WOUND_PHRASES,
  nearDeath: NEAR_DEATH_PHRASES,
  miss: MISS_PHRASES,
  dodge: DODGE_PHRASES,
  block: BLOCK_PHRASES,
  parry: PARRY_PHRASES,
  noLos: NO_LOS_PHRASES,
  outOfRange: OUT_OF_RANGE_PHRASES,
  state: STATE_PHRASES,
  rest: REST_PHRASES,
  switchWeapon: SWITCH_PHRASES,
  drop: DROP_PHRASES,
  death: DEATH_PHRASES,
  surrender: SURRENDER_PHRASES,
}

/** 纪事里的固定句式（回合分隔、数值明细、胜负）。占位符用 {英文名}。 */
export const ZH_NARRATION_LINES = {
  battleBegin: '沙场就位 · {w}×{h}',
  round: '第 {n} 回合',
  intentAttack: '{who} 盯上了 {target}',
  intentMove: '{who} 挪了位置',
  intentOther: '{who} · {tag}',
  actionTag: {
    attack: '攻击',
    move: '移动',
    rest: '休息',
    surrender: '投降',
    switch_weapon: '换武器',
    getup: '起身',
    reblance: '稳身',
  },
  outOfRangeStat: '射程 [{rear}, {far}]，目标在 {dist} 格外',
  rollStat: '命中 {hit} vs 闪避 {dodge} → {result}',
  rollHit: '命中',
  rollMiss: '失手',
  damageStat: '伤害 = 基础 {base} + 浮动 {rand} + 武器 {weapon}{buff} = {total}',
  damageBuff: ' × buff {mult}',
  /** 命中散文：{strike} 已填好部位，{wound} 是伤势短语 */
  hit: '{a} {strike}，{wound}',
  hpStat: '−{n} HP → {name} 剩 {hp}',
  staminaStat: '体力 {cur} / {max}',
  ammoStat: '余矢 {n}',
  shieldStat: '盾余 {n}',
  /** 盾耐久打到 0：右手的兵器照拿，从此只能靠闪避 */
  shieldBroken: '{name} 的盾碎了，往后只能靠闪避',
  statSep: ' · ',
  draw: '鸣金，和局',
  blueWins: '蓝方得胜',
  redWins: '红方得胜',
  withMvp: '{verdict} —— 全场最勇：{name}',
  /** 开场宣读军令（只念不是「照常」的人）。{name} = 斗士名 */
  tactic: {
    standard: '{name} 照常上场',
    deathmatch: '{name} 领了死斗令 —— 不许投降，打到一方倒下',
    aggressive: '{name} 领了强攻令 —— 只管往前压',
    defensive: '{name} 领了稳守令 —— 站稳了等人上门',
    skirmish: '{name} 领了游斗令 —— 绕着打，不硬碰',
    cautious: '{name} 领了见好就收的令 —— 打不过就认，命要紧',
  },
} as const

type WidenStrings<T> = { [K in keyof T]: T[K] extends string ? string : WidenStrings<T[K]> }
export type NarrationLines = WidenStrings<typeof ZH_NARRATION_LINES>

/**
 * 规则型 Strategist 的临场心声。
 *
 * 原来每次攻击都吐同一句「出招！」，一场打下来能重复三十遍 —— 这是日志里最干的地方。
 * 这里按**决策类型**分组给若干变体，由 ai.ts 用自己的 rng 挑。
 * 挑中的句子会写进 BattleEvent，所以回放读到的仍是当时那一句，不会变。
 *
 * 注意与 LLM 模式的分工：LLM 的心声是「因为看见了什么才这么打」，
 * 规则型只求「不重复、贴合动作」，别去演深谋远虑 —— 那是玩家花 key 换来的东西。
 */
export const RULE_INTENT_PHRASES = {
  attack: ['欺上去。', '就是现在。', '不让他喘。', '这个空当够了。', '再进半步。', '压住他。'],
  approach: ['推进。', '距离还差点。', '往前顶。', '缩短距离。'],
  intoRange: ['抢进射程。', '再一步就够得着。', '卡住这个位置。'],
  kite: ['拉开。', '不能让他贴上来。', '退着打。', '保持这个距离。'],
  retreat: ['先退开重新举招。', '这个距离吃亏，撤。'],
  rest: ['喘口气。', '气不够了，缓一缓。', '压住呼吸。'],
  idle: ['沙场还静着。', '等他先动。'],
  stuck: ['动弹不得，先歇着。', '过不去，只能等。'],
  hold: ['站稳，等他自己送上来。', '不急，让他先出手。', '守住这一格。'],
  getup: ['起来。', '撑着地爬起来。'],
  rebalance: ['稳住身形。', '重心找回来。'],
  switchRange: ['换手应付这个距离。', '这兵器不对，换。'],
  switchDry: ['弓尽刀出。', '箭没了，抽刀。'],
  surrender: ['我撑不住了……', '够了 —— 我认。', '手举起来，别再打了。'],
} as const

export type RuleIntentKey = keyof typeof RULE_INTENT_PHRASES
