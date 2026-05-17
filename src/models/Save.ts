// 存档的根文档结构。一个 owner 一个存档（MVP），文档 ID 即 ownerId。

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
  fighters: Fighter[]
  settings: SaveSettings
  schemaVersion: number // 用于日后迁移
}

export const SAVE_SCHEMA_VERSION = 1
