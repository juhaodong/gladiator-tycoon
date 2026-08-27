// 采购 → 借贷 → 复利 → 破产。纯函数，收工时跑一次。
//
// 顺序是有讲究的（见 settleFinances 的注释）：
// 先滚旧债的利息，再买粮，最后不够才借新债。
// 反过来的话，今天刚借的钱当天就要计息，等于凭空多收一天。

import { LIFESTOCK_PRICE, LOAN } from '../../data/debt'

/** 欠放贷人的账。没借过就是 undefined。 */
export interface Debt {
  /** 当前欠款总额（本息已合并 —— 复利滚进本金，账才算得清） */
  amount: number
  /** 第一次借款是哪一天 */
  since: number
  /** 到这一天还没还清就完蛋。**续借不会推迟它。** */
  dueDay: number
}

export interface FinanceInput {
  gold: number
  /** 已经扣完口粮与设施维护之后的生活用品，可能是负数 */
  lifestock: number
  debt?: Debt
  /** 结算之后的日序号 */
  dayIndex: number
}

export interface FinanceReport {
  /** 临时采购了多少生活用品 */
  bought: number
  /** 采购花了多少金币 */
  boughtCost: number
  /** 今天新借了多少 */
  borrowed: number
  /** 今天滚出来多少利息 */
  interest: number
  /** 到期日强制划走了多少金币还债（平时是 0 —— 平时还不还是玩家的选择） */
  forcedRepay: number
  /** 结算后还欠多少 */
  owed: number
  /** 还剩几天到期；没欠债时为 undefined */
  daysLeft?: number
  /** 到期没还清 —— 完了 */
  bankrupt: boolean
}

export interface FinanceOutput {
  gold: number
  lifestock: number
  debt?: Debt
  report: FinanceReport
}

/**
 * 收工时的钱粮结算。
 *
 * 为什么要自动采购而不是让玩家手动买：**你不能不喂人**。
 * 让玩家「忘了买粮所以斗士饿死」不是有意思的失败，只是烦人。
 * 有意思的失败是「我知道我在借钱，我赌下一场能赢回来」。
 */
export function settleFinances(input: FinanceInput): FinanceOutput {
  let gold = input.gold
  let lifestock = input.lifestock
  let debt = input.debt

  let interest = 0
  // 1. 先给旧债滚利息。今天刚借的不该当天就计息。
  if (debt && debt.amount > 0) {
    interest = Math.round(debt.amount * LOAN.dailyRate)
    debt = { ...debt, amount: debt.amount + interest }
  }

  // 2. 生活用品见底 → 临时采购补到 0
  let bought = 0
  let boughtCost = 0
  if (lifestock < 0) {
    bought = -lifestock
    boughtCost = bought * LIFESTOCK_PRICE
    lifestock = 0
    gold -= boughtCost
  }

  // 3. 金币被买穿了 → 借。缺多少借多少。
  let borrowed = 0
  if (gold < 0) {
    borrowed = -gold
    gold = 0
    debt = debt
      ? { ...debt, amount: debt.amount + borrowed }
      : { amount: borrowed, since: input.dayIndex, dueDay: input.dayIndex + LOAN.graceDays }
  }

  // 4. 到期这一天，手头有多少先强制还多少。
  //
  // 为什么要强制：到期日已经没有决策了 —— 付得起就付，付不起就完。
  // 平时不自动还是对的（拿钱去买人、赌下一场赢回来，那是玩家的选择），
  // 但让一个坐拥一万金币、只是忘了点「还债」的玩家破产，是界面陷阱，不是失败。
  let forcedRepay = 0
  if (debt && debt.amount > 0 && input.dayIndex >= debt.dueDay && gold > 0) {
    forcedRepay = Math.min(gold, debt.amount)
    gold -= forcedRepay
    debt = { ...debt, amount: debt.amount - forcedRepay }
  }

  // 5. 到期还没还清 → 破产
  const owed = debt?.amount ?? 0
  const bankrupt = !!debt && owed > 0 && input.dayIndex >= debt.dueDay

  return {
    gold,
    lifestock,
    debt: owed > 0 ? debt : undefined,
    report: {
      bought,
      boughtCost,
      borrowed,
      interest,
      forcedRepay,
      owed,
      daysLeft: debt && owed > 0 ? Math.max(0, debt.dueDay - input.dayIndex) : undefined,
      bankrupt,
    },
  }
}

export interface RepayResult {
  gold: number
  debt?: Debt
  paid: number
}

/** 还债。给多少还多少，还清就销账（连带期限一起清）。 */
export function repay(gold: number, debt: Debt | undefined, amount: number): RepayResult {
  if (!debt || debt.amount <= 0) return { gold, debt: undefined, paid: 0 }
  const paid = Math.max(0, Math.min(amount, gold, debt.amount))
  const left = debt.amount - paid
  return {
    gold: gold - paid,
    debt: left > 0 ? { ...debt, amount: left } : undefined,
    paid,
  }
}

/** 拖到期满一共要还多少 —— 借钱之前该让玩家看见这个数。 */
export function projectedDebt(amount: number, days: number): number {
  return Math.round(amount * Math.pow(1 + LOAN.dailyRate, Math.max(0, days)))
}
