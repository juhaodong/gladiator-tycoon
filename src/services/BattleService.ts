// 战斗业务：跑 engine + 处理战后副作用（死亡 = 永久移除）+ 保存回放。
// 也是 LLMStrategist 实例化的唯一处 —— 把 save.settings.deepSeekApiKey / env key
// 转成具体的 DeepSeekClient，注入给开了 LLM 模式的斗士。

import { GAME_CONSTANTS } from '../data/constants'
import { makeRuleBasedStrategist, runBattle, type RunBattleOutput } from '../domain/combat'
import { LLMStrategist } from '../domain/combat/llm'
import { buildSystemPrompt } from '../domain/combat/llm/prompt'
import { Rng, randomSeed } from '../domain/rng'
import type { Fighter } from '../models/Fighter'
import type { Save } from '../models/Save'
import type { BattleEvent, BattleReplay } from '../models/Battle'
import type { Strategist } from '../domain/combat/types'
import type { ReplayRepository } from '../repositories/ReplayRepository'
import { DeepSeekClient } from './llm/DeepSeekClient'

import type { SaveService } from './SaveService'

export interface StartBattleInput {
  save: Save
  blueIds: readonly string[]
  redRoster: readonly Fighter[] // 客队（来自 NPC 生成）
  seed?: number
  /** 流式回调：runBattle 每 emit 一个 event 就调一次（store 用它做实时 UI） */
  onEvent?: (event: BattleEvent) => void
  /** LLM reasoning 的输出语言（如 'English'）；缺省 = 中文 */
  replyLanguage?: string
}

export class BattleService {
  private saves: SaveService
  private replays?: ReplayRepository

  constructor(saves: SaveService, replays?: ReplayRepository) {
    this.saves = saves
    this.replays = replays
  }

  async start(
    input: StartBattleInput,
  ): Promise<{ save: Save; output: RunBattleOutput; replay: BattleReplay }> {
    const blueRoster = input.save.fighters.filter((f) => input.blueIds.includes(f.id))
    if (blueRoster.length === 0) throw new Error('请选择至少一个出战斗士')
    const seed = input.seed ?? randomSeed()

    const cfg = {
      width: GAME_CONSTANTS.GRID_SIZE_DEFAULT[0],
      height: GAME_CONSTANTS.GRID_SIZE_DEFAULT[1],
      roundLimit: GAME_CONSTANTS.ROUND_LIMIT_DAILY,
      seed,
    }

    const strategists = buildStrategists(
      blueRoster,
      input.redRoster,
      input.save,
      cfg,
      input.replyLanguage,
    )

    const output = await runBattle({
      blueRoster,
      redRoster: input.redRoster,
      seed,
      config: cfg,
      strategists,
      onEvent: input.onEvent,
    })

    // 战后处理：玩家方死亡 → 从存档移除；hp < 30% 标 injured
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
      events: output.events as readonly BattleEvent[],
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

function buildStrategists(
  blueRoster: readonly Fighter[],
  redRoster: readonly Fighter[],
  save: Save,
  cfg: { width: number; height: number; roundLimit: number; seed: number },
  replyLanguage?: string,
): Map<string, Strategist> {
  const map = new Map<string, Strategist>()

  const apiKey =
    save.settings.deepSeekApiKey?.trim() ||
    (import.meta.env.VITE_DEEPSEEK_API_KEY as string | undefined)?.trim()

  if (!apiKey) return map // 没 key — engine 全员落回 RuleBased

  function wireLLM(f: Fighter) {
    const client = new DeepSeekClient({ apiKey: apiKey as string })
    const fallback = makeRuleBasedStrategist(new Rng(randomSeed()))
    map.set(
      f.id,
      new LLMStrategist({
        client,
        systemPrompt: buildSystemPrompt(f, cfg, { replyLanguage }),
        fallback,
      }),
    )
  }

  // 蓝方：玩家显式选 LLM 才用 LLM；默认 rule-based 控制成本
  for (const f of blueRoster) {
    if (f.strategist === 'llm') wireLLM(f)
  }
  // 红方 NPC：有 key 一律 LLM —— 让对手也有"会思考的对手"观感
  for (const f of redRoster) {
    wireLLM(f)
  }
  return map
}
