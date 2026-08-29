// 存档的根文档结构。一个 owner 一个存档（MVP），文档 ID 即 ownerId。

import type { Debt } from '../domain/progression/debt'
import type { ActiveExpedition } from '../domain/progression/expedition'
import type { FacilityLevels } from '../domain/progression/facilities'
import type { FighterListing } from '../domain/progression/roster'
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
  settings: SaveSettings
  schemaVersion: number // 用于日后迁移
}

export const SAVE_SCHEMA_VERSION = 1
