// 战斗业务：跑 engine + 处理战后副作用（死亡 = 永久移除）+ 保存回放。
// 也是 LLMStrategist 实例化的唯一处 —— 把 save.settings.deepSeekApiKey / env key
// 转成具体的 DeepSeekClient，注入给开了 LLM 模式的斗士。

import { TIER_AUDIENCE } from '../data/audience'
import { GAME_CONSTANTS } from '../data/constants'
import { DAILY_SETTLEMENT } from '../data/progression'
import { runCrowd, type CrowdSummary } from '../domain/audience/crowd'
import { makeRuleBasedStrategist, runBattle, type RunBattleOutput } from '../domain/combat'
import { LLMStrategist } from '../domain/combat/llm'
import { buildSystemPrompt } from '../domain/combat/llm/prompt'
import { summarizeFallen } from '../domain/combat/postmortem'
import type { NarrationActor } from '../domain/combat/narrate'
import {
  arenaGrid,
  audienceCap,
  injuryDaysFor,
  seasonOf,
  settleBattle,
  tacticPrestigeMult,
  tallyBattle,
  type BattleSettlement,
} from '../domain/progression'
import { Rng, hashSeed, randomSeed } from '../domain/rng'
import { fighterRecord, type Fighter } from '../models/Fighter'
import type { MatchPlan } from '../models/Match'
import type { Save, StoryState } from '../models/Save'
import type { MatchTier } from '../data/tournaments'
import type { BattleEvent, BattleReplay, FallenFighter } from '../models/Battle'
import type { Strategist } from '../domain/combat/types'
import { createTranslator } from '../i18n'
import { narrationBook } from '../i18n/glossary/battle-narration'
import type { ReplayRepository } from '../repositories/ReplayRepository'
import { DeepSeekClient } from './llm/DeepSeekClient'

import type { SaveService } from './SaveService'

export interface StartBattleInput {
  save: Save
  /**
   * 报名时定死的一切：哪一场、派谁、对手是谁、自办还是客场、票价、到场人数。
   * 决定奖金档次、回合上限，也决定打完记哪个 id 为已消费。
   */
  plan: MatchPlan
  /** 流式回调：runBattle 每 emit 一个 event 就调一次（store 用它做实时 UI） */
  onEvent?: (event: BattleEvent) => void
  /** 观众入场情绪（MatchService.startMood），看台从它起算 */
  startMood: number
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

  async start(input: StartBattleInput): Promise<{
    save: Save
    output: RunBattleOutput
    replay: BattleReplay
    settlement: BattleSettlement
    crowd: CrowdSummary
    statusUp?: number
    fallen: readonly FallenFighter[]
  }> {
    const { plan } = input
    const match = plan.match
    const blueRoster = input.save.fighters.filter((f) => plan.blueIds.includes(f.id))
    if (blueRoster.length === 0) throw new Error('请选择至少一个出战斗士')
    const seed = plan.seed ?? randomSeed()

    // 自办主场要先掏钱布置场地 —— 哪怕最后输了
    const tierAudience = TIER_AUDIENCE[match.tier]
    const hostCost = plan.hosted ? tierAudience.hostCost : 0
    if (input.save.manager.gold < hostCost) {
      throw new Error(`金币不足以支付主办费（需 ${hostCost} g）`)
    }

    // 场地大小由竞技场等级决定 —— docs/05 §3.1。
    // 这是「升级竞技场」唯一看得见的回报：场子越大，弓箭手越吃香。
    const [gw, gh] = arenaGrid(input.save.facilities)
    const cfg = { width: gw, height: gh, roundLimit: match.def.roundLimit, seed }

    const strategists = buildStrategists(
      blueRoster,
      plan.redRoster,
      input.save,
      cfg,
      input.replyLanguage,
      plan.tactics,
    )

    const output = await runBattle({
      blueRoster,
      redRoster: plan.redRoster,
      seed,
      config: cfg,
      strategists,
      onEvent: input.onEvent,
      tactics: plan.tactics,
    })

    // 看台：把事件流折成一条情绪曲线。只读派生，不回头影响任何一次掷骰。
    const crowd = runCrowd({
      events: output.events,
      roster: [...blueRoster, ...plan.redRoster],
      seed,
      startMood: input.startMood,
    })

    // 赛事结算：奖金 + 声望，按报名的档次给。
    const blueFinal = output.finalStates.filter((f) => f.side === 'blue')
    const settlement = settleBattle({
      tier: match.tier,
      def: match.def,
      winner: output.result.winner,
      blueCount: blueRoster.length,
      blueDeaths: blueFinal.filter((f) => !f.alive).length,
      blueSurrenders: blueFinal.filter((f) => f.alive && f.surrendered).length,
      rng: new Rng(hashSeed(`reward:${seed}`)),
      tacticPrestigeMult: tacticPrestigeMult(plan.tactics, plan.blueIds),
      show: {
        hosted: plan.hosted,
        attendance: plan.attendance,
        ticket: plan.ticket,
        excitement: crowd.excitement,
        audience: input.save.manager.audience,
        satisfaction: input.save.manager.satisfaction ?? 50,
        audienceCap: audienceCap(input.save.facilities),
        level: tierAudience.level,
        hostCost: tierAudience.hostCost,
      },
    })

    // 验尸要在移除之前做 —— 人一从存档里删掉，讣告就无从写起了
    const actors = new Map<string, NarrationActor>()
    for (const f of output.finalStates) {
      actors.set(f.id, { name: f.name, side: f.side, maxHp: f.maxHp })
    }
    const causeById = new Map(summarizeFallen(output.events, actors).map((s) => [s.fighterId, s]))
    const fatalLinesById = fatalLinesByLocale(output.events, output.finalStates, [
      ...blueRoster,
      ...plan.redRoster,
    ])
    const fallen: FallenFighter[] = []

    // 奖金按人头分摊记到各自战绩上 —— 死者也算，讣告要写「为你挣下多少」
    const share = blueRoster.length > 0 ? Math.round(settlement.gold / blueRoster.length) : 0
    const won = output.result.winner === 'blue'

    // 战后处理：玩家方死亡 → 存档案、从存档移除；hp < 30% 标 injured
    let next = input.save
    for (const f of output.finalStates) {
      if (f.side !== 'blue') continue
      const archived = next.fighters.find((x) => x.id === f.id)

      if (!f.alive) {
        if (archived) {
          const cause = causeById.get(f.id)
          fallen.push({
            fighter: {
              ...archived,
              status: 'dead',
              record: bumpRecord(archived, won, share),
            },
            dayIndex: next.manager.dayIndex,
            killerName: cause?.killerName,
            weapon: cause?.weapon,
            skillName: cause?.skillName,
            fatalLine: cause?.fatalLine,
            ...(fatalLinesById.has(f.id) ? { fatalLines: fatalLinesById.get(f.id) } : {}),
          })
        }
        next = await this.saves.removeFighter(next, f.id)
        continue
      }

      // 不能写 `record: undefined` —— Firestore 拒收 undefined 字段值
      const patch: Partial<Fighter> = {}
      if (archived) patch.record = bumpRecord(archived, won, share)
      // 记住这次下的令，下回点将默认还是它
      const order = plan.tactics?.[f.id]
      if (order && order !== archived?.lastTactic) patch.lastTactic = order
      if (f.hp < f.maxHp * GAME_CONSTANTS.INJURY_HP_THRESHOLD) {
        patch.status = 'injured'
        patch.injuryDaysLeft = injuryDaysFor(
          input.save.facilities,
          DAILY_SETTLEMENT.INJURY_RECOVER_DAYS,
        )
      }
      next = await this.saves.updateFighter(next, f.id, patch)
    }

    const applied = this.saves.applySettlement(next, settlement)
    next = {
      ...applied.save,
      // 这一场今天不能再打了
      playedMatchIds: [...(applied.save.playedMatchIds ?? []), match.id],
      // 引导要知道玩家自办过没有 —— playedMatchIds 收工会清空，这里留一笔
      ...(plan.hosted ? { guide: { ...(applied.save.guide ?? {}), hosted: true } } : null),
      story: storyAfterBattle(applied.save.story, {
        tier: match.tier,
        hosted: plan.hosted,
        won: output.result.winner === 'blue',
        fallen: fallen.length,
        dayIndex: next.manager.dayIndex,
      }),
      season: tallyBattle(applied.save, {
        won: output.result.winner === 'blue',
        gold: settlement.gold,
        fallen: fallen.length,
      }),
    }
    await this.saves.save(next)

    const replay: BattleReplay = {
      id: `replay_${seed}_${Date.now()}`,
      ownerId: input.save.ownerId,
      seed,
      blueRoster,
      redRoster: plan.redRoster,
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

    return { save: next, output, replay, settlement, crowd, statusUp: applied.statusUp, fallen }
  }
}

/**
 * 剧情要记的三件事：第一次赢在哪天、死了几个、终局赛（受邀那一场）的结果。
 * 只往前写，不覆盖。第一季的终局赛记在 finale（老存档就是这么记的），
 * 之后每一季记在 finales[赛季号] —— 第二季的终局赛不改第一季的结局。
 */
function storyAfterBattle(
  prev: StoryState | undefined,
  b: { tier: MatchTier; hosted: boolean; won: boolean; fallen: number; dayIndex: number },
): StoryState {
  const s: StoryState = { ...(prev ?? {}) }
  if (b.won && s.firstWinDay === undefined) s.firstWinDay = b.dayIndex
  if (b.fallen > 0) s.fallen = (s.fallen ?? 0) + b.fallen
  if (b.tier === 'finale' && !b.hosted) {
    const season = seasonOf(b.dayIndex)
    const result = b.won ? 'won' : 'lost'
    if (season === 1) {
      if (s.finale === undefined) s.finale = result
    } else if (s.finales?.[String(season)] === undefined) {
      s.finales = { ...(s.finales ?? {}), [String(season)]: result }
    }
  }
  return s
}

/** 打完一场之后的战绩累加。 */
function bumpRecord(f: Fighter, won: boolean, goldShare: number) {
  const r = fighterRecord(f)
  return {
    fights: r.fights + 1,
    wins: r.wins + (won ? 1 : 0),
    goldEarned: r.goldEarned + Math.max(0, goldShare),
  }
}

function buildStrategists(
  blueRoster: readonly Fighter[],
  redRoster: readonly Fighter[],
  save: Save,
  cfg: { width: number; height: number; roundLimit: number; seed: number },
  replyLanguage?: string,
  tactics?: MatchPlan['tactics'],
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
        systemPrompt: buildSystemPrompt(f, cfg, { replyLanguage, tactic: tactics?.[f.id] }),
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

/**
 * 讣告里「致命一击」那一句的 en / de 版本。纪事是确定性的（按事件下标挑模板），
 * 所以这里讲出来的就是战斗页上玩家读到的同一句。
 */
function fatalLinesByLocale(
  events: readonly BattleEvent[],
  finalStates: RunBattleOutput['finalStates'],
  rosters: readonly Fighter[],
): Map<string, Partial<Record<'en' | 'de', string>>> {
  const out = new Map<string, Partial<Record<'en' | 'de', string>>>()
  const fighterById = new Map(rosters.map((f) => [f.id, f]))
  for (const locale of ['en', 'de'] as const) {
    const tr = createTranslator(locale)
    const actors = new Map<string, NarrationActor>()
    for (const s of finalStates) {
      const f = fighterById.get(s.id)
      actors.set(s.id, { name: f ? tr.fullName(f) : s.name, side: s.side, maxHp: s.maxHp })
    }
    for (const sum of summarizeFallen(events, actors, narrationBook(locale))) {
      if (!sum.fatalLine) continue
      out.set(sum.fighterId, { ...out.get(sum.fighterId), [locale]: sum.fatalLine })
    }
  }
  return out
}
