// 远征的派出与结算。纯函数 —— 进状态，出新状态 + 一份可读的战果。
//
// 时间模型和赛程不一样：赛程是「今天有什么」，远征是「派出去之后要过几天」。
// 所以它**必须落库**（`Save.expeditions`）—— 它是唯一跨天的玩家承诺。

import {
  CAPTIVE_RARE_WEIGHTS,
  EXPEDITIONS,
  SQUAD_QUALITY,
  type ExpeditionDef,
  type ExpeditionKind,
} from '../../data/expeditions'
import type { RareType } from '../../data/rares'
import type { Fighter } from '../../models/Fighter'
import type { Rng } from '../rng'

import { brokerPrice, type LudusIssue } from './roster'

/** 一支在外面的队伍。落在 Save.expeditions 里。 */
export interface ActiveExpedition {
  /** 稳定 id，UI 用来做 key，也用来撤 */
  id: string
  kind: ExpeditionKind
  fighterIds: string[]
  /** 哪天派出去的 */
  startedDay: number
  /** 哪天回来。收工推进到这一天（或更晚）就结算。 */
  returnsDay: number
}

export interface ExpeditionCheck {
  ok: boolean
  reasons: readonly string[]
  /** reasons 的结构化版本，一一对应 */
  issues: readonly LudusIssue[]
}

/** 正在外面的人的 id。**赛程与口粮都要用它**，所以只有这一处口径。 */
export function awayFighterIds(exps: readonly ActiveExpedition[] | undefined): Set<string> {
  const s = new Set<string>()
  for (const e of exps ?? []) for (const id of e.fighterIds) s.add(id)
  return s
}

/** 队伍素质系数：六维均值和基准比，夹在上下限之间。 */
export function squadQuality(squad: readonly Fighter[]): number {
  if (squad.length === 0) return SQUAD_QUALITY.min
  let sum = 0
  let n = 0
  for (const f of squad) {
    for (const p of f.properties) {
      sum += p
      n++
    }
  }
  const avg = n > 0 ? sum / n : 0
  const raw = avg / SQUAD_QUALITY.baseline
  return Math.min(SQUAD_QUALITY.max, Math.max(SQUAD_QUALITY.min, raw))
}

/** 能不能派这一趟 —— 人数、影响力、有没有人已经在外面，逐条说清楚。 */
export function checkExpedition(input: {
  def: ExpeditionDef
  squad: readonly Fighter[]
  influence: number
  away: ReadonlySet<string>
}): ExpeditionCheck {
  const { def, squad, influence, away } = input
  const reasons: string[] = []
  const issues: LudusIssue[] = []
  if (squad.length !== def.squadSize) {
    reasons.push(`这趟要 ${def.squadSize} 人，现在选了 ${squad.length} 人`)
    issues.push({
      code: 'expedition.squadSize',
      params: { need: def.squadSize, have: squad.length },
    })
  }
  if (influence < def.minInfluence) {
    reasons.push(`影响力不够（要 ${def.minInfluence}，现有 ${influence}）`)
    issues.push({
      code: 'expedition.influence',
      params: { need: def.minInfluence, have: influence },
    })
  }
  for (const f of squad) {
    if (away.has(f.id)) {
      reasons.push(`${f.name} 已经在外面了`)
      issues.push({ code: 'expedition.away', params: { name: f.name } })
    } else if (f.status === 'injured') {
      reasons.push(`${f.name} 还在养伤`)
      issues.push({ code: 'expedition.injured', params: { name: f.name } })
    } else if (f.status === 'dead' || f.status === 'retired') {
      reasons.push(`${f.name} 不在册了`)
      issues.push({ code: 'expedition.gone', params: { name: f.name } })
    }
  }
  return { ok: reasons.length === 0, reasons, issues }
}

/** 派出去。不做校验 —— 调用方先过 checkExpedition。 */
export function startExpedition(input: {
  kind: ExpeditionKind
  fighterIds: readonly string[]
  dayIndex: number
}): ActiveExpedition {
  const def = EXPEDITIONS[input.kind]
  return {
    id: `exp:${input.dayIndex}:${input.kind}:${input.fighterIds.join(',')}`,
    kind: input.kind,
    fighterIds: [...input.fighterIds],
    startedDay: input.dayIndex,
    returnsDay: input.dayIndex + def.days,
  }
}

export interface ExpeditionOutcome {
  kind: ExpeditionKind
  label: string
  /** 队伍里每个人的名字，按出发时的顺序 */
  names: readonly string[]
  lifestock: number
  gold: number
  influence: number
  prestige: number
  /** 受伤回来的 */
  injured: readonly string[]
  /**
   * 没回来的。**给整个 Fighter 而不只是名字** —— 讣告要写他的身世、战绩、绰号，
   * 一个字符串写不出讣告。见 docs/99 §7.22。
   */
  died: readonly Fighter[]
  /** 押回来、进了名册的俘虏 */
  captives: readonly Fighter[]
  /**
   * 抓回来了但**没有床位**的，当场卖给了中介。
   * 不这么处理的话只有两条路：凭空塞人（宿舍上限就成了摆设），
   * 或者悄悄丢掉（玩家会以为是 bug）。折成钱是唯一说得通的第三条。
   */
  sold: readonly { name: string; price: number }[]
}

export interface ResolveExpeditionsInput {
  expeditions: readonly ActiveExpedition[] | undefined
  fighters: readonly Fighter[]
  dayIndex: number
  rng: Rng
  /** 还能塞下几个俘虏。满了的话抓回来的当场折成钱。 */
  freeBeds?: number
  /** 造一个指定稀有度的俘虏。由调用方注入 —— domain 不认识 generateFighter 的随机源。 */
  spawnCaptive?: (rare: RareType) => Fighter
}

export interface ResolveExpeditionsOutput {
  /** 还没到期的，原样留着 */
  remaining: ActiveExpedition[]
  /** 今天回来的那些的战果 */
  outcomes: ExpeditionOutcome[]
  /** 伤亡打上去之后的名册（死的会被标 dead，由调用方决定怎么处理） */
  fighters: Fighter[]
  lifestock: number
  gold: number
  influence: number
  prestige: number
}

/**
 * 结算今天该回来的队伍。
 *
 * 伤与死是**分开掷**的：先掷死，没死再掷伤。
 * 合成一次掷（比如「30% 出事，出事里三成是死」）会让死亡率跟着受伤率走，
 * 那样就没法把「劫掠很容易挂彩但不太容易死」这种手感调出来。
 */
export function resolveExpeditions(input: ResolveExpeditionsInput): ResolveExpeditionsOutput {
  const remaining: ActiveExpedition[] = []
  const outcomes: ExpeditionOutcome[] = []
  let fighters = [...input.fighters]
  let beds = input.freeBeds ?? 0
  let lifestock = 0
  let gold = 0
  let influence = 0
  let prestige = 0

  for (const exp of input.expeditions ?? []) {
    if (input.dayIndex < exp.returnsDay) {
      remaining.push(exp)
      continue
    }

    const def = EXPEDITIONS[exp.kind]
    const squad = exp.fighterIds
      .map((id) => fighters.find((f) => f.id === id))
      .filter((f): f is Fighter => !!f && f.status !== 'dead' && f.status !== 'retired')

    // 人都不在了（卖了 / 死在别处）—— 这趟就算白跑，不给收成
    if (squad.length === 0) {
      outcomes.push({
        kind: exp.kind,
        label: def.label,
        names: [],
        lifestock: 0,
        gold: 0,
        influence: 0,
        prestige: 0,
        injured: [],
        died: [],
        captives: [],
        sold: [],
      })
      continue
    }

    const q = squadQuality(squad)
    const injured: string[] = []
    const died: Fighter[] = []

    for (const f of squad) {
      if (input.rng.next() < def.deathChance) {
        died.push({ ...f, status: 'dead' })
        continue
      }
      if (input.rng.next() < def.injuryChance) injured.push(f.name)
    }

    // 死掉的人**不带回收成** —— 他们的那一份留在外面了
    const survivors = squad.length - died.length

    // 俘虏。每个活着回来的人各掷一次。
    const captives: Fighter[] = []
    const sold: { name: string; price: number }[] = []
    if (def.captiveChance > 0 && input.spawnCaptive) {
      for (let i = 0; i < survivors; i++) {
        if (input.rng.next() >= def.captiveChance) continue
        const c = input.spawnCaptive(rollCaptiveRare(input.rng))
        if (beds > 0) {
          captives.push(c)
          beds--
        } else {
          // 没床了 —— 当场出手，折成钱。宿舍上限不能是摆设。
          sold.push({ name: c.name, price: brokerPrice(c) })
        }
      }
    }
    const gotLifestock = Math.round(survivors * def.days * def.lifestockPerHeadDay * q)
    const gotGold = Math.round(survivors * def.days * def.goldPerHeadDay * q)

    // 按 id 匹配，不按名字 —— 名册里重名是常有的事，按名字会连坐
    const injuredSet = new Set(injured)
    const diedIds = new Set(died.map((f) => f.id))
    fighters = fighters.map((f) => {
      if (!exp.fighterIds.includes(f.id)) return f
      if (diedIds.has(f.id)) return { ...f, status: 'dead' as const }
      if (injuredSet.has(f.name)) return { ...f, status: 'injured' as const, injuryDaysLeft: 3 }
      return f
    })

    fighters = [...fighters, ...captives]

    lifestock += gotLifestock
    gold += gotGold + sold.reduce((s, x) => s + x.price, 0)
    influence += def.influence * survivors
    prestige += def.prestige * survivors

    outcomes.push({
      kind: exp.kind,
      label: def.label,
      names: squad.map((f) => f.name),
      lifestock: gotLifestock,
      gold: gotGold,
      influence: def.influence * survivors,
      prestige: def.prestige * survivors,
      injured,
      died,
      captives,
      sold,
    })
  }

  return { remaining, outcomes, fighters, lifestock, gold, influence, prestige }
}

/** 按权重掷一个俘虏的稀有度。 */
function rollCaptiveRare(rng: Rng): RareType {
  const total = CAPTIVE_RARE_WEIGHTS.reduce((s, w) => s + w.weight, 0)
  let roll = rng.int(1, total)
  for (const w of CAPTIVE_RARE_WEIGHTS) {
    if (roll <= w.weight) return w.type
    roll -= w.weight
  }
  return CAPTIVE_RARE_WEIGHTS[0].type
}

/** 一趟远征的预估收成，派人之前给玩家看。 */
export function projectExpedition(def: ExpeditionDef, squad: readonly Fighter[]) {
  const q = squadQuality(squad)
  return {
    quality: q,
    lifestock: Math.round(squad.length * def.days * def.lifestockPerHeadDay * q),
    gold: Math.round(squad.length * def.days * def.goldPerHeadDay * q),
    influence: def.influence * squad.length,
    prestige: def.prestige * squad.length,
    /** 期望抓回几个人。给期望值而不是概率 —— 玩家关心的是「能不能补上一个人」 */
    captives: def.captiveChance * squad.length,
  }
}
