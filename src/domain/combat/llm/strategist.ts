// LLM Strategist —— 接 LLMClient（HTTP 实现注入），输出 TurnDecision。
// 失败 / 超时 / 非法 → 落回 fallback strategist（通常是 RuleBased）。
// 详见 docs/08-llm-agent-system.md §4。

import { GAME_CONSTANTS } from '../../../data/constants'
import type { BattleEvent } from '../../../models/Battle'
import { occupiedSet, posKey, reachableTiles } from '../grid'
import { isLegalAction } from '../ai'
import type { Strategist, TurnDecision, TurnDecisionInput } from '../types'
import { buildAliasMap, buildUserMessage, parseDecision } from './prompt'
import type { LLMClient } from './types'

export interface LLMStrategistOptions {
  client: LLMClient
  systemPrompt: string
  fallback: Strategist
  timeoutMs?: number
  /** 把 LLM 一次决策的 reasoning 注入战斗 events 中（可选） */
  events?: BattleEvent[]
}

export class LLMStrategist implements Strategist {
  private client: LLMClient
  private systemPrompt: string
  private fallback: Strategist
  private timeoutMs: number

  constructor(opts: LLMStrategistOptions) {
    this.client = opts.client
    this.systemPrompt = opts.systemPrompt
    this.fallback = opts.fallback
    this.timeoutMs = opts.timeoutMs ?? GAME_CONSTANTS.LLM_TIMEOUT_MS
  }

  async decide(input: TurnDecisionInput): Promise<TurnDecision> {
    const { self, allies, enemies, context } = input

    // 强制状态时不调 LLM（省 token）
    if (self.stun) return { action: { type: 'getup' }, reasoning: '挣扎起身' }
    if (self.skip) return { action: { type: 'reblance' }, reasoning: '稳住身形' }
    if (self.st < 0) return { action: { type: 'rest' }, reasoning: '气力不济' }
    // 灵活脚步的第二个动作（走完补一刀 / 射完撤步）交给规则型：不为半个动作再花一次 API 调用
    if (input.followUp) return this.fallback.decide(input)

    const others = [...allies, ...enemies]
    const aliases = buildAliasMap(self, others)

    const occupied = occupiedSet(context.fighters)
    occupied.delete(posKey(self.pos))
    const tiles = reachableTiles(
      self.pos,
      context.config.width,
      context.config.height,
      context.wallSet,
      occupied,
      self.movePointsRemaining,
      context.terrain,
    )

    // 最近 5 个事件 — 用日志事件帮 LLM 建立战场感
    const recent = context.events.slice(-5)
    const recentText = recent
      .map((e) => formatEvent(e, aliases))
      .filter(Boolean)
      .join('\n')

    const userMsg = buildUserMessage(input, tiles, aliases, {
      recentEventsText: recentText,
    })

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs)

    try {
      const raw = await this.client.chat({
        system: this.systemPrompt,
        user: userMsg,
        signal: controller.signal,
      })
      clearTimeout(timeout)
      const parsed = parseDecision(raw, aliases)
      if (!parsed) return this.fallback.decide(input)

      if (!isLegalAction(parsed.action, self, enemies, self.movePointsRemaining)) {
        return this.fallback.decide(input)
      }

      return parsed
    } catch {
      clearTimeout(timeout)
      return this.fallback.decide(input)
    }
  }
}

function formatEvent(e: BattleEvent, aliases: import('./prompt').AliasMap): string {
  const a = (id: string) => aliases.byId.get(id) ?? id
  switch (e.type) {
    case 'damage':
      return `${a(e.attackerId)} 命中 ${a(e.targetId)}（-${Math.round(e.amount)} HP）`
    case 'attack-miss':
      return `${a(e.attackerId)} 攻击 ${a(e.targetId)} 失手`
    case 'dodge':
      return `${a(e.targetId)} 闪过了 ${a(e.attackerId)} 的攻击`
    case 'block':
      return `${a(e.targetId)} 用盾挡下了 ${a(e.attackerId)} 的攻击`
    case 'parry':
      return `${a(e.targetId)} 用${e.weapon}架开了 ${a(e.attackerId)} 的攻击`
    case 'death':
      return `${a(e.fighterId)} 倒下`
    case 'skill-trigger':
      return `${a(e.fighterId)} 触发 [${e.skillName}]`
    case 'move':
      return `${a(e.fighterId)} 移动到 (${e.to[0]},${e.to[1]})`
    default:
      return ''
  }
}
