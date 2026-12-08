// 存档的根文档结构。一个 owner 一个存档（MVP），文档 ID 即 ownerId。

import type { Debt } from '../domain/progression/debt'
import type { ActiveExpedition } from '../domain/progression/expedition'
import type { FacilityLevels } from '../domain/progression/facilities'
import type { FighterListing } from '../domain/progression/roster'
import type { SeasonBoonId, SeasonRating } from '../data/season'
import type { Manager } from './Manager'
import type { Fighter } from './Fighter'

export interface SaveSettings {
  // 玩家在设置页填的覆盖值；若不填则回落到 import.meta.env.VITE_DEEPSEEK_API_KEY。
  deepSeekApiKey?: string
}

/**
 * 新手引导的三个标记。**只记"发生过什么"，不记"走到第几步"** ——
 * 进度仍然由存档推导（domain/progression/guide.ts），这里只放推导不出来的东西：
 * 信看没看过、单子收没收起、自办过没有（playedMatchIds 收工会清空，事后查不出来）。
 *
 * 老存档没有这个字段 —— 一律按"全 false"读，但开场信另有守卫：
 * 只有真正的全新存档才会看到，不会把玩了十天的人倒退回新手。
 */
export interface GuideState {
  letterSeen?: boolean
  dismissed?: boolean
  hosted?: boolean
  /** 练过一次人（练过的人可能已经卖了，推导不出来） */
  trained?: boolean
}

/**
 * 剧情与老教头提示的进度。和 GuideState 一个思路：**只记发生过什么**，
 * 该不该演哪一段由 domain/progression/story.ts 从存档推导。
 */
export interface StoryState {
  /** 演过的段落 id（剧情与提示共用一个表） */
  seen?: string[]
  /** 本档第一次终局赛的结果 —— 结局段落要用；赛程收工就清空，事后推导不出来 */
  finale?: 'won' | 'lost'
  /** 累计阵亡（沙地上 + 远征路上）。死人从名册里移除了，数不回来 */
  fallen?: number
  /** 第一次赢下的日序号 —— 赢的人可能已经死了，战绩跟着他走了 */
  firstWinDay?: number
  /**
   * 第二季起每一季终局赛（受邀那一场）的结果，键是赛季号。
   * 第一季仍写在 finale 上（老存档就是这么记的）。
   */
  finales?: Record<string, 'won' | 'lost'>
}

/** 这一季到现在的流水。赛季落幕时折成 SeasonRecord，然后清零。 */
export interface SeasonTally {
  /** 开季时的声望 —— 评级看的是这一季净挣多少 */
  prestige0: number
  fights: number
  wins: number
  /** 打下来的进账（城邦彩头 + 门票，主办费亏的不算） */
  purse: number
  fallen: number
}

/** 落幕的一季。docs/06 §6。 */
export interface SeasonRecord {
  season: number
  rating: SeasonRating
  /** 这一季净挣的声望 */
  prestige: number
  fights: number
  wins: number
  purse: number
  fallen: number
  /** 这一季的终局赛；没去打就没有 */
  finale?: 'won' | 'lost'
  /** 进传奇墙的那个人（落幕那天的快照）。院里一个活人都没有就没有 */
  champion?: Fighter
  /** 挑了哪份奖赏。没有 = 还没挑，主页会弹赛季结算 */
  boon?: SeasonBoonId
}

export interface Save {
  ownerId: string
  createdAt: number
  updatedAt: number
  manager: Manager
  /**
   * 七个设施槽位的等级。docs/05 §3。
   * 老存档没有这个字段 —— 读的时候一律走 domain/progression 的 levelOf()，
   * 它会回落到每个设施的初始等级。
   */
  facilities?: FacilityLevels
  fighters: Fighter[]
  /**
   * 挂在奴隶市场上待售的斗士。挂着的人仍占床、仍吃饭，但不能出战。
   * 每日收工时结算：掷成交，没成交就少一天，归零撤牌。
   */
  listings?: FighterListing[]
  /**
   * 派出去还没回来的队伍。**这是唯一跨天的玩家承诺**，所以必须落库 ——
   * 赛程和市场存货都能由 dayIndex 推导，这个不能。
   */
  expeditions?: ActiveExpedition[]
  /**
   * 欠放贷人的钱。没借过就没有这个字段。
   * 每日收工时先滚利息、再买粮、最后不够才借新债 —— 见 domain/progression/debt.ts。
   */
  debt?: Debt
  /**
   * 破产的那一天。一旦落上就是终局 —— 存档只能看，不能玩。
   * 记成日序号而不是布尔值，是为了在结束画面上能说「你撑了 23 天」。
   */
  bankruptAt?: number
  /**
   * 今日已经打过的赛事 id。赛程本身不落库（由 dayIndex 推导），
   * 只需要记住哪几场消费掉了，防止同一天反复刷同一个锦标。收工时清空。
   */
  playedMatchIds?: string[]
  /**
   * 今日已经从奴隶市场买走的摊位 id。存货本身不落库（由 dayIndex 推导），
   * 只需要记住哪几个被买掉了，防止同一天把同一个人买两遍。收工时清空。
   */
  boughtMarketIds?: string[]
  /** 新手引导。见 GuideState。 */
  guide?: GuideState
  /** 剧情与提示。见 StoryState。 */
  story?: StoryState
  /** 这一季的流水。老存档没有 —— 按全零、开季声望 0 读 */
  season?: SeasonTally
  /** 落幕的赛季，旧的在前。传奇墙就是这些记录里的 champion */
  seasons?: SeasonRecord[]
  settings: SaveSettings
  schemaVersion: number // 用于日后迁移
}

export const SAVE_SCHEMA_VERSION = 1
