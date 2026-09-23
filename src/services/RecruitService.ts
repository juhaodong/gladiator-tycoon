// 招募业务：查床位 + 扣 gold + 滚斗士 + 写存档。
//
// 床位是这里最要紧的一道闸。没有它，「招不招」不是一个决定 ——
// 有钱就招，招多少都行。有了它，每次招募都得先想「那卖掉谁」。

import { GAME_CONSTANTS } from '../data/constants'
import { generateFighter } from '../domain/fighter/generate'
import { checkBuy, marketStock, type BuyCheck, type MarketSlot } from '../domain/progression/market'
import {
  bedsAt,
  occupiedBeds,
  canTakeAnother,
  type RecruitCheck,
} from '../domain/progression/roster'
import { Rng, randomSeed } from '../domain/rng'
import type { Fighter } from '../models/Fighter'
import type { Save } from '../models/Save'

import { LudusError } from './LudusError'
import type { SaveService } from './SaveService'

/** 名册上已经在用的名字。招人时拿它避重名。 */
export function rosterNames(save: Save): Set<string> {
  return new Set(
    save.fighters.filter((f) => f.status !== 'dead' && f.status !== 'retired').map((f) => f.name),
  )
}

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
    if (!gate.ok) throw new LudusError(gate.reasons.join('；'), gate.issues)
    const seed = seedOverride ?? randomSeed()
    const rng = new Rng(seed)
    const fighter = generateFighter(rng, {
      recruitedAt: save.manager.dayIndex,
      avoidNames: rosterNames(save),
    })
    const next = await this.saves.addFighter(save, fighter)
    return { save: next, fighter }
  }

  /** 今日摊上有谁。纯推导，不落库 —— 同一天刷新多少次都是同一批人。 */
  stock(save: Save): MarketSlot[] {
    return marketStock(save.ownerId, save.manager.dayIndex)
  }

  /** 买得起吗、有床吗、是不是今天已经买过这个人了。 */
  checkBuy(save: Save, slot: MarketSlot): BuyCheck {
    const beds = bedsAt(save.manager.barracksTier ?? 0)
    return checkBuy({
      slot,
      gold: save.manager.gold,
      freeBeds: beds - occupiedBeds(save.fighters),
      boughtIds: save.boughtMarketIds ?? [],
    })
  }

  /**
   * 从市场买人。价钱按稀有度查表，**不是** fighter.value 的倍数 ——
   * value 是「卖出去能拿回多少」，两者不是同一个刻度。
   */
  async buy(save: Save, slot: MarketSlot): Promise<{ save: Save; fighter: Fighter }> {
    const gate = this.checkBuy(save, slot)
    if (!gate.ok) throw new LudusError(gate.reasons.join('；'), gate.issues)
    const next = await this.saves.addFighter(save, slot.fighter, slot.price, {
      boughtMarketIds: [...(save.boughtMarketIds ?? []), slot.id],
    })
    return { save: next, fighter: slot.fighter }
  }
}
