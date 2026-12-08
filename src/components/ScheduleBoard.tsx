// 今日赛程。玩家每天打开游戏第一眼看的东西 —— docs/05 §4.1 把它叫「收件箱」。
//
// 每一场做成一张斜切角的名帖：菱形档次徽、金色奖金、朱红「应战」。
// 打过的盖一个朱红的「已」章。

import { awayFighterIds, checkEligibility, type ScheduledMatch } from '../domain/progression'
import type { MatchTier } from '../data/tournaments'
import { useI18n } from '../hooks/useI18n'
import { arenaText, eligibilityText } from '../i18n/glossary/arena'
import type { Save } from '../models/Save'

/** 火漆封的颜色 —— 档次越高越像回事。 */
const SEAL: Record<MatchTier, { wax: string; ring: string }> = {
  daily: { wax: 'bg-[#3a4670]', ring: 'ring-ink-500/30' },
  weekly: { wax: 'bg-bronze-600', ring: 'ring-bronze-600/40' },
  monthly: { wax: 'bg-gold-600', ring: 'ring-bronze-400/50' },
  invitational: { wax: 'bg-blood-600', ring: 'ring-blood-600/50' },
  finale: { wax: 'bg-gradient-to-br from-verm-500 to-gold-400', ring: 'ring-blood-700/60' },
}

interface Props {
  save: Save
  matches: readonly ScheduledMatch[]
  onEnter(match: ScheduledMatch): void
  /**
   * 紧凑版：横排一行、可横向滚动。
   * 主界面用它 —— 名帖不该盖住院子下半截的房子。
   */
  compact?: boolean
}

export function ScheduleBoard({ save, matches, onEnter, compact }: Props) {
  const played = save.playedMatchIds ?? []
  const away = awayFighterIds(save.expeditions)
  const { t, locale } = useI18n()

  return (
    <div
      className={
        compact
          ? 'flex items-stretch gap-3 overflow-x-auto pb-1 max-md:shrink-0 max-md:overflow-visible'
          : 'grid grid-cols-1 gap-4 lg:grid-cols-2'
      }
    >
      {matches.map((m) => {
        const el = checkEligibility(m, save.manager, save.fighters, played, save.listings, away)
        const done = played.includes(m.id)
        const seal = SEAL[m.tier]
        const big = m.tier !== 'daily'
        const reasons = el.details.map((d) => eligibilityText(locale, d))
        const sep = t('calendar.reasonSep')

        return (
          <article
            key={m.id}
            className={`cut-card relative overflow-hidden bg-gradient-to-br from-night-700/95 to-night-900/95 shadow-[inset_0_2px_0_var(--color-cobalt-500),inset_0_-1px_0_rgba(245,184,46,.4)] transition [--cut:12px] ${
              compact ? 'flex w-72 shrink-0 flex-col px-5 py-3' : 'px-6 py-4'
            } ${done ? 'saturate-[.55]' : el.ok ? 'hover:-translate-y-0.5' : ''}`}
          >
            {/* 打过的盖章 */}
            {done && (
              <div className="stamp pointer-events-none absolute -right-1 top-8 px-3 py-1 text-2xl font-black">
                {t('schedule.done')}
              </div>
            )}

            <div className={`flex items-start ${compact ? 'gap-2.5' : 'gap-4'}`}>
              {/* 火漆封 */}
              <div
                className={`mt-0.5 flex shrink-0 items-center justify-center font-black text-white [clip-path:polygon(50%_0,100%_50%,50%_100%,0_50%)] ${
                  compact ? 'h-10 w-10 text-sm' : 'h-12 w-12 text-lg'
                } ${seal.wax}`}
              >
                {t(`schedule.seal.${m.tier}`)}
              </div>

              <div className={`min-w-0 flex-1 ${done ? 'pr-24' : ''}`}>
                <div className="flex items-baseline gap-2">
                  <h3
                    className={`font-black tracking-wide text-white ${
                      compact ? 'min-w-0 truncate text-lg' : big ? 'text-2xl' : 'text-xl'
                    }`}
                  >
                    {arenaText(locale, 'tournament', m.tier, m.def.label)}
                  </h3>
                  <span className="shrink-0 text-xs tabular-nums text-ink-500">
                    {t('schedule.squad', { n: m.def.squadSize })}
                  </span>
                </div>
                {!compact && (
                  <p className="mt-1 text-sm leading-6 text-ink-700">
                    {arenaText(locale, 'tournament', m.tier, m.def.blurb, 'blurb')}
                  </p>
                )}
              </div>
            </div>

            <div className={`h-px bg-ink-900/15 ${compact ? 'my-2' : 'my-3'}`} />

            <div className="mt-auto flex flex-wrap items-end justify-between gap-3">
              <div className="space-y-0.5">
                <div className={`num text-gold-400 ${compact ? 'text-xl' : 'text-2xl'}`}>
                  {m.def.goldWinMin.toLocaleString()}–{m.def.goldWinMax.toLocaleString()}
                  <span className="ml-1 text-sm not-italic font-normal font-sans text-ink-500">
                    {t('common.gold')}
                  </span>
                </div>
                <div className="text-xs tabular-nums text-ink-500">
                  {t('schedule.prestige', { n: m.def.prestigeWin })}
                  {!el.ok && !done && (
                    <span
                      className={`ml-2 text-blood-700 ${compact ? 'inline-block max-w-[9rem] truncate align-bottom' : ''}`}
                      title={reasons.join(sep)}
                    >
                      · {reasons[0]}
                    </span>
                  )}
                </div>
              </div>

              {!done && (
                <button
                  onClick={() => onEnter(m)}
                  disabled={!el.ok}
                  className={`cut shrink-0 px-6 py-2 text-base font-black tracking-widest transition ${
                    el.ok
                      ? 'btn-verm'
                      : 'cursor-not-allowed bg-night-950/60 text-ink-300 shadow-[inset_0_0_0_1px_rgba(147,163,207,.3)]'
                  }`}
                >
                  {el.ok ? t('schedule.accept') : t('schedule.locked')}
                </button>
              )}
            </div>

            {/* 门槛不止一条时，全列出来 */}
            {!compact && !done && !el.ok && reasons.length > 1 && (
              <ul className="mt-2 space-y-0.5 border-t border-ink-900/10 pt-2 text-[11px] text-blood-700">
                {reasons.slice(1).map((r) => (
                  <li key={r}>· {r}</li>
                ))}
              </ul>
            )}
          </article>
        )
      })}
    </div>
  )
}
