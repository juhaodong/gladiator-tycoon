// 赛季日历。整季一眼看完：哪天有大场子、还剩几天准备、门槛够不够。
// docs/06-progression.md §6「赛季」：MVP 一个赛季 30 日。
//
// 排成 7 列的网格是有意的 —— 周赛每 7 天一场，于是它固定落在每行最后一格，
// 玩家扫一眼右边缘就知道下一个周末在哪。

import { Button } from '../components/Button'
import { SEASON_DAYS, TOURNAMENTS, type MatchTier } from '../data/tournaments'
import {
  awayFighterIds,
  checkEligibility,
  generateDaySchedule,
  seasonDay,
  seasonOf,
  type ScheduledMatch,
} from '../domain/progression'
import { useI18n } from '../hooks/useI18n'
import { eligibilityText, tierName } from '../i18n/glossary/arena'
import { useSaveStore } from '../store/save'
import { useUIStore } from '../store/ui'

/** 值得在格子里占一行的档次；小赛天天有，只报个数。 */
const HEADLINE_TIERS: readonly MatchTier[] = ['weekly', 'monthly', 'invitational', 'finale']

// 告示贴在羊皮纸上，所以配色是「墨 + 朱砂 + 赭石」，不是屏幕上的亮色。
const TIER_STYLE: Record<MatchTier, { dot: string; text: string; cell: string }> = {
  daily: { dot: 'bg-ink-500', text: 'text-ink-500', cell: '' },
  weekly: {
    dot: 'bg-bronze-600',
    text: 'text-bronze-600',
    cell: 'border-bronze-600/45 bg-bronze-600/10',
  },
  monthly: {
    dot: 'bg-bronze-600',
    text: 'text-bronze-600',
    cell: 'border-bronze-600/70 bg-bronze-600/20',
  },
  invitational: {
    dot: 'bg-blood-600',
    text: 'text-blood-700',
    cell: 'border-blood-600/50 bg-blood-600/12',
  },
  finale: {
    dot: 'bg-blood-700',
    text: 'text-blood-700',
    cell: 'border-blood-700/80 bg-blood-600/20',
  },
}

const COLS = 7

export function CalendarPage() {
  const save = useSaveStore((s) => s.save)
  const navigate = useUIStore((s) => s.navigate)
  const { t, locale } = useI18n()

  if (!save) return null
  const zh = locale === 'zh'

  const today = save.manager.dayIndex
  const sd = seasonDay(today)
  const season = seasonOf(today)
  const seasonStart = today - sd + 1 // 本赛季第 1 天的 dayIndex
  const played = save.playedMatchIds ?? []
  const away = awayFighterIds(save.expeditions)

  const cells = Array.from({ length: SEASON_DAYS }, (_, i) => {
    const dayIndex = seasonStart + i
    const matches = generateDaySchedule(save.ownerId, dayIndex)
    return {
      dayIndex,
      seasonDay: i + 1,
      headline: matches.filter((m) => HEADLINE_TIERS.includes(m.tier)),
      dailies: matches.filter((m) => m.tier === 'daily').length,
      isToday: dayIndex === today,
      isPast: dayIndex < today,
    }
  })

  /** 未来的场次只看门槛；今天的还要看打过没。 */
  function gateOf(m: ScheduledMatch, isToday: boolean) {
    const el = checkEligibility(m, save!.manager, save!.fighters, played, save!.listings, away)
    const details = isToday ? el.details : el.details.filter((d) => d.code !== 'played')
    const reasons = details.map((d) => eligibilityText(locale, d))
    return { open: reasons.length === 0, reasons }
  }

  // 本赛季还没到的大场子，列在日历下方当"备战清单"
  const upcomingHeadline = cells
    .filter((c) => !c.isPast)
    .flatMap((c) => c.headline.map((m) => ({ ...c, match: m })))

  return (
    <div className="mx-auto max-w-[100rem] space-y-6 px-8 py-8">
      <header className="flex items-center justify-between">
        <button
          onClick={() => navigate('home')}
          className="font-serif text-sm text-ink-300 hover:text-bronze-400"
        >
          {t('common.back')}
        </button>
        <div className="text-center">
          <h1 className="font-serif text-4xl tracking-[0.15em] text-bronze-400">
            {t('calendar.title')}
          </h1>
          <p className="mt-1 text-[11px] uppercase tracking-[0.4em] text-ink-300/70">
            {t('calendar.subtitle', { season, day: sd, days: SEASON_DAYS })}
          </p>
        </div>
        <Button variant="secondary" onClick={() => navigate('home')}>
          {t('calendar.today')}
        </Button>
      </header>

      {/* 一整张贴出来的告示 */}
      <div className="parchment rounded-sm px-6 py-5">
        {/* 图例 */}
        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs">
          {HEADLINE_TIERS.map((tier) => (
            <span key={tier} className="flex items-center gap-1.5">
              <span className={`inline-block h-2.5 w-2.5 rounded-full ${TIER_STYLE[tier].dot}`} />
              <span className={`font-serif ${TIER_STYLE[tier].text}`}>
                {tierName(locale, tier)}
              </span>
              <span className="text-ink-500">
                {t('calendar.squad', { n: TOURNAMENTS[tier].squadSize })}
              </span>
            </span>
          ))}
          <span className="text-ink-500">{t('calendar.dailyNote')}</span>
        </div>

        <div className="my-4 h-px bg-ink-900/20" />

        {/* 月历网格 */}
        <div
          className="grid gap-2"
          style={{ gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))` }}
        >
          {cells.map((c) => {
            // 格子底色取当天最高档次的场子
            const top = c.headline[c.headline.length - 1]
            const cellTint = top ? TIER_STYLE[top.tier].cell : 'border-ink-900/15'

            return (
              <div
                key={c.dayIndex}
                className={`flex min-h-[9rem] flex-col rounded-sm border p-3 transition ${
                  c.isToday
                    ? 'border-blood-700 bg-blood-600/15 shadow-[inset_0_0_0_1px_rgba(110,20,20,.35)]'
                    : cellTint
                } ${c.isPast ? 'opacity-40' : ''}`}
              >
                <div className="flex items-baseline justify-between">
                  <span
                    className={`font-serif text-3xl leading-none tabular-nums ${
                      c.isToday
                        ? 'text-blood-700'
                        : c.headline.length
                          ? 'text-ink-900'
                          : 'text-ink-300'
                    }`}
                  >
                    {c.seasonDay}
                  </span>
                  {c.isToday && (
                    <span className="rounded-sm bg-blood-700 px-1.5 py-0.5 text-[10px] tracking-wider text-parchment-50">
                      {t('calendar.todayBadge')}
                    </span>
                  )}
                </div>

                <div className="mt-1.5 flex-1 space-y-1">
                  {c.headline.map((m) => {
                    const g = gateOf(m, c.isToday)
                    const st = TIER_STYLE[m.tier]
                    return (
                      <div
                        key={m.id}
                        title={
                          g.open ? t('calendar.gateOpen') : g.reasons.join(t('calendar.reasonSep'))
                        }
                        className={`flex items-center gap-1.5 text-xs leading-5 ${
                          g.open ? st.text : 'text-ink-500'
                        }`}
                      >
                        <span
                          className={`inline-block h-2 w-2 shrink-0 rounded-full ${
                            g.open ? st.dot : 'bg-ink-500/50'
                          }`}
                        />
                        <span className="truncate">{tierName(locale, m.tier)}</span>
                        {!g.open && <span className="shrink-0 opacity-60">🔒</span>}
                      </div>
                    )
                  })}
                </div>

                <div className="mt-1 flex items-center justify-between text-[11px] text-ink-500">
                  <span>
                    {t('calendar.dailies', { tier: tierName(locale, 'daily'), n: c.dailies })}
                  </span>
                  {c.isToday && (
                    <button
                      onClick={() => navigate('home')}
                      className="font-serif text-blood-700 underline decoration-dotted hover:text-blood-600"
                    >
                      {t('calendar.enter')}
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* 备战清单 */}
      {upcomingHeadline.length > 0 && (
        <section>
          <h2 className="mb-3 font-serif text-2xl tracking-wide text-bronze-400">
            {t('calendar.upcoming')}
          </h2>
          <div className="space-y-2">
            {upcomingHeadline.map(({ match: m, dayIndex, seasonDay: sday, isToday }) => {
              const g = gateOf(m, isToday)
              const away = dayIndex - today
              const st = TIER_STYLE[m.tier]
              return (
                <div
                  key={m.id}
                  className="tablet flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md px-5 py-3"
                >
                  <span className={`flex shrink-0 items-center gap-2 ${zh ? 'w-32' : 'w-56'}`}>
                    <span className={`inline-block h-2 w-2 rounded-full ${st.dot}`} />
                    <span
                      className={`font-serif text-lg ${
                        g.open ? 'text-bronze-400' : 'text-ink-300'
                      }`}
                    >
                      {tierName(locale, m.tier)}
                    </span>
                  </span>
                  <span
                    className={`shrink-0 text-xs tabular-nums text-ink-300 ${zh ? 'w-28' : 'w-36'}`}
                  >
                    {t('calendar.when', { day: sday })}
                    {away === 0 ? t('calendar.whenToday') : t('calendar.whenIn', { n: away })}
                  </span>
                  <span className={`shrink-0 text-xs text-ink-300 ${zh ? 'w-40' : 'w-48'}`}>
                    {t('calendar.send', { n: m.def.squadSize })}{' '}
                    <span className="tabular-nums text-bronze-400">
                      {m.def.goldWinMin}–{m.def.goldWinMax} g
                    </span>
                  </span>
                  <span className="min-w-0 flex-1 text-xs">
                    {g.open ? (
                      <span className="text-bronze-400">{t('calendar.ready')}</span>
                    ) : (
                      <span className="text-blood-400">
                        {g.reasons.join(t('calendar.reasonSep'))}
                      </span>
                    )}
                  </span>
                  {isToday && g.open && (
                    <Button
                      onClick={() => navigate('home')}
                      className="shrink-0 !px-3 !py-1 text-xs"
                    >
                      {t('calendar.enter')}
                    </Button>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      )}

      <p className="text-center text-[11px] text-ink-500">
        {t('calendar.footer', { days: SEASON_DAYS, finale: tierName(locale, 'finale') })}
      </p>
    </div>
  )
}
