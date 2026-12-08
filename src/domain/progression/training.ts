// 训练：金币 + 斗士的一天 → 一项属性 +1（或主武器熟练 +2）。
// 纯函数。数字全在 data/training.ts，文档 docs/05 §3.3、docs/99 §7.26。
//
// 「花一天」落在 Fighter.trainedDay 上：练过的人当天不能出战、不能出远门 ——
// 和远征一个口径（busyFighterIds），这样「今天是去打小赛还是留在院里练」才是个选择。

import { getRare } from '../../data/rares'
import { TRAINING, sessionsFor } from '../../data/training'
import type { Fighter } from '../../models/Fighter'
import type { Save } from '../../models/Save'

import { awayFighterIds } from './expedition'
import { levelOf } from './facilities'

/** 练什么：六项属性之一（0-5），或主武器熟练（'weapon'） */
export type TrainingTarget = number | 'weapon'

export type TrainingBlock =
  | 'noHall' // 没建训练机构
  | 'noSlots' // 今天的名额用完了
  | 'trainedToday' // 这个人今天已经练过
  | 'notHealthy' // 伤员、挂牌、出远门的人练不了
  | 'capped' // 这一项到顶了
  | 'gold' // 钱不够

export interface TrainingQuote {
  ok: boolean
  cost: number
  /** 练完的值 */
  after: number
  /** 当前值 */
  before: number
  cap: number
  blocks: readonly TrainingBlock[]
}

/** 这一项的上限：稀有度基线 × capMult */
export function trainingCap(f: Fighter, target: TrainingTarget): number {
  const rare = getRare(f.rare)
  const base = target === 'weapon' ? rare.baseWeapon : rare.baseProperty
  return base * TRAINING.capMult
}

export function currentValue(f: Fighter, target: TrainingTarget): number {
  return target === 'weapon' ? f.proficiencies[f.preferredWeapon] : f.properties[target]
}

export function trainingCost(f: Fighter, target: TrainingTarget): number {
  const v = currentValue(f, target)
  return target === 'weapon'
    ? TRAINING.profBaseCost + TRAINING.profPerPoint * v
    : TRAINING.attrBaseCost + TRAINING.attrPerPoint * v
}

/** 今天练过的人 */
export function trainedToday(save: Save): Fighter[] {
  return save.fighters.filter((f) => f.trainedDay === save.manager.dayIndex)
}

/** 今天还剩几个训练名额 */
export function trainingSlotsLeft(save: Save): number {
  const total = sessionsFor(levelOf(save.facilities, 'training'))
  return Math.max(0, total - trainedToday(save).length)
}

/**
 * 今天抽不出身的人：出远门的 + 今天练过的。
 * 报名点将、远征挑人都用这个，不要只用 awayFighterIds —— 那样练过的人还能上场。
 */
export function busyFighterIds(save: Save): Set<string> {
  const out = awayFighterIds(save.expeditions)
  for (const f of trainedToday(save)) out.add(f.id)
  return out
}

export function quoteTraining(save: Save, f: Fighter, target: TrainingTarget): TrainingQuote {
  const before = currentValue(f, target)
  const cap = trainingCap(f, target)
  const gain = target === 'weapon' ? TRAINING.profGain : TRAINING.attrGain
  const after = Math.min(cap, before + gain)
  const cost = trainingCost(f, target)
  const blocks: TrainingBlock[] = []

  if (levelOf(save.facilities, 'training') === 0) blocks.push('noHall')
  else if (f.trainedDay === save.manager.dayIndex) blocks.push('trainedToday')
  else if (trainingSlotsLeft(save) <= 0) blocks.push('noSlots')

  const listed = (save.listings ?? []).some((l) => l.fighterId === f.id)
  const away = awayFighterIds(save.expeditions).has(f.id)
  if (f.status !== 'healthy' || listed || away) blocks.push('notHealthy')
  if (before >= cap) blocks.push('capped')
  if (save.manager.gold < cost) blocks.push('gold')

  return { ok: blocks.length === 0, cost, before, after, cap, blocks }
}

/** 练完的斗士。不检查条件 —— 先 quoteTraining */
export function applyTraining(f: Fighter, target: TrainingTarget, dayIndex: number): Fighter {
  const gain = target === 'weapon' ? TRAINING.profGain : TRAINING.attrGain
  const cap = trainingCap(f, target)
  const base = { ...f, trainedDay: dayIndex, trainedCount: (f.trainedCount ?? 0) + 1 }
  if (target === 'weapon') {
    const prof = [...f.proficiencies] as unknown as number[]
    prof[f.preferredWeapon] = Math.min(cap, prof[f.preferredWeapon] + gain)
    return { ...base, proficiencies: prof as unknown as Fighter['proficiencies'] }
  }
  const props = [...f.properties] as unknown as number[]
  props[target] = Math.min(cap, props[target] + gain)
  return { ...base, properties: props as unknown as Fighter['properties'] }
}
