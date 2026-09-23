// 到场观众估算 —— 纯函数，同 seed 必得同一个数字。
// 报名/自办对话框里显示的"预计到场"和赛后结算用的是同一次调用结果（存进 MatchPlan.attendance）。
// 详见 docs/05-arena-management.md §2.4。

import { AUDIENCE, type TicketPrice } from '../../data/audience'
import { PROP } from '../../data/properties'
import type { Fighter } from '../../models/Fighter'
import { Rng } from '../rng'

export interface AttendanceInput {
  /** 经理的固定观众盘 manager.audience */
  fanbase: number
  /** 观众满意度 0-100 */
  satisfaction: number
  /** 座位数上限（由竞技场设施等级推出，见 seatsFor） */
  seats: number
  /** 赛事档次的关注度倍率（data/audience.ts 的 TIER_AUDIENCE） */
  hype: number
  ticket: TicketPrice
  /** true = 自办主场；false = 受邀客场（看台不是你的） */
  hosted: boolean
  /** 双方全部出场斗士 —— 名气越大越有人来看 */
  roster: readonly Fighter[]
  seed: number
}

/** 到场因素的种类 —— UI 按它换语言；label / hint 是对应的中文 */
export type AttendanceFactorKey = 'hype' | 'star' | 'ticket' | 'satisfaction' | 'away'

export interface AttendanceFactor {
  label: string
  mult: number
  hint?: string
  key?: AttendanceFactorKey
  /** hint 的结构化参数：star → n；ticket → ticket（票价 id）；satisfaction → n */
  params?: Readonly<Record<string, string | number>>
}

export interface AttendanceBreakdown {
  attendance: number
  seats: number
  soldOut: boolean
  base: number
  factors: readonly AttendanceFactor[]
}

/** 竞技场的观众盘上限 → 座位数。 */
export function seatsFor(audienceCap: number): number {
  return Math.round(audienceCap * AUDIENCE.SEAT_MULTIPLIER)
}

/** 单个斗士的"星味"—— 稀有度 + 魅力 */
export function starPowerOf(f: Fighter): number {
  const rare = AUDIENCE.STAR_POWER[f.rare] ?? 0
  return rare + f.properties[PROP.CHA] * AUDIENCE.STAR_PER_CHARISMA
}

export function estimateAttendance(input: AttendanceInput): AttendanceBreakdown {
  const base = Math.max(0, input.fanbase) + AUDIENCE.WALK_IN_BASE

  const star = input.roster.reduce((acc, f) => acc + starPowerOf(f), 0)
  const starMult = 1 + star / 100

  const satRatio = Math.max(0, Math.min(100, input.satisfaction)) / 100
  const satMult =
    AUDIENCE.SATISFACTION_MIN_MULT +
    (AUDIENCE.SATISFACTION_MAX_MULT - AUDIENCE.SATISFACTION_MIN_MULT) * satRatio

  const awayMult = input.hosted ? 1 : AUDIENCE.AWAY_ATTENDANCE_MULT

  // seed 扰动：同一场比赛永远得到同一个"今天天气/城里有没有别的热闹"
  const rng = new Rng((input.seed ^ 0x5bf03635) >>> 0)
  const noise = rng.float(AUDIENCE.NOISE[0], AUDIENCE.NOISE[1])

  const starN = Math.round(star)
  const satN = Math.round(input.satisfaction)
  const factors: AttendanceFactor[] = [
    { label: '赛事关注度', mult: input.hype, key: 'hype' },
    {
      label: '明星效应',
      mult: starMult,
      hint: `双方星味合计 ${starN}`,
      key: 'star',
      params: { n: starN },
    },
    {
      label: '票价',
      mult: input.ticket.attendanceMult,
      hint: input.ticket.name,
      key: 'ticket',
      params: { ticket: input.ticket.id },
    },
    {
      label: '口碑',
      mult: satMult,
      hint: `满意度 ${satN}`,
      key: 'satisfaction',
      params: { n: satN },
    },
  ]
  if (!input.hosted) {
    factors.push({ label: '客场', mult: awayMult, hint: '看台不是你的', key: 'away' })
  }

  const raw =
    base * input.hype * starMult * input.ticket.attendanceMult * satMult * awayMult * noise

  const attendance = Math.max(1, Math.min(input.seats, Math.round(raw)))

  return {
    attendance,
    seats: input.seats,
    soldOut: Math.round(raw) >= input.seats,
    base,
    factors,
  }
}
