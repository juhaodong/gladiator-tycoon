// 规则型 Strategist — 默认 AI。详见 docs/08-llm-agent-system.md §3。

import { GAME_CONSTANTS } from '../../data/constants'
import type { GameAction } from '../../models/Battle'
import type { Rng } from '../rng'
import {
  chebyshev,
  occupiedSet,
  posKey,
  reachableTiles,
  stepAway,
  stepToward,
} from './grid'
import { inRange, losClear, shouldSurrender } from './resolver'
import type {
  FighterBattleState,
  Strategist,
  TurnDecision,
  TurnDecisionInput,
} from './types'

export function makeRuleBasedStrategist(rng: Rng): Strategist {
  return {
    async decide(input: TurnDecisionInput): Promise<TurnDecision> {
      return decideSync(input, rng)
    },
  }
}

function decideSync(input: TurnDecisionInput, rng: Rng): TurnDecision {
  const { self, enemies, context } = input

  // 强制状态在 engine 层已处理；这里再兜底一次
  if (self.stun) return { action: { type: 'getup' }, reasoning: '起身' }
  if (self.skip) return { action: { type: 'reblance' }, reasoning: '稳住身形' }
  if (self.st < 0) return { action: { type: 'rest' }, reasoning: '体力不济，先喘口气' }

  // 投降
  if (shouldSurrender(self, rng)) {
    return { action: { type: 'surrender' }, reasoning: '我撑不住了……' }
  }

  // 选最近的存活敌人
  const aliveEnemies = enemies.filter((e) => e.alive && !e.surrendered)
  if (aliveEnemies.length === 0) {
    return { action: { type: 'rest' }, reasoning: '战场寂静' }
  }
  let target = aliveEnemies[0]
  let best = chebyshev(self.pos, target.pos)
  for (const e of aliveEnemies) {
    const d = chebyshev(self.pos, e.pos)
    if (d < best) {
      best = d
      target = e
    }
  }

  const dist = chebyshev(self.pos, target.pos)
  const occupied = occupiedSet(context.fighters)
  // 自己的格子从 occupied 中剔除（自身不挡自己）
  occupied.delete(posKey(self.pos))

  // 1. 距离 < rear → 后退
  if (dist < self.weapon.rear) {
    const next = stepAway(
      self.pos,
      target.pos,
      context.config.width,
      context.config.height,
      context.wallSet,
      occupied,
    )
    if (next) {
      return { action: { type: 'move', to: next }, reasoning: '拉开距离重新举招' }
    }
  }

  // 2. 远程 + 有"灵活脚步" + 已在 far 范围内 → 试图风筝
  const hasKite = self.skills.includes('灵活脚步')
  if (hasKite && self.weapon.far > 3 && dist <= self.weapon.far && dist <= self.weapon.rear + 2) {
    const back = stepAway(
      self.pos,
      target.pos,
      context.config.width,
      context.config.height,
      context.wallSet,
      occupied,
    )
    if (back && chebyshev(back, target.pos) >= self.weapon.rear) {
      return {
        action: { type: 'move', to: back },
        reasoning: '风筝拉距',
      }
    }
  }

  // 3. 在射程内且 LoS 通畅 → 攻击
  if (inRange(self, target) && losClear(self, target, context.wallSet)) {
    return { action: { type: 'attack', targetId: target.id }, reasoning: '出招！' }
  }

  // 4. 否则前进
  // 优先用 reachableTiles 找一个能让 chebyshev 落入 [rear, far] 的目标
  const tiles = reachableTiles(
    self.pos,
    context.config.width,
    context.config.height,
    context.wallSet,
    occupied,
    self.movePointsRemaining,
  )
  let pick: { pos: typeof self.pos; cost: number; dist: number } | null = null
  for (const t of tiles) {
    const d = chebyshev(t.pos, target.pos)
    if (d >= self.weapon.rear && d <= self.weapon.far) {
      if (!pick || t.cost < pick.cost) {
        pick = { pos: t.pos, cost: t.cost, dist: d }
      }
    }
  }
  if (pick) {
    return { action: { type: 'move', to: pick.pos }, reasoning: '抢入射程' }
  }

  // 找不到能一步入射程的，就单步靠近
  const next = stepToward(
    self.pos,
    target.pos,
    context.config.width,
    context.config.height,
    context.wallSet,
    occupied,
  )
  if (next) {
    return { action: { type: 'move', to: next }, reasoning: '推进' }
  }

  // 实在动不了
  return { action: { type: 'rest' }, reasoning: '动弹不得，暂歇' }
}

// 把一个非法或异常的 LLM 决策回落到规则型，供 engine 使用
export function fallbackDecide(
  input: TurnDecisionInput,
  rng: Rng,
): TurnDecision {
  return decideSync(input, rng)
}

// 用于校验外部（LLM）返回的 action 是否在合法集合内
export function isLegalAction(
  action: GameAction,
  self: FighterBattleState,
  enemies: readonly FighterBattleState[],
  movePoints: number,
): boolean {
  switch (action.type) {
    case 'rest':
      return true
    case 'getup':
      return self.stun
    case 'reblance':
      return self.skip
    case 'surrender':
      return true
    case 'switch_weapon':
      return self.secondWeapon !== undefined
    case 'attack': {
      const t = enemies.find((e) => e.id === action.targetId && e.alive && !e.surrendered)
      return !!t
    }
    case 'move':
      return movePoints > 0 && action.to[0] >= 0 && action.to[1] >= 0
  }
  // 不可达；让 TS 推出 never
  const _exhaustive: never = action
  void _exhaustive
  return false
}
// keep GAME_CONSTANTS imported to silence unused-import lint when reorganized
void GAME_CONSTANTS
