// 存档的根文档结构。一个 owner 一个存档（MVP），文档 ID 即 ownerId。

import type { FacilityLevels } from '../domain/progression/facilities'
import type { FighterListing } from '../domain/progression/roster'
import type { Manager } from './Manager'
import type { Fighter } from './Fighter'

export interface SaveSettings {
  // 玩家在设置页填的覆盖值；若不填则回落到 import.meta.env.VITE_DEEPSEEK_API_KEY。
  deepSeekApiKey?: string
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
   * 今日已经打过的赛事 id。赛程本身不落库（由 dayIndex 推导），
   * 只需要记住哪几场消费掉了，防止同一天反复刷同一个锦标。收工时清空。
   */
  playedMatchIds?: string[]
  settings: SaveSettings
  schemaVersion: number // 用于日后迁移
}

export const SAVE_SCHEMA_VERSION = 1
