// 招募业务：查床位 + 扣 gold + 滚斗士 + 写存档。
//
// 床位是这里最要紧的一道闸。没有它，「招不招」不是一个决定 ——
// 有钱就招，招多少都行。有了它，每次招募都得先想「那卖掉谁」。

import { GAME_CONSTANTS } from '../data/constants'
import { generateFighter } from '../domain/fighter/generate'
import { canTakeAnother, type RecruitCheck } from '../domain/progression/roster'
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

  /** 能不能招 —— 床位与钱一起看，不能就逐条说明原因。 */
  check(save: Save): RecruitCheck {
    return canTakeAnother(
      save.manager.barracksTier ?? 0,
      save.fighters,
      save.manager.gold,
      GAME_CONSTANTS.RECRUIT_COST,
    )
  }

  /**
   * 滚一只斗士并写入存档。调用方在 UI 上已确认能招；不能直接抛错。
   */
  async recruit(save: Save, seedOverride?: number): Promise<{ save: Save; fighter: Fighter }> {
    const gate = this.check(save)
    if (!gate.ok) throw new Error(gate.reasons.join('；'))
    const seed = seedOverride ?? randomSeed()
    const rng = new Rng(seed)
    const fighter = generateFighter(rng, { recruitedAt: save.manager.dayIndex })
    const next = await this.saves.addFighter(save, fighter)
    return { save: next, fighter }
  }
}
