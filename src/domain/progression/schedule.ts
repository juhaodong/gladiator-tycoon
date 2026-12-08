// 赛程日历。docs/06-progression.md §3「赛事系统」。
//
// 关键设计：**赛程不落库，由 dayIndex 推导。**
// 一天有哪些场子，是 hash(ownerId, dayIndex) 的纯函数 —— 同一天刷新一百次结果不变，
// 也能免费地往后看两周的日历。存档里只需要记「今天哪几场已经打过了」。

import {
  HOSTED_PER_DAY,
  DAILY_MATCH_COUNT,
  SCHEDULE_RULES,
  SEASON_DAYS,
  type MatchTier,
  type TournamentDef,
} from '../../data/tournaments'
import type { Fighter } from '../../models/Fighter'
import type { Manager } from '../../models/Manager'
import { Rng, hashSeed } from '../rng'

import { deployable, type FighterListing } from './roster'
import { seasonDef } from './season'

export interface ScheduledMatch {
  /** 稳定 id：同一天同一场永远是这个 id，用来记「已打过」 */
  id: string
  tier: MatchTier
  def: TournamentDef
  dayIndex: number
}

/** 不能报名的原因种类 —— UI 按它换语言；reasons 里的中文句子与之一一对应 */
export type EligibilityCode =
  | 'played'
  | 'hostedToday'
  | 'influence'
  | 'prestige'
  | 'socialStatus'
  | 'squad'

export interface EligibilityReason {
  code: EligibilityCode
  /** 需要多少（played 没有） */
  need?: number
  /** 现有多少（played 没有） */
  have?: number
}

export interface MatchEligibility {
  ok: boolean
  /** 不能报名的原因，逐条列给玩家看 */
  reasons: readonly string[]
  /** 与 reasons 逐条对应的结构化版本（多语言显示用） */
  details: readonly EligibilityReason[]
}

/** 赛季内的第几天（1..SEASON_DAYS）。 */
export function seasonDay(dayIndex: number): number {
  return ((dayIndex - 1) % SEASON_DAYS) + 1
}

/** 第几赛季（从 1 起）。 */
export function seasonOf(dayIndex: number): number {
  return Math.floor((dayIndex - 1) / SEASON_DAYS) + 1
}

/**
 * 某一天的赛程。
 *
 * 先摆固定档期（周赛/锦标/邀请赛/终局），再补 1-3 场无门槛小赛 ——
 * 保证玩家任何一天都有仗可打，不会因为门槛不够就卡死在主页上。
 */
export function generateDaySchedule(ownerId: string, dayIndex: number): ScheduledMatch[] {
  const sd = seasonDay(dayIndex)
  const season = seasonOf(dayIndex)
  const out: ScheduledMatch[] = []

  for (const rule of SCHEDULE_RULES) {
    const hit =
      (rule.everyNDays !== undefined && sd % rule.everyNDays === 0) ||
      (rule.onDays?.includes(sd) ?? false)
    if (hit) {
      out.push({
        id: `d${dayIndex}-${rule.tier}`,
        tier: rule.tier,
        // 第二季起城里的场子更大：对手更强、彩头更厚（docs/06 §6）
        def: seasonDef(rule.tier, season),
        dayIndex,
      })
    }
  }

  const rng = new Rng(hashSeed(`schedule:${ownerId}:${dayIndex}`))
  const dailies = rng.int(DAILY_MATCH_COUNT.min, DAILY_MATCH_COUNT.max)
  for (let i = 0; i < dailies; i++) {
    out.push({
      id: `d${dayIndex}-daily-${i}`,
      tier: 'daily',
      def: seasonDef('daily', season),
      dayIndex,
    })
  }

  return out
}

/**
 * 经理自己攒的一场（docs/06 §3.2.1）。
 *
 * 日历上的场次是城里给你的邀约；这个是你自己掏钱办的表演赛 ——
 * 同一天同一档只能办一场（id 稳定，打完记进 playedMatchIds 就消费掉了）。
 */
/** 这个赛事 id 是不是玩家自办的那一场（见 hostedMatch） */
export function isHostedId(id: string): boolean {
  return id.includes('-host-')
}

export function hostedMatch(tier: MatchTier, dayIndex: number): ScheduledMatch {
  return {
    id: `d${dayIndex}-host-${tier}`,
    tier,
    def: seasonDef(tier, seasonOf(dayIndex)),
    dayIndex,
  }
}

/** 往后看 n 天的日历。日历页用。 */
export function upcomingCalendar(
  ownerId: string,
  fromDay: number,
  days: number,
): { dayIndex: number; seasonDay: number; matches: ScheduledMatch[] }[] {
  const out = []
  for (let d = fromDay; d < fromDay + days; d++) {
    out.push({ dayIndex: d, seasonDay: seasonDay(d), matches: generateDaySchedule(ownerId, d) })
  }
  return out
}

/** 能不能报名。门槛不够、人不够、已经打过 —— 一次把原因说全。 */
export function checkEligibility(
  match: ScheduledMatch,
  manager: Manager,
  roster: readonly Fighter[],
  playedIds: readonly string[],
  /** 挂在市场上待售的人不能出战 */
  listings?: readonly FighterListing[],
  /** 正在远征的人也不能出战 —— 人不在城里 */
  away?: ReadonlySet<string>,
): MatchEligibility {
  const reasons: string[] = []
  const details: EligibilityReason[] = []
  const r = match.def.requires

  if (playedIds.includes(match.id)) {
    reasons.push('今日这场已经打过了')
    details.push({ code: 'played' })
  } else if (isHostedId(match.id) && playedIds.filter(isHostedId).length >= HOSTED_PER_DAY) {
    // 自办一天一场：场子只有一个。不限的话每天各档各办一场，
    // 门票零风险地压过受邀彩头，「受邀还是自办」就不是一个选择了。
    reasons.push('今天已经自办过一场了 —— 看台一天只坐得满一回')
    details.push({ code: 'hostedToday' })
  }
  if (r.influence !== undefined && manager.influence < r.influence) {
    reasons.push(`影响力需 ${r.influence}（现有 ${manager.influence}）`)
    details.push({ code: 'influence', need: r.influence, have: manager.influence })
  }
  if (r.prestige !== undefined && manager.prestige < r.prestige) {
    reasons.push(`声望需 ${r.prestige}（现有 ${manager.prestige}）`)
    details.push({ code: 'prestige', need: r.prestige, have: manager.prestige })
  }
  if (r.socialStatus !== undefined && manager.socialStatus < r.socialStatus) {
    reasons.push(`社会地位需 ${r.socialStatus} 级（现为 ${manager.socialStatus} 级）`)
    details.push({ code: 'socialStatus', need: r.socialStatus, have: manager.socialStatus })
  }

  const available = deployable(roster, listings, away)
  if (available.length < match.def.squadSize) {
    reasons.push(`需派 ${match.def.squadSize} 人出战（可用 ${available.length} 人）`)
    details.push({ code: 'squad', need: match.def.squadSize, have: available.length })
  }

  return { ok: reasons.length === 0, reasons, details }
}
