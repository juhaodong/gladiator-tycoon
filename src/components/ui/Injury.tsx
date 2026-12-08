// 伤情：名册卡、点将、档案都用这一套 —— 醒目的红标 + 还要几天 + 怎么好。
// 12-08 Nova：「受伤有点过于不明显，然后怎么恢复，要多久啥的，没做」。

import { DAILY_SETTLEMENT } from '../../data/progression'
import { injuryDaysLeft } from './injuryDays'
import { injuryDaysFor, type FacilityLevels } from '../../domain/progression'
import { useI18n } from '../../hooks/useI18n'
import type { Fighter } from '../../models/Fighter'

/** 红底斜切标：卡片、点将行里用 */
export function InjuryBadge({ fighter, className = '' }: { fighter: Fighter; className?: string }) {
  const { t } = useI18n()
  const n = injuryDaysLeft(fighter)
  return (
    <span
      title={t('injury.how', { n })}
      className={`cut inline-flex items-center gap-1.5 whitespace-nowrap bg-verm-500 px-2.5 py-0.5 text-[13px] max-md:px-2 max-md:text-[11px] font-black text-white shadow-[0_0_12px_rgba(232,52,58,.55)] [--cut:5px] ${className}`}
    >
      <CrossGlyph />
      {t('injury.badge', { n })}
    </span>
  )
}

/** 档案页「派 TA 出战」底下的说明：还要几天、怎么好、医疗房管什么 */
export function InjuryNote({
  fighter,
  facilities,
}: {
  fighter: Fighter
  facilities: FacilityLevels | undefined
}) {
  const { t } = useI18n()
  return (
    <div className="mt-2 border-l-4 border-verm-500 bg-verm-500/12 px-3 py-2">
      <InjuryBadge fighter={fighter} />
      <p className="mt-1.5 text-sm text-ink-900">
        {t('injury.how', { n: injuryDaysLeft(fighter) })}
      </p>
      <p className="mt-0.5 text-xs text-ink-500">
        {t('injury.infirmary', {
          n: injuryDaysFor(facilities, DAILY_SETTLEMENT.INJURY_RECOVER_DAYS),
        })}
      </p>
    </div>
  )
}

function CrossGlyph() {
  return (
    <svg viewBox="0 0 12 12" className="h-3 w-3 shrink-0" aria-hidden>
      <path d="M4 0h4v4h4v4H8v4H4V8H0V4h4z" fill="currentColor" />
    </svg>
  )
}
