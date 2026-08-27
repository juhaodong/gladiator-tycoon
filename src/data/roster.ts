// 宿舍床位与斗士出手。[补全] —— docs 里没有这一块。
//
// 为什么要有床位：名册无上限的时候，「招不招」从来不是一个决定 ——
// 反正多养一个只是慢慢流失的物资，玩家感觉不到。床位一封顶，
// 每次招募都得先回答「那卖掉谁」。
//
// 宿舍**不占 docs/05 §3 的七个设施槽**，它是独立扩建的。理由记在 docs/99 §7.12：
// 七格在策划案里全部有主，硬塞第八格会和 docs 打架。

/** 宿舍扩建档位。第 0 档是开局自带。 */
export const BARRACKS_TIERS: readonly { beds: number; cost: number; label: string }[] = [
  { beds: 6, cost: 0, label: '土屋通铺' },
  { beds: 10, cost: 400, label: '加盖一排' },
  { beds: 14, cost: 1200, label: '石砌宿舍' },
  { beds: 20, cost: 3000, label: '两层营房' },
]

/**
 * 卖给中介：当日成交，必成，但压价压得狠。
 * 这是「我现在就要这张床」的答案。
 */
export const BROKER_RATE = 0.55

/**
 * 挂到奴隶市场的三档要价，以及每天卖出去的概率。
 *
 * 要价越高越难出手 —— 这是玩家自己定价的赌局：
 * 贱卖两天就走，高价挂满七天多半还砸在手里，而这七天床一直占着、人一直在吃。
 */
export const ASK_TIERS: readonly {
  key: AskKey
  label: string
  /** 相对 fighter.value 的倍数 */
  rate: number
  /** 每日成交概率 */
  dailyChance: number
  /** 给玩家看的预期 */
  hint: string
}[] = [
  { key: 'cheap', label: '贱卖', rate: 0.8, dailyChance: 0.55, hint: '一两天就有人要' },
  { key: 'market', label: '市价', rate: 1.1, dailyChance: 0.3, hint: '三五天，多半能出' },
  { key: 'greedy', label: '高价', rate: 1.5, dailyChance: 0.1, hint: '愿者上钩，一半机会砸手里' },
]

export type AskKey = 'cheap' | 'market' | 'greedy'

/** 挂多少天没人要就撤牌。撤牌不退钱 —— 亏的是时间和床位。 */
export const LISTING_DAYS = 7
