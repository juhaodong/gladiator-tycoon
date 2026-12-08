// 剧情与老教头的提示。三季的故事线 + 几句「这东西怎么用」。
//
//   第一季「破院子」   —— 老教头卡西乌斯、河对岸红鹰学校的鲁弗斯
//   第二季「红鹰的报复」—— 鲁弗斯找了靠山；退役的女角斗士瓦莱里娅出钱撑你
//   第三季「帝都来信」 —— 帝都的赛会官奥鲁斯来城里挑人；鲁弗斯和你站到了一边
//   第四季起没有新章节，只剩赛季结算和传奇墙 —— 院子自己往下过
//
// 两种段落共用一张表、一个对话框：
//   tale —— 剧情。偶尔一句旁白
//   tip  —— 教学。永远是卡西乌斯在说话：教的人就是院子里那个老兵，不是系统弹窗
//
// 这里只放结构（谁说第几句、给什么奖励）；台词在 i18n/messages/story.ts，
// 三种语言一起写。触发条件在 domain/progression/story.ts，从存档推导。
// 每段只演一次，看过的 id 落在 Save.story.seen。

export type Speaker = 'cassius' | 'rufus' | 'valeria' | 'aulus' | 'narrator'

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
  // 第二季
  | 's2Open'
  | 's2Valeria'
  | 's2Scheme'
  | 's2FinaleEve'
  | 's2EndingWon'
  | 's2EndingLost'
  // 第三季
  | 's3Open'
  | 's3Aulus'
  | 's3Rufus'
  | 's3FinaleEve'
  | 's3EndingWon'
  | 's3EndingLost'
  // 提示
  | 'tipInjury'
  | 'tipGates'
  | 'tipFood'
  | 'tipTraining'
  | 'tipAudience'
  | 'tipBeds'
  | 'tipSeason'

export interface StoryBeatDef {
  id: StoryBeatId
  kind: 'tale' | 'tip'
  /** 剧情属于第几季（经理手册按季分章）。提示没有 */
  season?: number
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
    season: 1,
    speakers: ['cassius', 'cassius', 'cassius', 'cassius'],
    go: 'market',
  },
  // 结局排最前：终局赛打完当晚就该演，别被别的段落挤到收工以后
  { id: 'endingWon', kind: 'tale', season: 1, speakers: ['narrator', 'rufus', 'cassius'] },
  { id: 'endingLost', kind: 'tale', season: 1, speakers: ['narrator', 'rufus', 'cassius'] },
  {
    id: 's2EndingWon',
    kind: 'tale',
    season: 2,
    speakers: ['narrator', 'rufus', 'valeria', 'cassius'],
  },
  {
    id: 's2EndingLost',
    kind: 'tale',
    season: 2,
    speakers: ['narrator', 'rufus', 'valeria', 'cassius'],
  },
  {
    id: 's3EndingWon',
    kind: 'tale',
    season: 3,
    speakers: ['narrator', 'aulus', 'rufus', 'cassius', 'narrator'],
  },
  {
    id: 's3EndingLost',
    kind: 'tale',
    season: 3,
    speakers: ['narrator', 'aulus', 'rufus', 'cassius', 'narrator'],
  },
  { id: 'firstDeath', kind: 'tale', season: 1, speakers: ['cassius', 'cassius'] },
  { id: 'debt', kind: 'tale', season: 1, speakers: ['rufus', 'rufus', 'cassius'] },
  { id: 'firstWin', kind: 'tale', season: 1, speakers: ['narrator', 'cassius', 'rufus'] },
  { id: 'firstWeekly', kind: 'tale', season: 1, speakers: ['cassius', 'cassius', 'rufus'] },
  {
    id: 'status3',
    kind: 'tale',
    season: 1,
    speakers: ['narrator', 'rufus', 'cassius'],
    // 元老的请柬附了一份人情：影响力是唯一自己长得很慢的资源
    reward: { influence: 15 },
  },
  { id: 'monthly', kind: 'tale', season: 1, speakers: ['cassius', 'rufus'] },
  { id: 'finaleEve', kind: 'tale', season: 1, speakers: ['cassius', 'cassius', 'cassius'] },

  // —— 第二季「红鹰的报复」——
  { id: 's2Open', kind: 'tale', season: 2, speakers: ['narrator', 'rufus', 'rufus', 'cassius'] },
  {
    id: 's2Valeria',
    kind: 'tale',
    season: 2,
    speakers: ['narrator', 'valeria', 'cassius', 'valeria', 'valeria'],
    // 她出钱撑你 —— 第二季开头对手变强了，这笔钱让你补得上人
    reward: { gold: 1500 },
    go: 'market',
  },
  { id: 's2Scheme', kind: 'tale', season: 2, speakers: ['valeria', 'rufus', 'cassius'] },
  { id: 's2FinaleEve', kind: 'tale', season: 2, speakers: ['valeria', 'cassius', 'cassius'] },

  // —— 第三季「帝都来信」——
  { id: 's3Open', kind: 'tale', season: 3, speakers: ['narrator', 'cassius', 'valeria'] },
  {
    id: 's3Aulus',
    kind: 'tale',
    season: 3,
    speakers: ['narrator', 'aulus', 'aulus', 'cassius', 'aulus'],
    // 帝都赛会官的赏识：一份人情
    reward: { influence: 20 },
  },
  { id: 's3Rufus', kind: 'tale', season: 3, speakers: ['rufus', 'rufus', 'cassius', 'rufus'] },
  { id: 's3FinaleEve', kind: 'tale', season: 3, speakers: ['aulus', 'valeria', 'cassius'] },

  { id: 'tipInjury', kind: 'tip', speakers: ['cassius', 'cassius'] },
  { id: 'tipGates', kind: 'tip', speakers: ['cassius', 'cassius'] },
  { id: 'tipFood', kind: 'tip', speakers: ['cassius', 'cassius'] },
  { id: 'tipTraining', kind: 'tip', speakers: ['cassius', 'cassius'], go: 'training' },
  { id: 'tipAudience', kind: 'tip', speakers: ['cassius', 'cassius'] },
  { id: 'tipBeds', kind: 'tip', speakers: ['cassius', 'cassius'] },
  { id: 'tipSeason', kind: 'tip', speakers: ['cassius', 'cassius'] },
]

/** 有剧情的季数。之后的赛季只有结算和传奇墙 */
export const STORY_SEASONS = 3

/** 互斥的结局对：演了一个，另一个就当演过了 */
export const ENDING_PAIRS: readonly (readonly [StoryBeatId, StoryBeatId])[] = [
  ['endingWon', 'endingLost'],
  ['s2EndingWon', 's2EndingLost'],
  ['s3EndingWon', 's3EndingLost'],
]

/** 各季剧情段落的赛季内日子窗口（第几天到第几天能演） */
export const STORY_WINDOWS = {
  /** 开季那段：前五天 */
  open: [1, 5],
  /** 瓦莱里娅登门 */
  s2Valeria: [3, 20],
  /** 鲁弗斯使坏 */
  s2Scheme: [10, 22],
  /** 奥鲁斯来挑人 */
  s3Aulus: [6, 22],
  /** 鲁弗斯服软 */
  s3Rufus: [14, 26],
} as const

/** 季末提示（赛季结算怎么回事）从第几天起说 */
export const SEASON_TIP_DAY = 24

/** 「几天的口粮」以下算快见底，老教头会来提醒 */
export const FOOD_WARN_DAYS = 6

/** 第几天起提醒门槛（太早说没意义，第一场都还没打） */
export const GATES_TIP_DAY = 3

/** 立绘。用战斗同一套 3D 斗士立绘（public/portraits），不另画 */
export const SPEAKER_ART: Record<Exclude<Speaker, 'narrator'>, string> = {
  cassius: '/portraits/murmillo-blue.webp',
  rufus: '/portraits/barbarian-red.webp',
  // 退役的弓手，金发 —— 和院里两个老男人一眼分得开
  valeria: '/portraits/archer-blue.webp',
  // 帝都来的人，一身官样的重甲长枪
  aulus: '/portraits/hoplo-red.webp',
}

/** 站在画面右边（面朝左）的人：对头和外人。自己人站左边 */
export const SPEAKER_RIGHT: readonly Speaker[] = ['rufus', 'aulus']
