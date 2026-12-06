// 23 通用 + 2 特殊技能。详见 docs/03-skills-catalogue.md / docs/07-data-tables.md §6。
// effect 实现在 domain/combat/skills.ts 里按 name 注册；此处只保存元数据。

export type SkillTiming =
  | 'Initial'
  | 'Rest'
  | 'BeforeHit'
  | 'Hitted'
  | 'GetHitted'
  | 'Blocked'
  | 'GetBlocked'
  | 'NotHitted'
  | 'Dogded'
  | 'NearDeath'
  | 'Moving'

export interface SkillDef {
  name: string
  timing: SkillTiming
  chance: number // 0..100
  description: string
  weight: number // 抽取权重；强力技能 0.5 见 docs/99 §2.5
  special?: boolean // 特殊技能不进入随机池
}

export const SKILLS: readonly SkillDef[] = [
  {
    name: '沉重打击',
    timing: 'Hitted',
    chance: 15,
    weight: 1,
    description: '一记重击将对手击倒在地。',
  },
  {
    name: '擒抱',
    timing: 'Hitted',
    chance: 30,
    weight: 1,
    description: '猛然扑上前将对手按倒在地。',
  },
  {
    name: '快速拳击',
    timing: 'Hitted',
    chance: 10,
    weight: 1,
    description: '一记冷拳砸在对手头侧。',
  },
  { name: '碎盾攻击', timing: 'Hitted', chance: 100, weight: 1, description: '盾面被砸出裂痕。' },
  { name: '致命攻击', timing: 'Hitted', chance: 20, weight: 0.5, description: '致命一击！' },
  {
    name: '幽灵连击',
    timing: 'Hitted',
    chance: 100,
    weight: 1,
    description: '连击进入了幽灵之境。',
  },
  { name: '恩赐解脱', timing: 'Hitted', chance: 10, weight: 0.5, description: '你已超脱苦海。' },
  {
    name: '力大无穷',
    timing: 'Hitted',
    chance: 20,
    weight: 1,
    description: '撼山之力，对手喘不过气。',
  },
  { name: '连击', timing: 'Hitted', chance: 15, weight: 0.5, description: '紧接而至的第二击。' },
  {
    name: '眩晕重击',
    timing: 'Hitted',
    chance: 20,
    weight: 1,
    description: '一记重击让对手头晕目眩。',
  },
  { name: '缴械', timing: 'Hitted', chance: 5, weight: 1, description: '将对手的兵器击落在地。' },
  {
    name: '灵活脚步',
    timing: 'Moving',
    chance: 100,
    weight: 1,
    description: '以灵活的脚步保持距离。',
  },
  { name: '跳跃攻击', timing: 'Moving', chance: 100, weight: 1, description: '一记跃身突进。' },
  { name: '偏斜', timing: 'Dogded', chance: 100, weight: 1, description: '偏斜对手攻势。' },
  { name: '迅捷', timing: 'Initial', chance: 100, weight: 1, description: '迅捷之姿。' },
  { name: '快速回避', timing: 'Dogded', chance: 100, weight: 1, description: '快速回避。' },
  { name: '灵活反击', timing: 'Dogded', chance: 100, weight: 1, description: '闪避之后顺势反击。' },
  {
    name: '致残攻击',
    timing: 'Hitted',
    chance: 20,
    weight: 1,
    description: '一击使对手腿脚不便。',
  },
  {
    name: '格挡反击',
    timing: 'Blocked',
    chance: 20,
    weight: 1,
    description: '成功格挡后顺势反击！',
  },
  {
    name: '力竭一击',
    timing: 'GetBlocked',
    chance: 50,
    weight: 1,
    description: '被挡也要拼命再来。',
  },
  {
    name: '绝境之虎',
    timing: 'NearDeath',
    chance: 50,
    weight: 0.5,
    description: '困兽之斗，力量爆发！',
  },
  { name: '嗜血渴望', timing: 'Rest', chance: 100, weight: 1, description: '嗜血。' },
  { name: '震慑', timing: 'Rest', chance: 100, weight: 1, description: '威压全场。' },
  {
    name: '全能之神',
    timing: 'NearDeath',
    chance: 100,
    weight: 0,
    description: '神明垂青。',
    special: true,
  },
  {
    name: '毁灭化身',
    timing: 'Hitted',
    chance: 100,
    weight: 0,
    description: '吸取对方的鲜血。',
    special: true,
  },
]

export function getSkill(name: string): SkillDef {
  const s = SKILLS.find((x) => x.name === name)
  if (!s) throw new Error(`Unknown skill: ${name}`)
  return s
}

export const COMMON_SKILLS: readonly SkillDef[] = SKILLS.filter((s) => !s.special)
