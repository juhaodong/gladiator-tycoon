// 剧情与提示该演哪一段。纯函数：**从存档推导**，和 guide.ts 一个思路。
//
// 每段一个条件，满足了、又没演过，就排进队列；同一时刻只演一段（STORY_BEATS 的顺序即优先级）。
// 看过的 id 记在 Save.story.seen —— 只记「演过了」，不记「走到第几章」。
//
// 老存档没有 story 字段：剧情的几段都带着时间窗（序章只在前三天、周赛只在第一个周赛那周……），
// 所以玩了二十天的人不会被一口气灌下整季的对白。

import { GAME_CONSTANTS } from '../../data/constants'
import {
  FOOD_WARN_DAYS,
  GATES_TIP_DAY,
  STORY_BEATS,
  type StoryBeatDef,
  type StoryBeatId,
} from '../../data/story'
import { SEASON_DAYS } from '../../data/tournaments'
import type { Save } from '../../models/Save'

import { levelOf } from './facilities'
import { barracksState } from './roster'
import { seasonDay } from './schedule'

/** 存档的第一季（dayIndex 1..SEASON_DAYS）。故事只讲第一季 */
function inFirstSeason(save: Save): boolean {
  return save.manager.dayIndex <= SEASON_DAYS
}

function anyWin(save: Save): boolean {
  if (save.story?.firstWinDay !== undefined) return true
  return save.fighters.some((f) => (f.record?.wins ?? 0) > 0)
}

const CONDITIONS: Record<StoryBeatId, (save: Save) => boolean> = {
  // 开场信读完之后，老教头接着说。只在开头几天 —— 老存档不补
  prologue: (s) => s.manager.dayIndex <= 3 && (s.guide?.letterSeen ?? false),
  firstWin: (s) => anyWin(s),
  // 第一季的第一个周赛那一周（第 7-13 天），手上有人了才有意义
  firstWeekly: (s) => {
    const d = seasonDay(s.manager.dayIndex)
    return inFirstSeason(s) && d >= 7 && d < 14 && s.fighters.length > 0
  },
  firstDeath: (s) => (s.story?.fallen ?? 0) > 0,
  debt: (s) => (s.debt?.amount ?? 0) > 0,
  status3: (s) => s.manager.socialStatus >= 3,
  monthly: (s) => {
    const d = seasonDay(s.manager.dayIndex)
    return inFirstSeason(s) && d >= 15 && d < 20
  },
  finaleEve: (s) => {
    const d = seasonDay(s.manager.dayIndex)
    return inFirstSeason(s) && d >= SEASON_DAYS - 1 && s.story?.finale === undefined
  },
  endingWon: (s) => s.story?.finale === 'won',
  endingLost: (s) => s.story?.finale === 'lost',

  tipInjury: (s) => s.fighters.some((f) => f.status === 'injured'),
  tipGates: (s) => s.manager.dayIndex >= GATES_TIP_DAY && s.manager.socialStatus < 3,
  tipFood: (s) => {
    const eaters = s.fighters.filter((f) => f.status !== 'dead' && f.status !== 'retired').length
    const daily = Math.max(1, eaters) * GAME_CONSTANTS.LIFESTOCK_COST_PER_FIGHTER_DAY
    return s.manager.lifestock < daily * FOOD_WARN_DAYS || s.manager.lifestock < 60
  },
  tipTraining: (s) => levelOf(s.facilities, 'training') > 0,
  tipAudience: (s) => s.guide?.hosted ?? false,
  tipBeds: (s) =>
    s.fighters.length > 0 && barracksState(s.manager.barracksTier ?? 0, s.fighters).free === 0,
}

export function storyBeat(id: StoryBeatId): StoryBeatDef {
  const def = STORY_BEATS.find((b) => b.id === id)
  if (!def) throw new Error(`Unknown story beat: ${id}`)
  return def
}

/** 现在该演的那一段；没有就是 undefined */
export function pendingBeat(save: Save): StoryBeatDef | undefined {
  if (save.bankruptAt !== undefined) return undefined
  const seen = new Set(save.story?.seen ?? [])
  return STORY_BEATS.find((b) => !seen.has(b.id) && CONDITIONS[b.id](save))
}

/** 已经演过的段落（经理手册里能翻回去看） */
export function seenBeats(save: Save): StoryBeatDef[] {
  const seen = new Set(save.story?.seen ?? [])
  return STORY_BEATS.filter((b) => seen.has(b.id))
}

/**
 * 两个结局互斥：演了一个，另一个就当演过了。
 * 不然理论上（终局赛结果只写一次，不会发生，但防一手）会连演两个结局。
 */
export function markSeen(save: Save, id: StoryBeatId): Save {
  const seen = new Set(save.story?.seen ?? [])
  seen.add(id)
  if (id === 'endingWon') seen.add('endingLost')
  if (id === 'endingLost') seen.add('endingWon')
  const def = storyBeat(id)
  const r = def.reward
  const manager = r
    ? {
        ...save.manager,
        gold: save.manager.gold + (r.gold ?? 0),
        influence: save.manager.influence + (r.influence ?? 0),
        prestige: save.manager.prestige + (r.prestige ?? 0),
      }
    : save.manager
  // 奖励只在第一次演的时候给：已经在 seen 里就原样返回
  if (save.story?.seen?.includes(id)) return save
  return { ...save, manager, story: { ...(save.story ?? {}), seen: [...seen] } }
}
