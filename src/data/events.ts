// 每日随机事件。docs/06-progression.md §5。
//
// 这是「收工」按钮从记账变成一件事的原因：每天有一成半的机会，
// 昨夜发生了点什么。文案走和战斗日志同一个调子。
//
// 与 docs §5 的两处改动（见 docs/99 §7.6）：
//   1. 涉及 hp 增减的事件（酒后斗殴 -10 hp、传染病 -20 hp）改成「进静养」——
//      斗士的 hp 目前不跨战斗持久化，扣不了。
//   2. 「神奇医师治愈 crippled」改成治愈 injured —— crippled 状态还没实装。

export type DailyEventKind =
  | 'stranger' // 神秘陌生人：白送一只斗士
  | 'brawl' // 酒后斗殴
  | 'physician' // 神奇医师
  | 'fire' // 火灾
  | 'senator' // 元老院观赏
  | 'patron' // 贵族赞助
  | 'plague' // 罗马传染病
  | 'investor' // 神秘投资人

export interface DailyEventDef {
  kind: DailyEventKind
  title: string
  /** 权重。docs §5 给的是各自的绝对概率，这里当相对权重用 —— 见 DAILY_EVENT_CHANCE。 */
  weight: number
  /** 正文模板，`{名}` 之类占位符由 domain/progression/events.ts 填 */
  text: string
  tone: 'good' | 'bad' | 'neutral'
}

/**
 * 「今天有没有事发生」的总概率。docs §5：每天 10-20%。
 * 命中之后再按 weight 抽具体是哪一件。
 */
export const DAILY_EVENT_CHANCE = 0.15

export const DAILY_EVENTS: readonly DailyEventDef[] = [
  {
    kind: 'brawl',
    title: '酒后斗殴',
    weight: 8,
    text: '{甲} 和 {乙} 昨夜在酒肆里动了手。两人各挂了彩，得躺一天。',
    tone: 'bad',
  },
  {
    kind: 'stranger',
    title: '神秘陌生人',
    weight: 5,
    text: '一个裹着斗篷的人把 {名} 推到你门前，没要钱，也没留名字。',
    tone: 'good',
  },
  {
    kind: 'patron',
    title: '贵族赞助',
    weight: 5,
    text: '城东那位老爷看上了你手下的场子，差人送来 {金} 金币。',
    tone: 'good',
  },
  {
    kind: 'fire',
    title: '火灾',
    weight: 4,
    text: '后院走了水。扑灭时，{数} 份生活用品已经烧没了。',
    tone: 'bad',
  },
  {
    kind: 'physician',
    title: '神奇医师',
    weight: 3,
    text: '一位游方医师路过，替 {名} 接好了骨头 —— 明天就能上场。',
    tone: 'good',
  },
  {
    kind: 'senator',
    title: '元老院观赏',
    weight: 2,
    text: '一位元老在包厢里看完了整场。临走时他记住了你的名字。（声望 +{声}）',
    tone: 'good',
  },
  {
    kind: 'plague',
    title: '罗马传染病',
    weight: 1,
    text: '城里起了疫病。你手下全员卧床，一个都出不了场。',
    tone: 'bad',
  },
  {
    kind: 'investor',
    title: '神秘投资人',
    weight: 1,
    text: '有人替你在城里递了不少话。你说不清是谁，但门路确实宽了。（影响力 +{影}）',
    tone: 'good',
  },
]

/** 各事件的数值。改平衡改这里。 */
export const EVENT_EFFECTS = {
  patronGold: 500,
  fireLifestock: 100,
  senatorPrestige: 40,
  investorInfluence: 50,
  /** 酒后斗殴 / 传染病 造成的静养天数 */
  brawlInjuryDays: 1,
  plagueInjuryDays: 1,
} as const
