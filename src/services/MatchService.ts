// 报名/自办的"筹办"那一半：物色对手、估到场、算这一场大概能进多少钱。
// 纯计算，不写存档 —— 写存档发生在 BattleService.start 打完之后。
//
// UI 只跟这一层打交道，不直接调 domain。

import { AUDIENCE, TIER_AUDIENCE, getTicketPrice, type TicketPriceId } from '../data/audience'
import { CROWD_MOOD } from '../data/audience'
import {
  estimateAttendance,
  seatsFor,
  type AttendanceBreakdown,
} from '../domain/audience/attendance'
import { runCrowd, type CrowdSummary } from '../domain/audience/crowd'
import {
  audienceCap,
  generateOpponents,
  opponentTactics,
  tacticCrowdMood,
  teamPower,
  type ScheduledMatch,
} from '../domain/progression'
import { randomSeed } from '../domain/rng'
import type { TacticId } from '../data/tactics'
import type { BattleEvent } from '../models/Battle'
import type { Fighter } from '../models/Fighter'
import type { MatchPlan } from '../models/Match'
import type { Save } from '../models/Save'

export interface PreviewInput {
  save: Save
  match: ScheduledMatch
  blueIds: readonly string[]
  hosted: boolean
  ticket: TicketPriceId
  seed?: number
  /** 不传 = 按 seed 物色一批新对手；传了就沿用（改票价时不换人） */
  redRoster?: readonly Fighter[]
  /** 玩家给自己人下的军令（缺 = 照常） */
  blueTactics?: Readonly<Record<string, TacticId>>
}

export interface MatchPreview {
  plan: MatchPlan
  attendance: AttendanceBreakdown
  bluePower: number
  redPower: number
  /** 自办时的门票分成预估；客场为 0 */
  expectedTicketNet: number
  expectedGross: number
  hostCost: number
}

/** 老存档没有 satisfaction 字段 —— 一律按 50 读。 */
export function managerSatisfaction(save: Save): number {
  return save.manager.satisfaction ?? AUDIENCE.DEFAULT_SATISFACTION
}

export class MatchService {
  /** 换一批对手 / 新的一场比赛 */
  newSeed(): number {
    return randomSeed()
  }

  preview(input: PreviewInput): MatchPreview {
    const tierAudience = TIER_AUDIENCE[input.match.tier]
    const ticket = getTicketPrice(input.ticket)
    const seed = input.seed ?? randomSeed()

    const blueRoster = input.save.fighters.filter((f) => input.blueIds.includes(f.id))
    const avgBlue = blueRoster.length > 0 ? teamPower(blueRoster) / blueRoster.length : 0

    const redRoster =
      input.redRoster ??
      generateOpponents({
        seed,
        count: input.match.def.squadSize,
        targetPower: avgBlue,
        powerMult: input.match.def.opponentPower,
        basePower: input.match.def.basePower,
      })

    const attendance = estimateAttendance({
      fanbase: input.save.manager.audience,
      satisfaction: managerSatisfaction(input.save),
      seats: seatsFor(audienceCap(input.save.facilities)),
      hype: tierAudience.hype,
      ticket,
      hosted: input.hosted,
      roster: [...blueRoster, ...redRoster],
      seed,
    })

    // 军令：蓝方是玩家挑的，红方按 seed 抽 —— 名帖上给玩家看过，开打就是这一道
    const tactics: Record<string, TacticId> = {
      ...opponentTactics(
        seed,
        redRoster.map((f) => f.id),
      ),
    }
    for (const id of input.blueIds) tactics[id] = input.blueTactics?.[id] ?? 'standard'

    const plan: MatchPlan = {
      match: input.match,
      blueIds: input.blueIds,
      redRoster,
      seed,
      hosted: input.hosted,
      ticket: input.ticket,
      attendance: attendance.attendance,
      tactics,
    }

    const expectedGross = input.hosted ? attendance.attendance * ticket.price : 0
    return {
      plan,
      attendance,
      bluePower: teamPower(blueRoster),
      redPower: teamPower(redRoster),
      expectedGross,
      expectedTicketNet: input.hosted ? Math.round(expectedGross * ticket.managerShare) : 0,
      hostCost: input.hosted ? tierAudience.hostCost : 0,
    }
  }

  /**
   * 观众入场时的情绪：票价与口碑决定他们"带着什么心情坐下"；
   * 传了 plan 的话，场上的军令也算 —— 名帖贴出「死斗」，看台先热一截。
   */
  startMood(save: Save, ticketId: TicketPriceId, plan?: MatchPlan): number {
    const ticket = getTicketPrice(ticketId)
    const sat = managerSatisfaction(save)
    const orders = plan
      ? tacticCrowdMood(plan.tactics, [...plan.blueIds, ...plan.redRoster.map((f) => f.id)])
      : 0
    return Math.max(
      CROWD_MOOD.MIN,
      Math.min(CROWD_MOOD.MAX, CROWD_MOOD.START + ticket.moodBias + (sat - 50) / 5 + orders),
    )
  }

  /**
   * 看台情绪汇总。直播中 UI 用它算"到目前为止"的气氛 ——
   * runCrowd 是前缀稳定的折叠，所以直播算出来的反应和赛后回放完全一致。
   */
  crowdFor(input: {
    events: readonly BattleEvent[]
    roster: readonly Fighter[]
    seed: number
    startMood: number
  }): CrowdSummary {
    return runCrowd(input)
  }
}

export type { CrowdSummary, CrowdReaction } from '../domain/audience/crowd'
export type { AttendanceBreakdown, AttendanceFactor } from '../domain/audience/attendance'
