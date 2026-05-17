// 体力调整 helper —— 集中处理 clamp + emit stamina-update 事件，
// 让 UI 能精确显示每个斗士的当前体力。

import type { BattleEvent } from '../../models/Battle'
import type { FighterBattleState } from './types'

const ST_FLOOR = -50

export function adjustStamina(
  f: FighterBattleState,
  delta: number,
  events: BattleEvent[],
): void {
  setStamina(f, f.st + delta, events)
}

export function setStamina(
  f: FighterBattleState,
  newSt: number,
  events: BattleEvent[],
): void {
  const next = Math.max(ST_FLOOR, Math.min(f.maxSt, newSt))
  if (next === f.st) return
  f.st = next
  events.push({ type: 'stamina-update', fighterId: f.id, current: f.st, max: f.maxSt })
}
