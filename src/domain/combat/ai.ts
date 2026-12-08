// 规则型 Strategist — 默认 AI。详见 docs/08-llm-agent-system.md §3。

import { RULE_INTENT_PHRASES, type RuleIntentKey } from '../../data/combatNarration'
import { GAME_CONSTANTS } from '../../data/constants'
import { POSITION_AI, TACTIC_HOLD, getTactic } from '../../data/tactics'
import { TERRAIN_AI } from '../../data/terrain'
import type { GameAction } from '../../models/Battle'
import type { Rng } from '../rng'
import { chebyshev, occupiedSet, posKey, reachableTiles, stepAway, stepToward } from './grid'
import { inRange, losClear, maySurrender, shouldSurrender } from './resolver'
import type { FighterBattleState, Strategist, TurnDecision, TurnDecisionInput } from './types'

export function makeRuleBasedStrategist(rng: Rng): Strategist {
  return {
    async decide(input: TurnDecisionInput): Promise<TurnDecision> {
      return decideSync(input, rng)
    },
  }
}

/**
 * 规则型的临场心声。走 rng 是有意的 —— 挑中的句子会写进 BattleEvent，
 * 回放读的是存下来的那一句，所以「随机」只发生一次，不影响回放的确定性。
 */
function say(rng: Rng, key: RuleIntentKey): string {
  return rng.pick(RULE_INTENT_PHRASES[key])
}

function decideSync(input: TurnDecisionInput, rng: Rng): TurnDecision {
  const { self, enemies, context } = input

  // 强制状态在 engine 层已处理；这里再兜底一次
  if (self.stun) return { action: { type: 'getup' }, reasoning: say(rng, 'getup') }
  if (self.skip) return { action: { type: 'reblance' }, reasoning: say(rng, 'rebalance') }
  if (self.st < 0) return { action: { type: 'rest' }, reasoning: say(rng, 'rest') }

  // 灵活脚步的第二个动作：只在「打」和「走」之间补另一件
  if (input.followUp) return followUpDecide(input, rng)

  // 投降
  if (shouldSurrender(self, rng)) {
    return { action: { type: 'surrender' }, reasoning: say(rng, 'surrender') }
  }

  // 选最近的存活敌人
  const aliveEnemies = enemies.filter((e) => e.alive && !e.surrendered)
  if (aliveEnemies.length === 0) {
    return { action: { type: 'rest' }, reasoning: say(rng, 'idle') }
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

  // 0. 武器切换 —— 若副武器对当前距离 / 弹药情况更合适
  if (self.secondWeapon) {
    const main = self.weapon
    const sec = self.secondWeapon
    const mainInRange = dist >= main.rear && dist <= main.far
    const secInRange = dist >= sec.rear && dist <= sec.far

    // 快打空的远程武器（≤1）当它没有：下面那条会把它换下去，这里就不能再换回来 ——
    // 不然两条规则互相打架，一整场都在倒手、一招不出（docs/99 §7.27）
    const dry = (w: typeof main) => w.ammo !== undefined && w.ammo <= 1

    // 当前主武器够不着 / 站不开，但副武器恰好在距离区间内
    if (!mainInRange && secInRange && !dry(sec)) {
      return { action: { type: 'switch_weapon' }, reasoning: say(rng, 'switchRange') }
    }

    // 远程弹药耗尽（≤1）且副武器是近战 —— 提前切到近战避免最后一击空挥
    if (dry(main) && sec.ammo === undefined && dist <= 3) {
      return { action: { type: 'switch_weapon' }, reasoning: say(rng, 'switchDry') }
    }
  }

  const order = getTactic(self.tactic)

  /** 站在 pos 会被几个敌人的当前兵器够得着（卡死角 / 别被卡死角） */
  const threatAt = (pos: typeof self.pos) => {
    let n = 0
    for (const e of aliveEnemies) {
      const d = chebyshev(pos, e.pos)
      if (d >= e.weapon.rear && d <= e.weapon.far) n++
    }
    return n * POSITION_AI.threatCost
  }

  // 1. 距离 < rear（被贴进自己的死角）→ 后退：一步退到「我射得着、他够不着」最好，
  //    退不到就尽量退远；都没有再按老办法退一格
  if (dist < self.weapon.rear) {
    const spots = reachableTiles(
      self.pos,
      context.config.width,
      context.config.height,
      context.wallSet,
      occupied,
      self.movePointsRemaining,
      context.terrain,
    )
    let fire: { pos: typeof self.pos; score: number } | null = null
    let far: { pos: typeof self.pos; d: number; score: number } | null = null
    for (const t of spots) {
      const d = chebyshev(t.pos, target.pos)
      const score = t.cost + threatAt(t.pos)
      if (d >= self.weapon.rear && d <= self.weapon.far) {
        // 能射的格子里尽量退远：只退到刚好拉得开弓，对面跟一步就又贴上了，一整场一箭也放不出
        const fs = score - d * POSITION_AI.retreatReach
        if (!fire || fs < fire.score) fire = { pos: t.pos, score: fs }
      } else if (d > dist && (!far || d > far.d || (d === far.d && score < far.score))) {
        far = { pos: t.pos, d, score }
      }
    }
    const pick = fire ?? far
    if (pick) {
      return { action: { type: 'move', to: pick.pos }, reasoning: say(rng, 'retreat') }
    }
    const next = stepAway(
      self.pos,
      target.pos,
      context.config.width,
      context.config.height,
      context.wallSet,
      occupied,
    )
    if (next) {
      return { action: { type: 'move', to: next }, reasoning: say(rng, 'retreat') }
    }
  }

  // 2. 远程 + 游斗军令 + 已在 far 范围内 → 试图风筝
  // （以前「灵活脚步」技能也会触发这里。一回合只做一件事，退一步就少射一箭，
  // 带这技能的弓手反而更容易输；灵活脚步现在改成挪步后的闪避加成，见 skills.ts。
  // 风筝留给玩家自己下的游斗军令。）
  const hasKite = order.kite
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
        reasoning: say(rng, 'kite'),
      }
    }
  }

  const terrain = context.terrain
  /** 落脚点的地形折算成移动点：越小越想站（高台为负、沙坑为正） */
  const ground = (pos: typeof self.pos) => {
    if (!terrain) return 0
    const k = posKey(pos)
    if (terrain.platform.has(k)) return -TERRAIN_AI.platformWorth
    if (terrain.pit.has(k)) return TERRAIN_AI.pitCost
    return 0
  }

  // 2.5 远程：够得着人、但旁边有一步能上的高台（上去照样够得着、看得见）→ 先占高台
  if (
    terrain &&
    self.weapon.far > TERRAIN_AI.rangedSeekFar &&
    inRange(self, target) &&
    !terrain.platform.has(posKey(self.pos))
  ) {
    const spots = reachableTiles(
      self.pos,
      context.config.width,
      context.config.height,
      context.wallSet,
      occupied,
      self.movePointsRemaining,
      terrain,
    )
    let best: { pos: typeof self.pos; cost: number } | null = null
    for (const t of spots) {
      if (!terrain.platform.has(posKey(t.pos))) continue
      const d = chebyshev(t.pos, target.pos)
      if (d < self.weapon.rear || d > self.weapon.far) continue
      if (!losClear({ ...self, pos: t.pos }, target, context.wallSet, terrain)) continue
      if (!best || t.cost < best.cost) best = { pos: t.pos, cost: t.cost }
    }
    if (best) {
      return { action: { type: 'move', to: best.pos }, reasoning: say(rng, 'intoRange') }
    }
  }

  // 3. 在射程内且 LoS 通畅 → 攻击
  if (inRange(self, target) && losClear(self, target, context.wallSet, context.terrain)) {
    self.holdCount = 0
    return { action: { type: 'attack', targetId: target.id }, reasoning: say(rng, 'attack') }
  }

  // 3.5 稳守：人已经快到跟前了，原地等他上来（连等有上限，免得两边都稳守干耗到鸣金）
  if (order.hold && dist <= TACTIC_HOLD.radius && (self.holdCount ?? 0) < TACTIC_HOLD.max) {
    self.holdCount = (self.holdCount ?? 0) + 1
    return { action: { type: 'rest' }, reasoning: say(rng, 'hold') }
  }
  self.holdCount = 0

  // 4. 否则前进
  // 在可达格里挑两个候选：
  //   inRange: 一步入射程（chebyshev ∈ [rear, far]）— 最理想
  //   closest: 不能直接入射程也要尽量逼近 — 把 movePoints 跑满
  const tiles = reachableTiles(
    self.pos,
    context.config.width,
    context.config.height,
    context.wallSet,
    occupied,
    self.movePointsRemaining,
    context.terrain,
  )
  const currentDist = chebyshev(self.pos, target.pos)
  let inRangeMove: { pos: typeof self.pos; cost: number; dist: number; score: number } | null = null
  let approach: { pos: typeof self.pos; cost: number; dist: number } | null = null

  for (const t of tiles) {
    const d = chebyshev(t.pos, target.pos)
    if (d >= self.weapon.rear && d <= self.weapon.far) {
      // 同样够得着：挑「路费 + 地形 + 挨打」最划算的格子 —— 高台值得多走几步，沙坑能不站就不站，
      // 对手兵器够不着的死角最值钱（拳斗士贴住投枪手、长枪隔两格戳剑手）
      const score = t.cost + ground(t.pos) + threatAt(t.pos)
      if (!inRangeMove || score < inRangeMove.score) {
        inRangeMove = { pos: t.pos, cost: t.cost, dist: d, score }
      }
    }
    if (d < currentDist) {
      // 偏好 d 最小（最逼近 target）；同距时偏好 cost 最大 —— 把 movePoints 跑满，
      // 不要原地踏步。修复"近战面对弓箭手只挪一格"的体验问题。
      // 同距、地形也一样时才比谁跑得远；同距时先避开沙坑
      // 同距时把「站那儿会挨几下」也算进去：先挑对手的死角（弓手 2 格内拉不开弓）
      const g = Math.max(0, ground(t.pos)) + threatAt(t.pos)
      const ag = approach ? Math.max(0, ground(approach.pos)) + threatAt(approach.pos) : 0
      if (
        !approach ||
        d < approach.dist ||
        (d === approach.dist && (g < ag || (g === ag && t.cost > approach.cost)))
      ) {
        approach = { pos: t.pos, cost: t.cost, dist: d }
      }
    }
  }

  if (inRangeMove) {
    return { action: { type: 'move', to: inRangeMove.pos }, reasoning: say(rng, 'intoRange') }
  }
  if (approach) {
    return { action: { type: 'move', to: approach.pos }, reasoning: say(rng, 'approach') }
  }

  // 极端兜底：reachableTiles 找不到任何前进格 — 走相邻一格
  const next = stepToward(
    self.pos,
    target.pos,
    context.config.width,
    context.config.height,
    context.wallSet,
    occupied,
  )
  if (next) {
    return { action: { type: 'move', to: next }, reasoning: say(rng, 'approach') }
  }

  // 实在动不了
  return { action: { type: 'rest' }, reasoning: say(rng, 'stuck') }
}

/**
 * 灵活脚步：这一回合已经做了一件事，要不要再做另一件。
 *
 * - 走过了：走完够得着、看得见就顺手打一下
 * - 打过了：远程斗士往后撤（风筝），落脚点挑「离最近的敌人尽量远、下回合还射得着、别站进别人够得着的格子」；
 *   近战不撤 —— 近战打完就跑，对面近战一整场都摸不到人（模拟里胜率直接冲过 90%）
 * 不想做就返回 rest，engine 会把它当「这一回合到此为止」，不会真的去休息。
 */
function followUpDecide(input: TurnDecisionInput, rng: Rng): TurnDecision {
  const { self, enemies, context } = input
  const end: TurnDecision = { action: { type: 'rest' }, reasoning: '' }
  const alive = enemies.filter((e) => e.alive && !e.surrendered)
  if (alive.length === 0) return end
  let target = alive[0]
  for (const e of alive)
    if (chebyshev(self.pos, e.pos) < chebyshev(self.pos, target.pos)) target = e

  if (input.followUp === 'move') {
    if (inRange(self, target) && losClear(self, target, context.wallSet, context.terrain))
      return { action: { type: 'attack', targetId: target.id }, reasoning: say(rng, 'attack') }
    return end
  }

  // 打过了：只有远程风筝，也只躲近战 —— 对面也是远程的话退几步照样挨射，白花体力
  if (self.weapon.far <= 3) return end
  const melee = alive.filter((e) => e.weapon.far <= 3)
  if (melee.length === 0) return end
  const occupied = occupiedSet(context.fighters)
  occupied.delete(posKey(self.pos))
  const nearest = (pos: typeof self.pos) => Math.min(...melee.map((e) => chebyshev(pos, e.pos)))
  const threat = (pos: typeof self.pos) =>
    melee.filter((e) => {
      const d = chebyshev(pos, e.pos)
      return d >= e.weapon.rear && d <= e.weapon.far
    }).length
  const here = { gap: nearest(self.pos), threat: threat(self.pos) }
  let best: { pos: typeof self.pos; gap: number; threat: number; cost: number } | null = null
  for (const t of reachableTiles(
    self.pos,
    context.config.width,
    context.config.height,
    context.wallSet,
    occupied,
    self.movePointsRemaining,
    context.terrain,
  )) {
    const d = chebyshev(t.pos, target.pos)
    if (d > self.weapon.far) continue // 撤出射程就成了逃跑
    const cand = { pos: t.pos, gap: nearest(t.pos), threat: threat(t.pos), cost: t.cost }
    if (
      !best ||
      cand.threat < best.threat ||
      (cand.threat === best.threat &&
        (cand.gap > best.gap || (cand.gap === best.gap && cand.cost < best.cost)))
    )
      best = cand
  }
  if (!best || (best.threat >= here.threat && best.gap <= here.gap)) return end
  return { action: { type: 'move', to: best.pos }, reasoning: say(rng, 'kite') }
}

// 把一个非法或异常的 LLM 决策回落到规则型，供 engine 使用
export function fallbackDecide(input: TurnDecisionInput, rng: Rng): TurnDecision {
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
      // 死斗：主人下了不许投降的令，LLM 想认输也不算数
      return maySurrender(self)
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
