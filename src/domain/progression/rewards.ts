// 战后结算：把一场战斗的胜负 / 阵亡 / 投降换算成 gold 与 prestige 的增减，
// 再加上**看台那一半账** —— 门票、观众增减、口碑。
// 纯函数，不碰存档也不碰 Firestore —— 调用方拿 delta 自己去 apply。
//
// 奖金按**赛事档次**给（data/tournaments.ts），不按出战人数给：
// 五人团体战值钱是因为它是跨城邀请赛，不是因为派了五个人。
//
// 两条收入路线（docs/06 §3.2.1）：
//   受邀客场 —— 城邦发彩头，门票是主办方的，你只拿名次钱
//   自办主场 —— 先掏主办费，没有城邦彩头，但门票分成归你
// 所以"赢"和"办得好看"是两件事：前者拿彩头，后者拿门票与观众。

import { AUDIENCE, SETTLEMENT, getTicketPrice, type TicketPriceId } from '../../data/audience'
import { PRESTIGE_PENALTY } from '../../data/progression'
import { TOURNAMENTS, type MatchTier, type TournamentDef } from '../../data/tournaments'
import type { Rng } from '../rng'
import type { Manager } from '../../models/Manager'
import type { Side } from '../../models/Battle'

import { socialStatusFor } from './status'

export interface SettleBattleInput {
  tier: MatchTier
  /**
   * 报名时那张名帖上的赛事表（第二季起彩头按赛季放大，见 season.ts seasonDef）。
   * 省掉就按 TOURNAMENTS 原表 —— 名帖上写多少，结算就给多少。
   */
  def?: TournamentDef
  winner: Side | 'draw'
  /** 玩家本场派出的斗士数。奖金由档次决定，这里只用来核对。 */
  blueCount: number
  /** 己方阵亡人数 */
  blueDeaths: number
  /** 己方投降人数 */
  blueSurrenders: number
  /** 用战斗 seed 派生，保证同一场战斗奖金可复现 */
  rng: Rng
  /** 演出侧。省掉就只结算彩头与声望（老测试、无观众场景仍然可用）。 */
  show?: ShowInput
  /**
   * 战前军令的胜利声望倍率（己方出战者取平均，见 data/tactics.ts）。
   * 只乘赢下来的那一份；省掉 = 1。
   */
  tacticPrestigeMult?: number
}

export interface ShowInput {
  /** true = 自办主场（付主办费、收门票、没有城邦彩头） */
  hosted: boolean
  /** 到场人数 —— 报名时就定死，结算复用同一个数字 */
  attendance: number
  ticket: TicketPriceId
  /** 本场演出精彩度 0-100，由看台情绪曲线得出（domain/audience/crowd.ts） */
  excitement: number
  /** 结算前的观众盘与口碑 */
  audience: number
  satisfaction: number
  /** 观众盘上限（竞技场设施等级决定） */
  audienceCap: number
  /** 档次的观众侧参数（data/audience.ts 的 TIER_AUDIENCE） */
  level: number
  hostCost: number
}

export interface ShowSettlement {
  attendance: number
  /** 毛票房 = 到场 × 票面价 */
  grossBox: number
  /** 经理实得门票（抽成后）；客场恒为 0 */
  ticketNet: number
  hostCost: number
  excitement: number
  /** 结算后的口碑（滑动平均） */
  satisfaction: number
  audienceDelta: number
  audienceAfter: number
}

/** 结算明细的种类 —— UI 按它换语言；label 是对应的中文句子 */
export type SettlementLineKey =
  | 'win'
  | 'hostWin'
  | 'lose'
  | 'draw'
  | 'surrender'
  | 'death'
  | 'hostCost'
  | 'tickets'
  | 'tactic'

export interface SettlementLine {
  label: string
  gold?: number
  prestige?: number
  /** 结构化版本（多语言显示用）。params.tier 是赛事档次 key。 */
  key?: SettlementLineKey
  params?: Readonly<Record<string, string | number>>
}

export interface BattleSettlement {
  gold: number
  prestige: number
  /** 逐条明细，UI 直接渲染成一张战利品清单 */
  lines: readonly SettlementLine[]
  /** 看台那一半账。没传 show 就没有。 */
  show?: ShowSettlement
}

/** 算一场战斗的奖励 delta。不做 clamp —— clamp 在 applySettlement 里连同存档一起做。 */
export function settleBattle(input: SettleBattleInput): BattleSettlement {
  const table = input.def ?? TOURNAMENTS[input.tier]
  const lines: SettlementLine[] = []
  const tier = input.tier

  let gold: number
  let prestige: number

  const hosted = input.show?.hosted ?? false

  if (input.winner === 'blue') {
    // 自办主场：赏金本来就是你自己出的，赢了不会有人再给你一份
    gold = hosted ? 0 : input.rng.int(table.goldWinMin, table.goldWinMax)
    prestige = table.prestigeWin
    lines.push({
      label: hosted ? `${table.label}主场胜出` : `${table.label}胜出`,
      gold,
      prestige,
      key: hosted ? 'hostWin' : 'win',
      params: { tier },
    })
  } else if (input.winner === 'red') {
    gold = 0
    prestige = table.prestigeLose
    lines.push({ label: `${table.label}落败`, gold, prestige, key: 'lose', params: { tier } })
  } else {
    gold = 0
    prestige = table.prestigeDraw
    lines.push({ label: `${table.label}和局`, gold, prestige, key: 'draw', params: { tier } })
  }

  // 战前军令：死斗赢下来名声大噪，见好就收赢了也没多少人记得
  const mult = input.tacticPrestigeMult ?? 1
  if (input.winner === 'blue' && mult !== 1 && prestige > 0) {
    const p = Math.round(prestige * (mult - 1))
    if (p !== 0) {
      prestige += p
      const pct = Math.round((mult - 1) * 100)
      lines.push({
        label: p > 0 ? `军令加成（+${pct}%）` : `军令折扣（${pct}%）`,
        prestige: p,
        key: 'tactic',
        params: { pct: pct > 0 ? `+${pct}` : `${pct}` },
      })
    }
  }

  if (input.blueSurrenders > 0) {
    const p = PRESTIGE_PENALTY.surrender * input.blueSurrenders
    prestige += p
    lines.push({
      label: `己方投降 ×${input.blueSurrenders}`,
      prestige: p,
      key: 'surrender',
      params: { n: input.blueSurrenders },
    })
  }

  if (input.blueDeaths > 0) {
    const p = PRESTIGE_PENALTY.death * input.blueDeaths
    prestige += p
    lines.push({
      label: `己方阵亡 ×${input.blueDeaths}`,
      prestige: p,
      key: 'death',
      params: { n: input.blueDeaths },
    })
  }

  const show = input.show ? settleShow(input.show, input.winner, input.blueDeaths) : undefined
  if (show) {
    if (show.hostCost > 0) {
      gold -= show.hostCost
      lines.push({
        label: `${table.label}主办费`,
        gold: -show.hostCost,
        key: 'hostCost',
        params: { tier },
      })
    }
    if (show.ticketNet > 0) {
      gold += show.ticketNet
      const t = getTicketPrice(input.show!.ticket)
      const share = Math.round(t.managerShare * 100)
      lines.push({
        label: `门票分成（${show.attendance} 人 × ${t.price} g，实得 ${share}%）`,
        gold: show.ticketNet,
        key: 'tickets',
        params: { attendance: show.attendance, price: t.price, share },
      })
    }
  }

  return { gold, prestige, lines, show }
}

/** 看台账：门票、口碑、观众增减。docs/05 §2.4.4。 */
function settleShow(input: ShowInput, winner: Side | 'draw', blueDeaths: number): ShowSettlement {
  const ticket = getTicketPrice(input.ticket)
  const grossBox = input.hosted ? Math.round(input.attendance * ticket.price) : 0
  const ticketNet = input.hosted ? Math.round(grossBox * ticket.managerShare) : 0
  const hostCost = input.hosted ? input.hostCost : 0

  const w = SETTLEMENT.SATISFACTION_SMOOTHING
  const satisfaction = Math.round(
    Math.max(0, Math.min(100, input.satisfaction * (1 - w) + input.excitement * w)),
  )

  const won = winner === 'blue'
  let growth = won
    ? input.level * SETTLEMENT.GROWTH_PER_LEVEL_WIN * (1 + satisfaction / 100)
    : -input.level * SETTLEMENT.LOSS_PER_LEVEL
  if (won && satisfaction >= SETTLEMENT.GREAT_SHOW_SATISFACTION) {
    growth *= SETTLEMENT.GREAT_SHOW_GROWTH_MULT
  }
  if (satisfaction < SETTLEMENT.BAD_SHOW_SATISFACTION) {
    growth -= input.level * SETTLEMENT.BAD_SHOW_LOSS_MULT
  }
  // 罗马观众爱看血 —— 沙地上死人越多，下次来的人越多
  growth += blueDeaths * input.level * SETTLEMENT.DEATH_PER_LEVEL
  if (!input.hosted) growth *= AUDIENCE.AWAY_GROWTH_MULT

  const audienceAfter = Math.max(
    0,
    Math.min(input.audienceCap, Math.round(input.audience + growth)),
  )

  return {
    attendance: input.attendance,
    grossBox,
    ticketNet,
    hostCost,
    excitement: input.excitement,
    satisfaction,
    audienceDelta: audienceAfter - input.audience,
    audienceAfter,
  }
}

export interface AppliedSettlement {
  manager: Manager
  /** 本次结算是否让社会地位升级；升了带上新等级 */
  statusUp?: number
}

/** 把结算 delta 落到经理面板上：加钱、加声望（不为负）、重算社会地位、更新观众与口碑。 */
export function applySettlement(manager: Manager, s: BattleSettlement): AppliedSettlement {
  const prestige = Math.max(0, manager.prestige + s.prestige)
  const socialStatus = socialStatusFor(prestige)
  return {
    manager: {
      ...manager,
      gold: manager.gold + s.gold,
      prestige,
      socialStatus,
      ...(s.show ? { audience: s.show.audienceAfter, satisfaction: s.show.satisfaction } : null),
    },
    statusUp: socialStatus > manager.socialStatus ? socialStatus : undefined,
  }
}
