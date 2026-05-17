// 招募业务：扣 gold + 滚斗士 + 写存档。

import { GAME_CONSTANTS } from '../data/constants'
import { generateFighter } from '../domain/fighter/generate'
import { Rng, randomSeed } from '../domain/rng'
import type { Fighter } from '../models/Fighter'
import type { Save } from '../models/Save'

import type { SaveService } from './SaveService'

export class RecruitService {
  private saves: SaveService

  constructor(saves: SaveService) {
    this.saves = saves
  }

  canAfford(save: Save): boolean {
    return save.manager.gold >= GAME_CONSTANTS.RECRUIT_COST
  }

  /**
   * 滚一只斗士并写入存档。调用方在 UI 上已确认 gold 够；不够直接抛错。
   */
  async recruit(save: Save, seedOverride?: number): Promise<{ save: Save; fighter: Fighter }> {
    if (!this.canAfford(save)) throw new Error('金币不足')
    const seed = seedOverride ?? randomSeed()
    const rng = new Rng(seed)
    const fighter = generateFighter(rng, { recruitedAt: save.manager.dayIndex })
    const next = await this.saves.addFighter(save, fighter)
    return { save: next, fighter }
  }
}
