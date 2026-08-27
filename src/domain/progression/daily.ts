// 日推进结算：dayIndex+1、影响力自然增长、设施维护、斗士吃喝、伤员静养、随机事件。
// 纯函数 —— 进 manager + fighters + 设施等级，出新状态 + 一份可读的当日简报。
// 数值来源 docs/05-arena-management.md §2.2 / §3 / §4.1、docs/06-progression.md §4.2。

import { GAME_CONSTANTS } from '../../data/constants'
import { DAILY_SETTLEMENT } from '../../data/progression'
import { EXPEDITIONS } from '../../data/expeditions'
import type { RareType } from '../../data/rares'
import type { FallenFighter } from '../../models/Battle'
import type { Fighter } from '../../models/Fighter'
import type { Manager } from '../../models/Manager'
import type { Rng } from '../rng'

import { settleFinances, type Debt, type FinanceReport } from './debt'
import { estateState } from './estate'
import {
  awayFighterIds,
  resolveExpeditions,
  type ActiveExpedition,
  type ExpeditionOutcome,
} from './expedition'
import { rollDailyEvent, type DailyEventOutcome } from './events'
import {
  dailyUpkeep,
  kitchenDiscount,
  rollPatron,
  type FacilityLevels,
  type Upkeep,
} from './facilities'
import { resolveListings, type FighterListing, type ListingOutcome } from './roster'
import { socialStatusFor } from './status'

export interface DailyReport {
  /** 推进后的日序号 */
  dayIndex: number
  influenceGain: number
  /** 斗士吃喝（已计入厨房折扣） */
  lifestockCost: number
  /** 厨房省下的那部分，0 表示没省 */
  kitchenSaved: number
  /** 庄园今日产出的生活用品与它的开销 */
  estate: { name: string; lifestock: number; gold: number }
  /** 妓院 L3 的「贵客赞助」，没触发就是 0 */
  patronGold: number
  /** 今日在外远征、不吃存货的人数 */
  awayCount: number
  /** 今日回来的队伍带回了什么 */
  expeditions: readonly ExpeditionOutcome[]
  /**
   * 没能回来的人，已经从名册里移除，**做成了讣告**。
   * 和战斗阵亡进同一个队列（store 的 pendingFallen）—— 死在墙外和死在沙地上
   * 一样值得一封信。见 docs/99 §7.22。
   */
  lostAbroad: readonly FallenFighter[]
  /** 设施维护。gold 为负是支出，妓院那种能挣钱的为正。 */
  upkeep: Upkeep
  /** 今日康复归队的斗士名字 */
  recovered: readonly string[]
  /** 仍在静养的人数 */
  stillInjured: number
  /** 生活用品见底 —— docs/05 §2.2 的"空仓"警告线 */
  lifestockEmpty: boolean
  /** 采购 / 借贷 / 利息 / 破产。见 domain/progression/debt.ts */
  finance: FinanceReport
  /** 挂牌结算：卖掉了谁、撤了谁的牌 */
  listings: ListingOutcome
  /** 昨夜发生的事，没有就是 undefined。docs/06 §5 */
  event?: DailyEventOutcome
}

export interface AdvanceDayOutput {
  manager: Manager
  fighters: readonly Fighter[]
  /** 结算后仍挂着的牌 */
  listings: readonly FighterListing[]
  /** 结算后欠放贷人多少。还清了就是 undefined。 */
  debt?: Debt
  /** 结算后仍在外面的队伍 */
  expeditions: ActiveExpedition[]
  report: DailyReport
}

/** 在册斗士 = 会吃喝的斗士。退役的不算，死的已从存档里移除。 */
function isOnRoster(f: Fighter): boolean {
  return f.status !== 'dead' && f.status !== 'retired'
}

export interface AdvanceDayInput {
  manager: Manager
  fighters: readonly Fighter[]
  /** 设施等级。缺省按新档的初始配置算。 */
  facilities?: FacilityLevels
  /** 挂在市场上待售的斗士 */
  listings?: readonly FighterListing[]
  /** 现有欠款。没借过就不传。 */
  debt?: Debt
  /** 在外远征的队伍 */
  expeditions?: readonly ActiveExpedition[]
  /** 随机事件用。由调用方按 (ownerId, dayIndex) 派生，保证同一天结果一致。 */
  rng: Rng
  /** 「神秘陌生人」事件要造一只白送的斗士 */
  spawnFighter: () => Fighter
  /** 造一个指定稀有度的俘虏。远征抓人用。 */
  spawnCaptive?: (rare: RareType) => Fighter
  /** 宿舍还剩几张床 —— 俘虏押回来没地方睡就当场折成钱 */
  freeBeds?: number
}

export function advanceDay(input: AdvanceDayInput): AdvanceDayOutput {
  const { manager, fighters, facilities } = input

  // 远征先结算 —— 今天该回来的人得先落地，才好算他们吃不吃今天的饭。
  const exp = resolveExpeditions({
    expeditions: input.expeditions,
    fighters,
    dayIndex: manager.dayIndex + 1,
    rng: input.rng,
    freeBeds: input.freeBeds,
    spawnCaptive: input.spawnCaptive,
  })

  // 仍在外面的人**不吃你的存货**（就地就食）。这是派人出去当天就有的回报，
  // 也是「远征」和「庄园」两条线手感不同的地方：一条立刻省，一条慢慢产。
  const away = awayFighterIds(exp.remaining)
  const roster = exp.fighters.filter((f) => isOnRoster(f) && !away.has(f.id))

  // 斗士吃喝，厨房按等级打折。docs/05 §3.6
  const rawFood = roster.length * GAME_CONSTANTS.LIFESTOCK_COST_PER_FIGHTER_DAY
  const discount = kitchenDiscount(facilities)
  const lifestockCost = Math.round(rawFood * (1 - discount))
  const kitchenSaved = rawFood - lifestockCost

  // 设施维护。这是目前唯一会随玩家扩张而增长的固定支出。
  const upkeep = dailyUpkeep(facilities)

  // 庄园：生活用品**唯一**的入口。没有它这个资源就只有下水口。
  const estate = estateState(manager.estateTier)

  // 影响力：基础自然增长 + 设施产出（目前只有妓院）。
  // 在此之前影响力也是「只有一个固定水龙头」—— 每天雷打不动 +3，
  // 玩家没有任何办法加快它，而周赛和劫掠都卡着它。见 docs/99 §7.21。
  const influenceGain = GAME_CONSTANTS.INFLUENCE_DAILY_GAIN + upkeep.influence

  // 贵客赞助：偶发的大额，只有妓院 L3 有
  const patronGold = rollPatron(facilities, input.rng)

  const recovered: string[] = []
  let stillInjured = 0

  let nextFighters = exp.fighters.map((f) => {
    if (f.status !== 'injured') return f
    const left = (f.injuryDaysLeft ?? DAILY_SETTLEMENT.INJURY_RECOVER_DAYS) - 1
    if (left <= 0) {
      recovered.push(f.name)
      // 康复后把 injuryDaysLeft 摘掉 —— Firestore 不接受 undefined 字段值
      const rest = { ...f }
      delete rest.injuryDaysLeft
      return { ...rest, status: 'healthy' as const }
    }
    stillInjured++
    return { ...f, injuryDaysLeft: left }
  })

  let nextManager: Manager = {
    ...manager,
    dayIndex: manager.dayIndex + 1,
    influence: manager.influence + influenceGain + exp.influence,
    gold: manager.gold + upkeep.gold + estate.gold + exp.gold + patronGold,
    lifestock:
      manager.lifestock - lifestockCost + upkeep.lifestock + estate.lifestock + exp.lifestock,
    prestige: manager.prestige + exp.prestige,
    // 声望在别处变动，但社会地位每日重算一次以防历史存档漂移
    socialStatus: socialStatusFor(manager.prestige),
  }

  // 远征阵亡的人在这里离开名册。和战斗阵亡一个口径：死了就不再占床、不再吃饭。
  const lostAbroad: FallenFighter[] = exp.outcomes.flatMap((o) =>
    o.died.map((f) => ({
      fighter: f,
      dayIndex: manager.dayIndex + 1,
      // 没有 killerName / weapon：**没人看见他是怎么没的**，那正是远征该有的味道
      fatalLine: EXPEDITIONS[o.kind].deathLine,
    })),
  )
  if (lostAbroad.length > 0) {
    nextFighters = nextFighters.filter((f) => f.status !== 'dead')
  }

  // 挂牌结算。注意人是在这里离开名册的 —— 卖掉了就不该再吃今天的饭，
  // 但饭已经在上面扣过了：挂着的那天他确实还在院里，扣得对。
  const listingOutcome = resolveListings(input.listings ?? [], nextFighters, input.rng)
  const soldIds = new Set(listingOutcome.sold.map((s) => s.fighterId))
  nextFighters = nextFighters.filter((f) => !soldIds.has(f.id))
  nextManager = { ...nextManager, gold: nextManager.gold + listingOutcome.gold }

  // 随机事件放在日常结算**之后** —— 昨夜斗殴打伤的人不该当天就好
  const rolled = rollDailyEvent({
    manager: nextManager,
    fighters: nextFighters,
    rng: input.rng,
    spawnFighter: input.spawnFighter,
  })
  nextManager = { ...rolled.manager, socialStatus: socialStatusFor(rolled.manager.prestige) }

  // 钱粮结算必须是**最后一步** —— 今天所有进出（维护、吃喝、卖人、随机事件）
  // 都记完了，才知道到底缺多少、要不要借。放在中间的话，一个「昨夜失窃」
  // 事件就能在玩家已经借完钱之后再把金库掏空，那笔债就白借了。
  const fin = settleFinances({
    gold: nextManager.gold,
    lifestock: nextManager.lifestock,
    debt: input.debt,
    dayIndex: nextManager.dayIndex,
  })
  nextManager = { ...nextManager, gold: fin.gold, lifestock: fin.lifestock }

  return {
    manager: nextManager,
    fighters: rolled.fighters,
    listings: listingOutcome.remaining,
    debt: fin.debt,
    expeditions: exp.remaining,
    report: {
      dayIndex: nextManager.dayIndex,
      influenceGain,
      lifestockCost,
      kitchenSaved,
      estate: { name: estate.def.name, lifestock: estate.lifestock, gold: estate.gold },
      patronGold,
      awayCount: away.size,
      expeditions: exp.outcomes,
      lostAbroad,
      upkeep,
      recovered,
      stillInjured,
      // 注意：这里读的是**采购之前**的余额。settleFinances 会把它补回 0，
      // 补完再判断的话「空仓」永远是 false，玩家就再也看不到这个警告了。
      lifestockEmpty: fin.report.bought > 0,
      finance: fin.report,
      listings: listingOutcome,
      event: rolled.event,
    },
  }
}
