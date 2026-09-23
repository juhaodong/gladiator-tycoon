// 今日赛程。玩家每天打开游戏第一眼看的东西 —— docs/05 §4.1 把它叫「收件箱」。
//
// 每一场做成一张递到你手上的**名帖**：羊皮纸、火漆封、墨字。
// 打过的盖一个血红的「已」章。docs/00 §美术与基调 把羊皮纸留给
// 「被人书写的物件」—— 赛事邀约正是其一。

import { awayFighterIds, checkEligibility, type ScheduledMatch } from '../domain/progression'
import type { MatchTier } from '../data/tournaments'
import { useI18n } from '../hooks/useI18n'
import { arenaText, eligibilityText } from '../i18n/glossary/arena'
import type { Save } from '../models/Save'

/** 火漆封的颜色 —— 档次越高越像回事。 */
const SEAL: Record<MatchTier, { wax: string; ring: string }> = {
  daily: { wax: 'bg-ink-500', ring: 'ring-ink-500/30' },
  weekly: { wax: 'bg-bronze-600', ring: 'ring-bronze-600/40' },
  monthly: { wax: 'bg-bronze-400', ring: 'ring-bronze-400/50' },
  invitational: { wax: 'bg-blood-600', ring: 'ring-blood-600/50' },
  finale: { wax: 'bg-blood-700', ring: 'ring-blood-700/60' },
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
          ? 'flex items-stretch gap-3 overflow-x-auto pb-1'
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
            className={`parchment relative overflow-hidden rounded-sm transition ${
              compact ? 'flex w-64 shrink-0 flex-col px-4 py-3' : 'px-5 py-4'
            } ${done ? 'saturate-[.55]' : el.ok ? 'hover:-translate-y-0.5' : ''}`}
          >
            {/* 打过的盖章 */}
            {done && (
              <div className="stamp pointer-events-none absolute -right-1 top-8 px-3 py-1 font-serif text-2xl">
                {t('schedule.done')}
              </div>
            )}

            <div className={`flex items-start ${compact ? 'gap-2.5' : 'gap-4'}`}>
              {/* 火漆封 */}
              <div
                className={`mt-0.5 flex shrink-0 items-center justify-center rounded-full font-serif text-parchment-50 ring-4 ${
                  compact ? 'h-8 w-8 text-sm ring-2' : 'h-11 w-11 text-lg'
                } ${seal.wax} ${seal.ring}`}
                style={{ boxShadow: 'inset 0 -2px 4px rgba(0,0,0,.35)' }}
              >
                {t(`schedule.seal.${m.tier}`)}
              </div>

              <div className={`min-w-0 flex-1 ${done ? 'pr-24' : ''}`}>
                <div className="flex items-baseline gap-2">
                  <h3
                    className={`font-serif tracking-wide text-ink-900 ${
                      compact ? 'min-w-0 truncate text-base' : big ? 'text-2xl' : 'text-xl'
                    }`}
                  >
                    {arenaText(locale, 'tournament', m.tier, m.def.label)}
                  </h3>
                  <span className="shrink-0 text-xs tabular-nums text-ink-500">
                    {t('schedule.squad', { n: m.def.squadSize })}
                  </span>
                </div>
                {!compact && (
                  <p className="mt-1 font-serif text-sm leading-6 text-ink-700">
                    {arenaText(locale, 'tournament', m.tier, m.def.blurb, 'blurb')}
                  </p>
                )}
              </div>
            </div>

            <div className={`h-px bg-ink-900/15 ${compact ? 'my-2' : 'my-3'}`} />

            <div className="mt-auto flex flex-wrap items-end justify-between gap-3">
              <div className="space-y-0.5">
                <div
                  className={`font-serif tabular-nums text-ink-900 ${compact ? 'text-base' : 'text-lg'}`}
                >
                  {m.def.goldWinMin.toLocaleString()}–{m.def.goldWinMax.toLocaleString()}
                  <span className="ml-1 text-sm text-ink-500">{t('common.gold')}</span>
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
                  className={`shrink-0 rounded-sm px-5 py-2 font-serif text-base tracking-widest transition ${
                    el.ok
                      ? 'bg-blood-700 text-parchment-50 shadow-md shadow-black/30 hover:bg-blood-600'
                      : 'cursor-not-allowed border border-ink-900/20 text-ink-300'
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
