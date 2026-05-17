// 战斗业务：跑 engine + 处理战后副作用（死亡 = 永久移除）+ 保存回放。

import { GAME_CONSTANTS } from '../data/constants'
import { runBattle, type RunBattleOutput } from '../domain/combat'
import { randomSeed } from '../domain/rng'
import type { Fighter } from '../models/Fighter'
import type { Save } from '../models/Save'
import type { BattleReplay } from '../models/Battle'
import type { ReplayRepository } from '../repositories/ReplayRepository'

import type { SaveService } from './SaveService'

export interface StartBattleInput {
  save: Save
  blueIds: readonly string[]
  redRoster: readonly Fighter[] // 客队（来自 NPC 生成）
  seed?: number
}

export class BattleService {
  private saves: SaveService
  private replays?: ReplayRepository

  constructor(saves: SaveService, replays?: ReplayRepository) {
    this.saves = saves
    this.replays = replays
  }

  async start(input: StartBattleInput): Promise<{ save: Save; output: RunBattleOutput; replay: BattleReplay }> {
    const blueRoster = input.save.fighters.filter((f) => input.blueIds.includes(f.id))
    if (blueRoster.length === 0) throw new Error('请选择至少一个出战斗士')
    const seed = input.seed ?? randomSeed()
    const output = await runBattle({
      blueRoster,
      redRoster: input.redRoster,
      seed,
    })

    // 战后处理：玩家方死亡 → 从存档移除；其余 hp < 30% 标 injured
    let next = input.save
    for (const f of output.finalStates) {
      if (f.side !== 'blue') continue
      if (!f.alive) {
        next = await this.saves.removeFighter(next, f.id)
      } else if (f.hp < f.maxHp * GAME_CONSTANTS.INJURY_HP_THRESHOLD) {
        next = await this.saves.updateFighter(next, f.id, {
          status: 'injured',
          injuryDaysLeft: 3,
        })
      }
    }

    const replay: BattleReplay = {
      id: `replay_${seed}_${Date.now()}`,
      ownerId: input.save.ownerId,
      seed,
      blueRoster,
      redRoster: input.redRoster,
      events: output.events,
      result: output.result,
      createdAt: Date.now(),
    }
    if (this.replays) {
      try {
        await this.replays.save(replay)
      } catch {
        // 离线 / Firestore 不可达时静默失败 — 战斗已结算
      }
    }

    return { save: next, output, replay }
  }
}
