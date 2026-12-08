// 剧情与老教头的提示。一季三十天的一条小故事线 + 几句「这东西怎么用」。
//
// 两种段落共用一张表、一个对话框：
//   tale —— 剧情。院子的老教头卡西乌斯、河对岸红鹰学校的鲁弗斯、偶尔一句旁白
//   tip  —— 教学。永远是卡西乌斯在说话：教的人就是院子里那个老兵，不是系统弹窗
//
// 这里只放结构（谁说第几句、给什么奖励）；台词在 i18n/messages/story.ts，
// 三种语言一起写。触发条件在 domain/progression/story.ts，从存档推导。
// 每段只演一次，看过的 id 落在 Save.story.seen。

export type Speaker = 'cassius' | 'rufus' | 'narrator'

export type StoryBeatId =
  // 剧情
  | 'prologue'
  | 'firstWin'
  | 'firstWeekly'
  | 'firstDeath'
  | 'debt'
  | 'status3'
  | 'monthly'
  | 'finaleEve'
  | 'endingWon'
  | 'endingLost'
  // 提示
  | 'tipInjury'
  | 'tipGates'
  | 'tipFood'
  | 'tipTraining'
  | 'tipAudience'
  | 'tipBeds'

export interface StoryBeatDef {
  id: StoryBeatId
  kind: 'tale' | 'tip'
  /** 逐句的说话人。台词按下标取 story.beats.{id}.l{n}（从 1 起） */
  speakers: readonly Speaker[]
  /** 演完给的东西。只有少数几段有 —— 剧情不是发钱机器 */
  reward?: { gold?: number; influence?: number; prestige?: number }
  /** 演完把玩家送去哪儿（按钮文案 story.go.{to}） */
  go?: 'market' | 'training'
}

/**
 * 顺序就是优先级：同一时刻满足好几段时，先演排在前面的。
 * 剧情排在提示前面 —— 故事推进比「怎么用」更要紧，提示晚一天说也不迟。
 */
export const STORY_BEATS: readonly StoryBeatDef[] = [
  {
    id: 'prologue',
    kind: 'tale',
    speakers: ['cassius', 'cassius', 'cassius', 'cassius'],
    go: 'market',
  },
  { id: 'endingWon', kind: 'tale', speakers: ['narrator', 'rufus', 'cassius'] },
  { id: 'endingLost', kind: 'tale', speakers: ['narrator', 'rufus', 'cassius'] },
  { id: 'firstDeath', kind: 'tale', speakers: ['cassius', 'cassius'] },
  { id: 'debt', kind: 'tale', speakers: ['rufus', 'rufus', 'cassius'] },
  { id: 'firstWin', kind: 'tale', speakers: ['narrator', 'cassius', 'rufus'] },
  { id: 'firstWeekly', kind: 'tale', speakers: ['cassius', 'cassius', 'rufus'] },
  {
    id: 'status3',
    kind: 'tale',
    speakers: ['narrator', 'rufus', 'cassius'],
    // 元老的请柬附了一份人情：影响力是唯一自己长得很慢的资源
    reward: { influence: 15 },
  },
  { id: 'monthly', kind: 'tale', speakers: ['cassius', 'rufus'] },
  { id: 'finaleEve', kind: 'tale', speakers: ['cassius', 'cassius', 'cassius'] },

  { id: 'tipInjury', kind: 'tip', speakers: ['cassius', 'cassius'] },
  { id: 'tipGates', kind: 'tip', speakers: ['cassius', 'cassius'] },
  { id: 'tipFood', kind: 'tip', speakers: ['cassius', 'cassius'] },
  { id: 'tipTraining', kind: 'tip', speakers: ['cassius', 'cassius'], go: 'training' },
  { id: 'tipAudience', kind: 'tip', speakers: ['cassius', 'cassius'] },
  { id: 'tipBeds', kind: 'tip', speakers: ['cassius', 'cassius'] },
]

/** 「几天的口粮」以下算快见底，老教头会来提醒 */
export const FOOD_WARN_DAYS = 6

/** 第几天起提醒门槛（太早说没意义，第一场都还没打） */
export const GATES_TIP_DAY = 3

/** 立绘。用战斗同一套 3D 斗士立绘（public/portraits），不另画 */
export const SPEAKER_ART: Record<Exclude<Speaker, 'narrator'>, string> = {
  cassius: '/portraits/murmillo-blue.webp',
  rufus: '/portraits/barbarian-red.webp',
}
