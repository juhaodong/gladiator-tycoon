// 赛季循环：流水累加、落幕结算、评级、传奇墙、赛季奖赏、新一季的场子变大。
// 纯函数。数字在 data/season.ts，文档 docs/06 §6、docs/99 §7.30。

import {
  LEGEND_WALL_MAX,
  RATING_TIERS,
  SEASON_BOONS,
  SEASON_RATINGS,
  SEASON_SCALING,
  type SeasonBoonId,
  type SeasonRating,
} from '../../data/season'
import {
  SEASON_DAYS,
  TOURNAMENTS,
  type MatchTier,
  type TournamentDef,
} from '../../data/tournaments'
import { fighterRecord, type Fighter } from '../../models/Fighter'
import type { Save, SeasonRecord, SeasonTally } from '../../models/Save'

import { seasonDay, seasonOf } from './schedule'
import { trainingCap } from './training'

/** 老存档没有流水：按全零读 */
export function seasonTally(save: Save): SeasonTally {
  return save.season ?? { prestige0: 0, fights: 0, wins: 0, purse: 0, fallen: 0 }
}

export function ratingFor(prestigeGained: number): SeasonRating {
  let r: SeasonRating = 'F'
  for (const t of RATING_TIERS) if (prestigeGained >= t.minPrestige) r = t.rating
  return r
}

export function ratingIndex(r: SeasonRating): number {
  return SEASON_RATINGS.indexOf(r)
}

/** 离下一档还差多少声望；已经是 S 就是 undefined */
export function toNextRating(
  prestigeGained: number,
): { rating: SeasonRating; need: number } | undefined {
  const next = RATING_TIERS.find((t) => t.minPrestige > prestigeGained)
  return next ? { rating: next.rating, need: next.minPrestige - prestigeGained } : undefined
}

/** 第 n 季的场子倍率 */
export function seasonScale(season: number): { power: number; gold: number } {
  const n = Math.min(Math.max(1, season), SEASON_SCALING.maxSeason) - 1
  return {
    power: 1 + SEASON_SCALING.powerPerSeason * n,
    gold: 1 + SEASON_SCALING.goldPerSeason * n,
  }
}

/**
 * 第 n 季的赛事表：对手基准战力、城邦彩头按赛季放大。第一季原样返回同一个对象。
 * 赛程、名帖、结算都用这一份 —— 名帖上写多少，赢了就给多少。
 */
export function seasonDef(tier: MatchTier, season: number): TournamentDef {
  const base = TOURNAMENTS[tier]
  if (season <= 1) return base
  const k = seasonScale(season)
  return {
    ...base,
    basePower: Math.round(base.basePower * k.power),
    goldWinMin: Math.round(base.goldWinMin * k.gold),
    goldWinMax: Math.round(base.goldWinMax * k.gold),
  }
}

/** 打完一场，流水记一笔 */
export function tallyBattle(
  save: Save,
  b: { won: boolean; gold: number; fallen: number },
): SeasonTally {
  const t = seasonTally(save)
  return {
    ...t,
    fights: t.fights + 1,
    wins: t.wins + (b.won ? 1 : 0),
    purse: t.purse + Math.max(0, b.gold),
    fallen: t.fallen + b.fallen,
  }
}

/** 传奇墙候选：活着的人里战绩最好的（胜场，再看出场，再看身价） */
export function seasonChampion(fighters: readonly Fighter[]): Fighter | undefined {
  const alive = fighters.filter((f) => f.status !== 'dead')
  let best: Fighter | undefined
  for (const f of alive) {
    if (!best) {
      best = f
      continue
    }
    const a = fighterRecord(f)
    const b = fighterRecord(best)
    if (
      a.wins > b.wins ||
      (a.wins === b.wins &&
        (a.fights > b.fights || (a.fights === b.fights && f.value > best.value)))
    )
      best = f
  }
  return best && fighterRecord(best).fights > 0 ? best : undefined
}

/** 这一季的终局赛结果（第一季记在 story.finale，之后记在 story.finales） */
export function finaleOf(save: Save, season: number): 'won' | 'lost' | undefined {
  if (season === 1) return save.story?.finale
  return save.story?.finales?.[String(season)]
}

/**
 * 收工跨季：dayIndex 已经推进到新一季的第 1 天时调用。
 * 把上一季折成一条 SeasonRecord（boon 留空 = 等玩家挑奖赏），流水清零从当前声望开季。
 * 不是跨季的收工原样返回。
 */
export function closeSeasonIfDue(save: Save, prevDayIndex: number): Save {
  if (seasonDay(prevDayIndex) !== SEASON_DAYS || save.manager.dayIndex === prevDayIndex) return save
  const season = seasonOf(prevDayIndex)
  if (save.seasons?.some((r) => r.season === season)) return save
  const t = seasonTally(save)
  const gained = Math.max(0, save.manager.prestige - t.prestige0)
  const champion = seasonChampion(save.fighters)
  const finale = finaleOf(save, season)
  const record: SeasonRecord = {
    season,
    rating: ratingFor(gained),
    prestige: gained,
    fights: t.fights,
    wins: t.wins,
    purse: t.purse,
    fallen: t.fallen,
    ...(finale ? { finale } : null),
    ...(champion ? { champion: { ...champion } } : null),
  }
  return {
    ...save,
    seasons: [...(save.seasons ?? []), record],
    season: { prestige0: save.manager.prestige, fights: 0, wins: 0, purse: 0, fallen: 0 },
  }
}

/** 还没挑奖赏的那一季（主页弹赛季结算） */
export function pendingSeasonReview(save: Save): SeasonRecord | undefined {
  return save.seasons?.find((r) => r.boon === undefined)
}

export function boonAmount(boon: SeasonBoonId, rating: SeasonRating): number {
  return SEASON_BOONS[boon][ratingIndex(rating)]
}

/** 挑了奖赏：发东西、记下来。同一季挑过就原样返回 */
export function claimSeason(save: Save, season: number, boon: SeasonBoonId): Save {
  const rec = save.seasons?.find((r) => r.season === season)
  if (!rec || rec.boon !== undefined) return save
  const n = boonAmount(boon, rec.rating)
  let manager = save.manager
  let fighters = save.fighters
  if (boon === 'grant') manager = { ...manager, gold: manager.gold + n }
  if (boon === 'favor') manager = { ...manager, influence: manager.influence + n }
  if (boon === 'drill') {
    fighters = fighters.map((f) => {
      if (f.status === 'dead' || f.status === 'retired') return f
      const w = f.preferredWeapon
      const v = Math.min(trainingCap(f, 'weapon'), f.proficiencies[w] + n)
      if (v <= f.proficiencies[w]) return f
      const prof = [...f.proficiencies] as unknown as number[]
      prof[w] = v
      return { ...f, proficiencies: prof as unknown as Fighter['proficiencies'] }
    })
  }
  return {
    ...save,
    manager,
    fighters,
    seasons: save.seasons!.map((r) => (r.season === season ? { ...r, boon } : r)),
  }
}

/** 传奇墙：每一季的头牌，新的在前 */
export function legendWall(
  save: Save,
): { season: number; rating: SeasonRating; fighter: Fighter }[] {
  return (save.seasons ?? [])
    .filter((r) => r.champion)
    .map((r) => ({ season: r.season, rating: r.rating, fighter: r.champion! }))
    .reverse()
    .slice(0, LEGEND_WALL_MAX)
}
