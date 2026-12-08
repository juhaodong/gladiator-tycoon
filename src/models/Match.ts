// 一场比赛在"点将完毕"与"开赛"之间要带的东西。
//
// 关键约定：**对手、到场人数、票价在报名时就定死**，赛后结算复用同一份数据 ——
// 玩家在名帖上看到的预估，就是他最后拿到的钱。详见 docs/05 §2.4.1。

import type { TicketPriceId } from '../data/audience'
import type { TacticId } from '../data/tactics'
import type { ScheduledMatch } from '../domain/progression'
import type { Fighter } from './Fighter'

export interface MatchPlan {
  match: ScheduledMatch
  blueIds: readonly string[]
  /** 报名时就物色好、并且给玩家看过的对手 */
  redRoster: readonly Fighter[]
  seed: number
  /** true = 自办主场（付主办费、收门票、没有城邦彩头） */
  hosted: boolean
  ticket: TicketPriceId
  /** 预计到场 = 实际到场 */
  attendance: number
  /**
   * 战前军令，按斗士 id（蓝方玩家挑，红方报名时按 seed 抽好、名帖上给玩家看过）。
   * 缺 = 照常。docs/02 §9.1
   */
  tactics?: Readonly<Record<string, TacticId>>
}
