// 剧情与提示该演哪一段。纯函数：**从存档推导**，和 guide.ts 一个思路。
//
// 每段一个条件，满足了、又没演过，就排进队列；同一时刻只演一段（STORY_BEATS 的顺序即优先级）。
// 看过的 id 记在 Save.story.seen —— 只记「演过了」，不记「走到第几章」。
//
// 老存档没有 story 字段：剧情的几段都带着时间窗（序章只在前三天、周赛只在第一个周赛那周……），
// 所以玩了二十天的人不会被一口气灌下整季的对白。

import { GAME_CONSTANTS } from '../../data/constants'
import {
  ENDING_PAIRS,
  FOOD_WARN_DAYS,
  GATES_TIP_DAY,
  SEASON_TIP_DAY,
  STORY_BEATS,
  STORY_WINDOWS,
  type StoryBeatDef,
  type StoryBeatId,
} from '../../data/story'
import { SEASON_DAYS } from '../../data/tournaments'
import type { Save } from '../../models/Save'

import { levelOf } from './facilities'
import { barracksState } from './roster'
import { seasonDay, seasonOf } from './schedule'

/** 存档的第一季（dayIndex 1..SEASON_DAYS） */
function inFirstSeason(save: Save): boolean {
  return save.manager.dayIndex <= SEASON_DAYS
}

/** 在第 n 季、赛季内第 from..to 天 */
function inWindow(save: Save, season: number, [from, to]: readonly [number, number]): boolean {
  const d = seasonDay(save.manager.dayIndex)
  return seasonOf(save.manager.dayIndex) === season && d >= from && d <= to
}

/** 第 n 季（n ≥ 2）终局赛的结果 */
function finaleIn(save: Save, season: number): 'won' | 'lost' | undefined {
  return save.story?.finales?.[String(season)]
}

/** 第 n 季的终局赛前夜：最后两天、这一季的终局还没打 */
function finaleEve(save: Save, season: number): boolean {
  return (
    seasonOf(save.manager.dayIndex) === season &&
    seasonDay(save.manager.dayIndex) >= SEASON_DAYS - 1 &&
    finaleIn(save, season) === undefined
  )
}

function hasSeen(save: Save, id: StoryBeatId): boolean {
  return save.story?.seen?.includes(id) ?? false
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

  // 第二季：开季那几天先演开场，瓦莱里娅、鲁弗斯使坏都排在开场之后
  s2Open: (s) => inWindow(s, 2, STORY_WINDOWS.open),
  s2Valeria: (s) => inWindow(s, 2, STORY_WINDOWS.s2Valeria) && hasSeen(s, 's2Open'),
  s2Scheme: (s) => inWindow(s, 2, STORY_WINDOWS.s2Scheme) && hasSeen(s, 's2Valeria'),
  s2FinaleEve: (s) => finaleEve(s, 2),
  s2EndingWon: (s) => finaleIn(s, 2) === 'won',
  s2EndingLost: (s) => finaleIn(s, 2) === 'lost',

  // 第三季
  s3Open: (s) => inWindow(s, 3, STORY_WINDOWS.open),
  s3Aulus: (s) => inWindow(s, 3, STORY_WINDOWS.s3Aulus) && hasSeen(s, 's3Open'),
  s3Rufus: (s) => inWindow(s, 3, STORY_WINDOWS.s3Rufus) && hasSeen(s, 's3Aulus'),
  s3FinaleEve: (s) => finaleEve(s, 3),
  s3EndingWon: (s) => finaleIn(s, 3) === 'won',
  s3EndingLost: (s) => finaleIn(s, 3) === 'lost',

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
  // 第一季快到头了，说一声季末怎么算
  tipSeason: (s) => inFirstSeason(s) && seasonDay(s.manager.dayIndex) >= SEASON_TIP_DAY,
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
  // 结局成对记进 seen（演一个、另一个当演过了），手册里只列真演了的那个
  for (const [won, lost] of ENDING_PAIRS) {
    const season = storyBeat(won).season ?? 1
    const r = season === 1 ? save.story?.finale : finaleIn(save, season)
    seen.delete(r === 'won' ? lost : won)
    if (r === undefined) seen.delete(lost)
  }
  return STORY_BEATS.filter((b) => seen.has(b.id))
}

/**
 * 同一季的两个结局互斥：演了一个，另一个就当演过了。
 * 不然理论上（终局赛结果只写一次，不会发生，但防一手）会连演两个结局。
 */
export function markSeen(save: Save, id: StoryBeatId): Save {
  const seen = new Set(save.story?.seen ?? [])
  seen.add(id)
  for (const [a, b] of ENDING_PAIRS) {
    if (id === a) seen.add(b)
    if (id === b) seen.add(a)
  }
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
