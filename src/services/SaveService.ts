// Save 业务层。负责创建新存档、读、加斗士、扣 gold、改斗士状态。
// repo 注入式，方便单测换 mock。

import { GAME_CONSTANTS } from '../data/constants'
import type { Fighter } from '../models/Fighter'
import type { Save } from '../models/Save'
import { SAVE_SCHEMA_VERSION } from '../models/Save'
import type { SaveRepository } from '../repositories/SaveRepository'

export function emptySave(ownerId: string, managerName: string): Save {
  const now = Date.now()
  return {
    ownerId,
    createdAt: now,
    updatedAt: now,
    schemaVersion: SAVE_SCHEMA_VERSION,
    manager: {
      name: managerName,
      age: 28,
      gold: GAME_CONSTANTS.STARTING_GOLD,
      lifestock: GAME_CONSTANTS.STARTING_LIFESTOCK,
      prestige: 0,
      influence: GAME_CONSTANTS.STARTING_INFLUENCE,
      audience: GAME_CONSTANTS.STARTING_AUDIENCE,
      socialStatus: 1,
      dayIndex: 1,
    },
    fighters: [],
    settings: {},
  }
}

export class SaveService {
  private repo: SaveRepository

  constructor(repo: SaveRepository) {
    this.repo = repo
  }

  async loadOrCreate(ownerId: string, managerName: string): Promise<Save> {
    const existing = await this.repo.load(ownerId)
    if (existing) return existing
    const fresh = emptySave(ownerId, managerName)
    await this.repo.upsert(fresh)
    return fresh
  }

  async load(ownerId: string): Promise<Save | null> {
    return this.repo.load(ownerId)
  }

  async save(save: Save): Promise<void> {
    await this.repo.upsert(save)
  }

  async addFighter(save: Save, f: Fighter): Promise<Save> {
    const next: Save = {
      ...save,
      fighters: [...save.fighters, f],
      manager: { ...save.manager, gold: save.manager.gold - GAME_CONSTANTS.RECRUIT_COST },
    }
    await this.repo.upsert(next)
    return next
  }

  async updateFighter(save: Save, fighterId: string, patch: Partial<Fighter>): Promise<Save> {
    const next: Save = {
      ...save,
      fighters: save.fighters.map((f) => (f.id === fighterId ? { ...f, ...patch } : f)),
    }
    await this.repo.upsert(next)
    return next
  }

  /** 调试 / 测试用 — 给经理面板加金币。Phase 3 起会通过赛事奖金正式接入。 */
  async grantGold(save: Save, amount: number): Promise<Save> {
    const next: Save = {
      ...save,
      manager: { ...save.manager, gold: save.manager.gold + amount },
    }
    await this.repo.upsert(next)
    return next
  }

  async removeFighter(save: Save, fighterId: string): Promise<Save> {
    const next: Save = {
      ...save,
      fighters: save.fighters.filter((f) => f.id !== fighterId),
    }
    await this.repo.upsert(next)
    return next
  }
}
