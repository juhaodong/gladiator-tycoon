// 新手引导的进度。纯函数：**从存档推导，不落库**。
//
// 为什么不存"教程走到第几步"：那种字段一旦和实际状态对不上就会骗人 ——
// 玩家明明已经有三个斗士了，引导还在说"去招一个人"。
// 改成每一步自己回答"我做完了吗"，存档是唯一真相，读档、换设备、
// 中途重开都不会错位。
//
// 唯一推导不出来的是"自办过一场"：`playedMatchIds` 收工时会清空，事后查不出来，
// 所以它和"信看过没""单子收起没"一起记在存档的 guide 字段里（models/Save.ts）——
// 记的是**发生过什么**，不是"走到第几步"，所以仍然不会和实际状态打架。

import { fighterRecord } from '../../models/Fighter'
import type { Save } from '../../models/Save'

export type GuideStepId = 'recruit' | 'fight' | 'endday' | 'host' | 'train'

export interface GuideStep {
  id: GuideStepId
  /** 卷轴上的一行字 */
  title: string
  /** 展开后的一句话：为什么要做这件事 */
  why: string
  /** 去哪儿做 */
  where: string
  done: boolean
}

export interface GuideProgress {
  steps: readonly GuideStep[]
  /** 当前该做的那一步；全做完是 undefined */
  current?: GuideStep
  doneCount: number
  allDone: boolean
}

export interface GuideFlags {
  /** 玩家自办过一场（存档里的 guide.hosted，见文件头） */
  hosted?: boolean
}

/**
 * 该不该给这个存档看开场信。
 *
 * 除了"没看过"，还要求这确实是**一局还没开始的存档** —— 否则给 guide 字段
 * 加上去的那天，所有老玩家都会被一封"欢迎新任经理"的信糊脸。
 */
export function shouldShowOpeningLetter(save: Save): boolean {
  if (save.guide?.letterSeen) return false
  return save.manager.dayIndex === 1 && save.fighters.length === 0 && totalFights(save) === 0
}

/** 这个存档里所有斗士打过的总场次。 */
export function totalFights(save: Save): number {
  return save.fighters.reduce((n, f) => n + fighterRecord(f).fights, 0)
}

export function guideProgress(save: Save, flags: GuideFlags = {}): GuideProgress {
  const hosted = flags.hosted ?? save.guide?.hosted ?? false
  const steps: GuideStep[] = [
    {
      id: 'recruit',
      title: '招一个斗士',
      why: '手上没人就没法出战。摊位上是看得见的人，船货是 300 金币盲抽。',
      where: '院子左边「市场」',
      done: save.fighters.length > 0,
    },
    {
      id: 'fight',
      title: '打一场小赛',
      why: '点将之后会先让你看清对手 —— 属性、武器、技能都摊开，再决定要不要上。',
      where: '院子下沿「今日赛程」的名帖',
      done: totalFights(save) > 0,
    },
    {
      id: 'endday',
      title: '收工，过一天',
      why: '伤员要养、粮要吃、赛程和市场都会换一批。日子是这个游戏的心跳。',
      where: '右下角的铜盘',
      done: save.manager.dayIndex > 1,
    },
    {
      id: 'host',
      title: '自办一场，卖你自己的票',
      why: '受邀是押胜负，自办是卖票：先掏主办费、自己定票价，门票分成归你。',
      where: '赛程条最右的「自办一场」',
      done: hosted,
    },
    {
      id: 'train',
      title: '建训练机构，练一次人',
      why: '金币变成战力有两条路：去市场买现成的，或者把自己院里的人练出来。练过的人当天不上场。',
      where: '训练所里的「训练机构」；建好后去斗士档案里练',
      done: save.guide?.trained ?? false,
    },
  ]

  const doneCount = steps.filter((s) => s.done).length
  // 按顺序给出"下一步该干嘛"，前面跳过的也不催
  const current = steps.find((s) => !s.done)
  return { steps, current, doneCount, allDone: doneCount === steps.length }
}
