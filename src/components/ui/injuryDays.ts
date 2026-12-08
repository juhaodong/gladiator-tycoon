import { DAILY_SETTLEMENT } from '../../data/progression'
import type { Fighter } from '../../models/Fighter'

/** 还要养几天：和 domain/progression/daily.ts 的缺省一致 */
export function injuryDaysLeft(f: Fighter): number {
  return f.injuryDaysLeft ?? DAILY_SETTLEMENT.INJURY_RECOVER_DAYS
}
