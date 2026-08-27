// 远征：把斗士派出去，换回粮草。[补全] —— docs 里没有这一块。
//
// 它解决的是和庄园同一个问题（生活用品没有入口），但走的是**另一条路**：
//   庄园  用金币换稳定产出 —— 建好就不用管，是资本
//   远征  用**斗士的时间**换产出 —— 每次都要挑人，是决策
//
// 决策在哪里：派出去的人不在院里，**打不了今天的赛程**。
// 于是「这三个人是去打月度锦标，还是去边境驮两百份粮回来」成为一个真问题。
// 反过来他们在外面也**不吃你的存货**（就地就食），所以派人出去当天就在省钱。
//
// 风险是分档的。护商几乎不会死人，劫掠会。这不是随机惩罚 ——
// 高回报的那条路本来就该赔得起人，否则玩家永远只选最安全的一档。

import type { RareType } from './rares'

export type ExpeditionKind = 'escort' | 'garrison' | 'raid'

export interface ExpeditionDef {
  kind: ExpeditionKind
  label: string
  blurb: string
  /** 去几天。第 N 天派出，第 N + days 天回来。 */
  days: number
  /** 要派几个人。少一个都不行 —— 凑不齐就是凑不齐。 */
  squadSize: number
  /** 每人每天带回多少生活用品（会按队伍素质浮动） */
  lifestockPerHeadDay: number
  /** 每人每天带回多少金币 */
  goldPerHeadDay: number
  /** 回来时每人涨多少影响力 / 声望 */
  influence: number
  prestige: number
  /** 每人受伤的概率 */
  injuryChance: number
  /** 每人死掉的概率。**在受伤判定之外单独掷** —— 远征会死人。 */
  deathChance: number
  /** 门槛：低于这个影响力接不到这趟差事 */
  minInfluence: number
  /**
   * 每个活着回来的人**带回一个俘虏**的概率。
   *
   * 劫掠带回来的从来不只是货 —— 这条把远征线和名册线接上了：
   * 「派人出去」不再只是补粮，也是一条**招人**的路，而且是免费的那条。
   * 护商为 0：跟着商队走的人不抓人。
   */
  captiveChance: number
  /**
   * 没能回来的人，讣告上写哪一句。
   * 战斗阵亡有致命一击那句纪事可写，远征没有 —— 没人看见他是怎么没的，
   * 这本身就是远征该有的味道。
   */
  deathLine: string
}

export const EXPEDITIONS: Record<ExpeditionKind, ExpeditionDef> = {
  escort: {
    kind: 'escort',
    label: '护商',
    blurb: '跟着商队走一趟。路上多半太平，报酬也就那样。',
    days: 3,
    squadSize: 2,
    lifestockPerHeadDay: 9,
    goldPerHeadDay: 12,
    influence: 1,
    prestige: 0,
    injuryChance: 0.06,
    deathChance: 0,
    minInfluence: 0,
    captiveChance: 0,
    deathLine: '商队回来了，清点人数时少了一个。没人说得清是在哪一段路上。',
  },
  garrison: {
    kind: 'garrison',
    label: '戍边',
    blurb: '替军团守一段墙。粮草管够，回来城里也记你一笔人情。',
    days: 6,
    squadSize: 3,
    lifestockPerHeadDay: 14,
    goldPerHeadDay: 6,
    influence: 4,
    prestige: 2,
    injuryChance: 0.14,
    deathChance: 0.02,
    minInfluence: 40,
    // 边境上抓到的多半是逃兵和越境的，不成建制
    captiveChance: 0.12,
    deathLine: '换防的名册上划掉了这个名字。军团只说「阵亡」，没有别的。',
  },
  raid: {
    kind: 'raid',
    label: '劫掠',
    blurb: '往边墙外走。带回来的都是别人的，回不来的也不止一个。',
    days: 4,
    squadSize: 4,
    lifestockPerHeadDay: 22,
    goldPerHeadDay: 30,
    influence: 2,
    prestige: 5,
    injuryChance: 0.3,
    deathChance: 0.09,
    minInfluence: 90,
    captiveChance: 0.45,
    deathLine: '队伍从墙外回来时是少了人的。没人回头去找，那边不能回头。',
  },
}

export const EXPEDITION_ORDER: readonly ExpeditionKind[] = ['escort', 'garrison', 'raid']

/**
 * 俘虏的稀有度权重。
 *
 * 比奴隶市场差得多（市场 40/35/20/5，这里 78/18/4/0）——
 * 抓回来的是村民和逃兵，不是练过的角斗士。
 * **众神化身权重为 0**：那种人不会被随手抓走，他得花钱买或者撞大运抽到。
 * 免费的路不该同时是最好的路。
 */
export const CAPTIVE_RARE_WEIGHTS: readonly { type: RareType; weight: number }[] = [
  { type: '普通', weight: 78 },
  { type: '优秀', weight: 18 },
  { type: '天才', weight: 4 },
]

/**
 * 队伍素质对收成的加权。
 *
 * 拿队伍六维均值和这个基准比：正好等于基准就是 1.0 倍。
 * 上下限卡在 0.6 ~ 1.6 —— 派精锐去驮粮该有回报，但不能让强队把这条线玩成印钞机。
 */
export const SQUAD_QUALITY = {
  /**
   * 基准值：六维均值正好等于它就是 1.0 倍。
   *
   * 定 9 是照着**实际能派出去的人**定的，不是照着理想队伍定的。
   * 普通斗士的 baseProperty 是 5（六维大致 2~8），优秀 10，一队常见货色
   * 均值也就 7 上下 —— 基准放 14 的话所有早期队伍都贴在 0.6 的地板上，
   * 「挑谁去」就不再是一个选择了。
   */
  baseline: 9,
  min: 0.6,
  max: 1.6,
} as const
