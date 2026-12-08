// 战斗主循环。详见 docs/02-combat-system.md §3。
// 引擎纯函数 + 异步 — 给定相同 seed + 规则型 Strategist 100% 复盘。

import { GAME_CONSTANTS } from '../../data/constants'
import { addModifier, moveMaxOf, tickModifiers } from './stats'
import { getTactic, type TacticId } from '../../data/tactics'
import { loadoutOf, raisedShieldHp, weaponState } from './loadout'
import type { Fighter } from '../../models/Fighter'
import type { BattleEvent, BattleResult, Pos, Side } from '../../models/Battle'
import { Rng } from '../rng'
import { chebyshev, findPath, occupiedSet, posKey } from './grid'
import { resolveAttack } from './resolver'
import { adjustStamina, setStamina } from './stamina'
import { arenaWalls } from './shape'
import { generateTerrain, pillarsOf, terrainSets } from './terrain'
import { announceSkill, trySkillsAtTiming } from './skills'
import { SKILL_TUNING } from '../../data/skills'
import { fallbackDecide, isLegalAction, makeRuleBasedStrategist } from './ai'
import type {
  BattleConfig,
  BattleContext,
  FighterBattleState,
  GameAction,
  Strategist,
} from './types'

// ============ 公开接口 ============

export interface RunBattleInput {
  blueRoster: readonly Fighter[]
  redRoster: readonly Fighter[]
  seed: number
  config?: Partial<BattleConfig>
  /** Strategist 注入；缺省 = 全员规则型 */
  strategists?: Map<string, Strategist>
  /** 流式：每产生一个 event 都触发一次（在 push 完成后调）。
   *  用于让 UI 边跑边渲染，避免长时间 LLM 等待时玩家看不到反馈。 */
  onEvent?: (event: BattleEvent) => void
  /** 战前军令，按斗士 id；缺省 = 照常（docs/02 §9.1） */
  tactics?: Readonly<Record<string, TacticId>>
}

export interface RunBattleOutput {
  events: BattleEvent[]
  result: BattleResult
  finalStates: FighterBattleState[]
}

export async function runBattle(input: RunBattleInput): Promise<RunBattleOutput> {
  const cfg: BattleConfig = {
    width: input.config?.width ?? GAME_CONSTANTS.GRID_SIZE_DEFAULT[0],
    height: input.config?.height ?? GAME_CONSTANTS.GRID_SIZE_DEFAULT[1],
    roundLimit: input.config?.roundLimit ?? GAME_CONSTANTS.ROUND_LIMIT_DAILY,
    seed: input.seed,
    // 不传就按沙地形状削：可站区域贴合底图那块圆角沙地，四角是石墙
    walls:
      input.config?.walls ??
      arenaWalls(
        input.config?.width ?? GAME_CONSTANTS.GRID_SIZE_DEFAULT[0],
        input.config?.height ?? GAME_CONSTANTS.GRID_SIZE_DEFAULT[1],
      ),
  }

  // 地形：不传就按 seed 摆一套对称的（自己传了墙的场地不自动加，免得打乱人家的布置）
  const arenaOnly = new Set<string>((cfg.walls ?? []).map((w) => posKey(w)))
  cfg.terrain =
    input.config?.terrain ??
    (input.config?.walls ? [] : generateTerrain(cfg.width, cfg.height, input.seed, arenaOnly))
  // 立柱并进墙：寻路、视线、出场位置都按墙认
  cfg.walls = [...(cfg.walls ?? []), ...pillarsOf(cfg.terrain)]

  const rng = new Rng(input.seed)
  const wallSet = new Set<string>((cfg.walls ?? []).map((w) => posKey(w)))

  const blue = input.blueRoster.map((f) => initFighterState(f, 'blue', input.tactics?.[f.id]))
  const red = input.redRoster.map((f) => initFighterState(f, 'red', input.tactics?.[f.id]))
  placeFighters(blue, red, cfg, rng)

  const fighters = [...blue, ...red]
  const events: BattleEvent[] = []
  if (input.onEvent) {
    const cb = input.onEvent
    const origPush = events.push.bind(events)
    // monkey-patch push so every event is forwarded as it's produced
    events.push = (...items: BattleEvent[]) => {
      const result = origPush(...items)
      for (const e of items) cb(e)
      return result
    }
  }
  const ctx: BattleContext = {
    config: cfg,
    fighters,
    events,
    round: 0,
    turnCount: 0,
    wallSet,
    terrain: terrainSets(cfg.terrain),
  }
  events.push({
    type: 'battle-begin',
    width: cfg.width,
    height: cfg.height,
    bluePositions: blue.map((f) => ({ id: f.id, pos: f.pos })),
    redPositions: red.map((f) => ({ id: f.id, pos: f.pos })),
    ...(cfg.terrain.length ? { terrain: [...cfg.terrain] } : {}),
    ...(tacticsOf(fighters) ? { tactics: tacticsOf(fighters) } : {}),
  })

  // 默认全员规则型
  const strategists = new Map<string, Strategist>()
  for (const f of fighters) {
    strategists.set(f.id, input.strategists?.get(f.id) ?? makeRuleBasedStrategist(rng))
  }

  // Initial 技能
  for (const f of fighters) {
    trySkillsAtTiming('Initial', { self: f, rng, events })
  }

  // 主循环
  while (ctx.round < cfg.roundLimit && !isOver(fighters)) {
    ctx.round += 1
    events.push({ type: 'round-begin', round: ctx.round })

    // 行动顺序：敏捷 + Random(-3, 3) 降序
    const order = fighters
      .filter((f) => f.alive && !f.surrendered)
      .map((f) => ({ f, key: f.properties[1] + rng.int(-3, 3) }))
      .sort((a, b) => b.key - a.key)
      .map((x) => x.f)

    // 先给限时增减减一 —— 和界面在 round-begin 时减一保持同一个时点。
    // 放在 Rest 技能之后的话，休整时刚挂上的「持续 N 回合」会被当场减掉一回合。
    for (const f of fighters) {
      if (f.alive && !f.surrendered) tickModifiers(f)
    }

    // Rest 技能在 round 开始
    for (const f of order) {
      // 嗜血渴望（self）/ 震慑（对每个敌方触发）
      trySkillsAtTiming('Rest', { self: f, rng, events })
      const enemies = fighters.filter((e) => e.side !== f.side && e.alive && !e.surrendered)
      for (const enemy of enemies) {
        if (f.skills.includes('震慑')) {
          trySkillsAtTiming('Rest', { self: f, defender: enemy, rng, events }, '震慑')
        }
      }
    }

    // 体力 round 回复
    for (const f of fighters) {
      if (f.alive && !f.surrendered) {
        setStamina(f, f.st + GAME_CONSTANTS.STAMINA_RECOVERY_PER_ROUND, ctx.events)
        f.movePointsRemaining = moveMaxOf(f)
      }
    }

    for (const f of order) {
      if (!f.alive || f.surrendered) continue
      if (isOver(fighters)) break
      await runTurn(f, fighters, ctx, strategists, rng)
    }
  }

  const result = computeResult(fighters, ctx.turnCount)
  events.push({
    type: 'battle-end',
    winner: result.winner,
    mvpId: result.mvpId,
    deaths: result.deaths,
    injured: result.injured,
  })

  return { events, result, finalStates: fighters }
}

// ============ Per-turn 推进 ============

async function runTurn(
  self: FighterBattleState,
  fighters: FighterBattleState[],
  ctx: BattleContext,
  strategists: Map<string, Strategist>,
  rng: Rng,
): Promise<void> {
  ctx.turnCount += 1
  events(ctx).push({
    type: 'turn-begin',
    turn: ctx.turnCount,
    round: ctx.round,
    fighterId: self.id,
    side: self.side,
  })

  // 1. 强制状态
  if (self.stun) {
    self.stun = false
    events(ctx).push({ type: 'state-change', fighterId: self.id, change: 'unstun' })
    adjustStamina(self, -GAME_CONSTANTS.STAMINA_COST_GETUP, ctx.events)
    events(ctx).push({
      type: 'action-announce',
      fighterId: self.id,
      action: { type: 'getup' },
      reasoning: '挣扎着起身',
    })
    return
  }
  if (self.skip) {
    self.skip = false
    events(ctx).push({ type: 'state-change', fighterId: self.id, change: 'unskip' })
    events(ctx).push({
      type: 'action-announce',
      fighterId: self.id,
      action: { type: 'reblance' },
      reasoning: '稳住身形',
    })
    return
  }
  if (self.st < 0) {
    const gained = Math.floor(self.maxSt * GAME_CONSTANTS.STAMINA_REST_RECOVERY_RATIO)
    setStamina(self, self.st + gained, ctx.events)
    events(ctx).push({ type: 'rest', fighterId: self.id, gained })
    return
  }

  // 2. 决策
  const allies = fighters.filter((x) => x.side === self.side && x.id !== self.id)
  const enemies = fighters.filter((x) => x.side !== self.side)
  const strat = strategists.get(self.id)
  if (!strat) return

  const input = {
    self,
    allies,
    enemies,
    context: ctx,
    availableActions: [], // MVP: 不预计算完整列表；LLM Strategist 后续接入
  }
  let decision = await strat.decide(input)

  // 3. 校验
  if (!isLegalAction(decision.action, self, enemies, self.movePointsRemaining)) {
    decision = fallbackDecide(input, rng)
  }

  events(ctx).push({
    type: 'action-announce',
    fighterId: self.id,
    action: decision.action,
    reasoning: decision.reasoning,
  })

  // 被近战缠住（站在对面近战兵器够得着的地方）：这一回合不能「先撤再打」
  const engaged = enemies.some((e) => {
    if (!e.alive || e.surrendered || e.weapon.far > 3) return false
    const d = chebyshev(self.pos, e.pos)
    return d >= e.weapon.rear && d <= e.weapon.far
  })

  // 4. 执行
  await execute(self, decision, fighters, enemies, ctx, rng)

  // 5. 灵活脚步：同一回合，走完还能打、打完还能走（docs/03 §12）。
  //    再问一次 strategist，告诉它这一回合已经做过什么；它给出另一类动作就执行，否则这一回合结束。
  const did = decision.action.type
  if (
    (did === 'move' || did === 'attack') &&
    self.skills.includes('灵活脚步') &&
    self.alive &&
    !self.surrendered &&
    !isOver(fighters)
  ) {
    const want = did === 'move' ? 'attack' : 'move'
    const share = SKILL_TUNING.nimbleSteps.followMoveShare
    const maxMove = moveMaxOf(self)
    // 先走后打：走的那一段也只能用到一部分脚力，跑满全程再出手就不算
    const walked = maxMove - self.movePointsRemaining
    // 被近战缠住时先撤再打不算：撤开一步就回身射一箭，近战一整场都摸不到人（模拟里弓手对双手剑 98%）
    const canFollow = want === 'move' || (!engaged && walked <= Math.floor(maxMove * share))
    // 打完再走，只剩一部分脚力（多出来的作废 —— strategist 按剩下的这些挑落脚点）
    if (want === 'move')
      self.movePointsRemaining = Math.min(self.movePointsRemaining, Math.floor(maxMove * share))
    const follow = canFollow ? await strat.decide({ ...input, followUp: did }) : null
    if (
      follow &&
      follow.action.type === want &&
      isLegalAction(follow.action, self, enemies, self.movePointsRemaining)
    ) {
      announceSkill(
        events(ctx),
        self,
        '灵活脚步',
        want === 'attack'
          ? `${self.name} 脚下不停，顺势出手。`
          : `${self.name} 一击得手，抽身就走。`,
        want === 'attack' ? 'strike' : 'away',
      )
      events(ctx).push({
        type: 'action-announce',
        fighterId: self.id,
        action: follow.action,
        reasoning: follow.reasoning,
      })
      // 边走边打，脚下没扎稳：这一下轻一些（没打中的话回合开头自然清掉）
      if (want === 'attack')
        addModifier(self, {
          source: '灵活脚步',
          damageMult: SKILL_TUNING.nimbleSteps.onTheMoveDamage,
          roundsLeft: 1,
        })
      await execute(self, follow, fighters, enemies, ctx, rng)
    }
  }
}

/** 走到 to 的路线和移动点（有地形按真实路线，limit 以内找不到就按直线估）。 */
function routeOf(
  self: FighterBattleState,
  to: Pos,
  fighters: FighterBattleState[],
  ctx: BattleContext,
  limit: number,
): { cost: number; route?: Pos[] } {
  const from = self.pos
  // 距离消耗：用 chebyshev 近似 octile（直 2 / 斜 3），简化 MVP
  const dx = Math.abs(to[0] - from[0])
  const dy = Math.abs(to[1] - from[1])
  const straight = Math.abs(dx - dy)
  const diag = Math.min(dx, dy)
  let cost = straight * GAME_CONSTANTS.MOVE_COST_STRAIGHT + diag * GAME_CONSTANTS.MOVE_COST_DIAGONAL
  let route: Pos[] | undefined
  // 有地形的场地按真实路线算（绕柱子、过沙坑、上高台都算进去）；找不到路就按直线估
  if (ctx.config.terrain?.length) {
    const occ = occupiedSet(fighters)
    occ.delete(posKey(from))
    const real = findPath(
      from,
      to,
      ctx.config.width,
      ctx.config.height,
      ctx.wallSet,
      occ,
      limit,
      ctx.terrain,
    )
    if (real) {
      cost = real.cost
      route = real.path
    }
  }
  return { cost, route }
}

async function execute(
  self: FighterBattleState,
  decision: { action: GameAction; reasoning?: string },
  fighters: FighterBattleState[],
  enemies: FighterBattleState[],
  ctx: BattleContext,
  rng: Rng,
): Promise<void> {
  switch (decision.action.type) {
    case 'rest': {
      const gained = Math.floor(self.maxSt * GAME_CONSTANTS.STAMINA_REST_RECOVERY_RATIO)
      setStamina(self, self.st + gained, ctx.events)
      events(ctx).push({ type: 'rest', fighterId: self.id, gained })
      break
    }
    case 'surrender': {
      self.surrendered = true
      events(ctx).push({ type: 'surrender', fighterId: self.id })
      break
    }
    case 'move': {
      const to = decision.action.to
      const from = self.pos
      const { cost, route } = routeOf(self, to, fighters, ctx, self.movePointsRemaining)
      if (cost > self.movePointsRemaining) {
        // 决策非法（理论上规则型不会，但兜底）
        break
      }
      self.movePointsRemaining -= cost
      self.pos = to
      const stCost = Math.floor(cost * GAME_CONSTANTS.STAMINA_COST_MOVE_RATIO)
      adjustStamina(self, -stCost, ctx.events)
      events(ctx).push({
        type: 'move',
        fighterId: self.id,
        from,
        to,
        cost,
        ...(route ? { path: route } : {}),
      })
      // Moving 技能（灵活脚步 / 跳跃攻击）
      trySkillsAtTiming('Moving', { self, rng, events: events(ctx) })
      break
    }
    case 'attack': {
      const targetId = decision.action.targetId
      const target = enemies.find((e) => e.id === targetId)
      if (!target) break
      resolveAttack({ attacker: self, defender: target, rng, ctx })
      break
    }
    case 'switch_weapon': {
      if (self.secondWeapon) {
        const tmp = self.weapon
        self.weapon = self.secondWeapon
        self.secondWeapon = tmp
        adjustStamina(self, -GAME_CONSTANTS.STAMINA_COST_SWITCH_WEAPON, ctx.events)
        events(ctx).push({
          type: 'weapon-switch',
          fighterId: self.id,
          toWeapon: self.weapon.name,
          ammo: self.weapon.ammo,
          shieldHp: raisedShieldHp(self),
        })
      }
      break
    }
    case 'getup':
    case 'reblance':
      // 已在 §1 强制状态处理；走到这一支是 LLM 误触发，忽略
      break
  }
}

function events(ctx: BattleContext): BattleEvent[] {
  return ctx.events
}

// ============ 初始化 / 结束 ============

/**
 * 入场时的衍生值。docs/02 §4。
 *
 * 单独导出是因为 **UI 在 battle-begin 到达之前也要画血条**。
 * 让页面自己抄一遍公式的话必然会漂 —— 之前战斗页就抄成了 `体质 × 20`，
 * 和这里的算法根本不是一回事。
 */
export function deriveVitals(f: Fighter) {
  const con = f.properties[0]
  const wil = f.properties[5]
  const agi = f.properties[1]
  const wilCoef = 1 - (20 - wil) / 100
  return {
    maxHp: Math.round((200 + con * 10) * wilCoef),
    maxSt: Math.round((30 + con * 3) * wilCoef),
    baseAttack: con * 2 + agi * 0.5,
    movePoints: 6 + agi,
  }
}

/** 不是「照常」的那几道令；一个都没有就不写进 battle-begin（老回放也就是这样） */
function tacticsOf(fighters: readonly FighterBattleState[]): Record<string, TacticId> | undefined {
  const out: Record<string, TacticId> = {}
  for (const f of fighters) if (f.tactic && f.tactic !== 'standard') out[f.id] = f.tactic
  return Object.keys(out).length ? out : undefined
}

function initFighterState(f: Fighter, side: Side, tactic?: TacticId): FighterBattleState {
  const { maxHp, maxSt } = deriveVitals(f)
  const order = getTactic(tactic)
  // 军令的伤害 / 步数走 modifier（来源写令名，UI 能答出「他为什么打得这么狠」）
  const modifiers =
    order.damageMult !== 1 || order.move !== 0
      ? [
          {
            source: order.name,
            ...(order.damageMult !== 1 ? { damageMult: order.damageMult } : {}),
            ...(order.move !== 0 ? { move: order.move } : {}),
          },
        ]
      : []

  // 右手主兵器 + 腰间副兵器 + 左臂的盾（鱼盔）。规则见 loadout.ts
  const kit = loadoutOf(f.proficiencies, f.preferredWeapon)
  const weapon = weaponState(kit.main)
  const secondWeapon = kit.second !== undefined ? weaponState(kit.second) : undefined
  const offhand = kit.offhand !== undefined ? weaponState(kit.offhand) : undefined

  return {
    id: f.id,
    side,
    pos: [0, 0],
    name: f.name,
    familyName: f.familyName,
    cultureName: f.cultureName,
    skills: f.skills,
    properties: [...f.properties],
    hp: maxHp,
    maxHp,
    st: maxSt,
    maxSt,
    movePointsRemaining: deriveVitals(f).movePoints + order.move,
    weapon,
    secondWeapon,
    offhand,
    modifiers,
    combo: 0,
    stun: false,
    skip: false,
    alive: true,
    surrendered: false,
    ...(tactic && tactic !== 'standard' ? { tactic } : {}),
    usedSkillFlags: {},
  }
}

function placeFighters(
  blue: FighterBattleState[],
  red: FighterBattleState[],
  cfg: BattleConfig,
  rng: Rng,
): void {
  const used = new Set<string>()

  // 出场带宽度按场地推：两边各留一条，中间**至少空出 STARTING_GAP_TILES 格**。
  //
  // 原来两边都写死 5 列，12 宽的小场地上就成了「蓝 0-4、红 7-11」——
  // 最近处只隔 3 格，近战一个回合就贴上来了，弓箭手连一箭都放不出。
  // GAME_CONSTANTS.STARTING_GAP_TILES 一直定义着却没人用，就是为了这件事。
  const gap = GAME_CONSTANTS.STARTING_GAP_TILES
  const band = Math.max(1, Math.min(5, Math.floor((cfg.width - gap) / 2)))

  // 沙地是圆角的（见 domain/combat/shape.ts），最外侧那几列只有中间几行能站。
  // 所以出场带不能只按列数取 —— 得先把带内**真正能站的格子**列出来，
  // 数量不够就一列一列往中间放宽，直到装得下这一队。
  const walls = new Set((cfg.walls ?? []).map((w) => `${w[0]},${w[1]}`))
  function legalCells(colsOf: (n: number) => number[], need: number): Pos[] {
    for (let width = band; width <= cfg.width; width++) {
      const cells: Pos[] = []
      for (const c of colsOf(width)) {
        for (let r = 0; r < cfg.height; r++) {
          if (!walls.has(`${c},${r}`)) cells.push([c, r])
        }
      }
      if (cells.length >= need) return cells
    }
    // 兜底：整块沙地
    const all: Pos[] = []
    for (let c = 0; c < cfg.width; c++) {
      for (let r = 0; r < cfg.height; r++) {
        if (!walls.has(`${c},${r}`)) all.push([c, r])
      }
    }
    return all
  }

  function place(team: FighterBattleState[], cells: Pos[]) {
    for (const f of team) {
      for (let tries = 0; tries < 200; tries++) {
        const [c, r] = cells[rng.int(0, cells.length - 1)]
        const k = `${c},${r}`
        if (!used.has(k)) {
          used.add(k)
          f.pos = [c, r]
          break
        }
      }
    }
  }

  place(
    blue,
    legalCells((n) => Array.from({ length: n }, (_, i) => i), blue.length),
  )
  place(
    red,
    legalCells((n) => Array.from({ length: n }, (_, i) => cfg.width - 1 - i), red.length),
  )
}

function isOver(fighters: readonly FighterBattleState[]): boolean {
  const blueAlive = fighters.some((f) => f.side === 'blue' && f.alive && !f.surrendered)
  const redAlive = fighters.some((f) => f.side === 'red' && f.alive && !f.surrendered)
  return !blueAlive || !redAlive
}

function computeResult(fighters: readonly FighterBattleState[], turns: number): BattleResult {
  const blueAlive = fighters.some((f) => f.side === 'blue' && f.alive && !f.surrendered)
  const redAlive = fighters.some((f) => f.side === 'red' && f.alive && !f.surrendered)
  let winner: BattleResult['winner']
  if (blueAlive && !redAlive) winner = 'blue'
  else if (redAlive && !blueAlive) winner = 'red'
  else winner = 'draw'

  const deaths = fighters.filter((f) => !f.alive).map((f) => f.id)
  const injured = fighters
    .filter((f) => f.alive && f.hp < f.maxHp * GAME_CONSTANTS.INJURY_HP_THRESHOLD)
    .map((f) => f.id)

  // MVP MVP 推断：剩余 hp 最高的胜方斗士
  let mvpId: string | undefined
  let bestHp = -1
  for (const f of fighters) {
    if (f.side !== winner) continue
    if (!f.alive) continue
    if (f.hp > bestHp) {
      bestHp = f.hp
      mvpId = f.id
    }
  }

  return { winner, deaths, injured, mvpId, totalTurns: turns }
}

// 占用以避免 occupiedSet/chebyshev 未使用警告（实际由 ai/resolver 间接使用）
void occupiedSet
void chebyshev
