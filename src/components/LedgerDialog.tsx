// 账本。点顶栏的金币打开。
//
// 它要回答的不是「我有多少钱」（顶栏已经写着了），而是三个更要紧的问题：
//   钱往哪儿去了？   —— 每一处设施逐条列出来，「维护费 −60」不告诉你该拆哪间
//   今天还能进多少？ —— 赛程剩下的场次，给区间不给平均数
//   还能撑几天？     —— 这是决定「要不要现在扩建」的那个数

import { LOAN } from '../data/debt'
import type { FacilityKey } from '../data/facilities'
import type { Ledger, LedgerLine } from '../domain/progression'
import { useI18n, type I18n } from '../hooks/useI18n'
import { tierName } from '../i18n/glossary/arena'
import { ludusText } from '../i18n/glossary/ludus'
import { Button } from './Button'

interface Props {
  ledger: Ledger
  onClose: () => void
  onRepay?: () => void
}

export function LedgerDialog({ ledger, onClose, onRepay }: Props) {
  const { matches, debt } = ledger
  const bleeding = ledger.dailyNet < 0
  const i18n = useI18n()
  const { t, rich, locale } = i18n

  return (
    <div
      className="absolute inset-0 z-50 grid place-items-center bg-sand-950/75 px-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="parchment max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-sm"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1 bg-gradient-to-r from-bronze-600 via-bronze-400 to-bronze-600" />
        <div className="px-7 py-6">
          <div className="flex items-baseline justify-between">
            <h2 className="font-serif text-2xl text-ink-900">{t('ledger.title')}</h2>
            <span className="font-serif text-2xl tabular-nums text-ink-900">
              {ledger.gold.toLocaleString()}
              <span className="ml-1 text-sm text-ink-500">{t('common.gold')}</span>
            </span>
          </div>

          {/* ── 每日固定收支 ──────────────────────── */}
          <Section title={t('ledger.daily')}>
            {ledger.lines.length === 0 ? (
              <p className="font-serif text-sm text-ink-500">{t('ledger.noLines')}</p>
            ) : (
              <ul className="space-y-1">
                {ledger.lines.map((l) => (
                  <li key={l.key}>
                    <div className="flex justify-between font-serif text-sm tabular-nums">
                      <span className="text-ink-700">{lineLabel(i18n, l)}</span>
                      <span className={l.gold < 0 ? 'text-blood-700' : 'text-ink-900'}>
                        {l.gold > 0 ? '+' : ''}
                        {l.gold}
                      </span>
                    </div>
                    {l.note && <div className="text-[11px] text-ink-500">{lineNote(i18n, l)}</div>}
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-2 flex justify-between border-t border-ink-900/15 pt-1.5 font-serif tabular-nums">
              <span className="text-ink-900">{t('ledger.total')}</span>
              <span className={bleeding ? 'text-blood-700' : 'text-ink-900'}>
                {t('ledger.perDay', {
                  n: `${ledger.dailyNet > 0 ? '+' : ''}${ledger.dailyNet}`,
                })}
              </span>
            </div>
          </Section>

          {/* ── 仓储 ──────────────────────────────── */}
          <Section title={t('ledger.stores')}>
            <div className="flex justify-between font-serif text-sm tabular-nums text-ink-700">
              <span>{t('ledger.usage')}</span>
              <span>{ledger.lifestockPerDay}</span>
            </div>
            <p className="mt-1 font-serif text-sm leading-6 text-ink-700">
              {ledger.lifestockDaysLeft === Infinity ? (
                t('ledger.growing')
              ) : ledger.lifestockDaysLeft > 0 ? (
                rich('ledger.lasts', {
                  days: (
                    <span className="tabular-nums text-ink-900">{ledger.lifestockDaysLeft}</span>
                  ),
                  gold: (
                    <span className="tabular-nums text-blood-700">{ledger.foodGoldPerDay}</span>
                  ),
                })
              ) : (
                <span className="text-blood-700">
                  {t('ledger.empty', { n: ledger.foodGoldPerDay })}
                </span>
              )}
            </p>
          </Section>

          {/* ── 今日还能进账 ──────────────────────── */}
          <Section title={t('ledger.income')}>
            {matches.count === 0 ? (
              <p className="font-serif text-sm text-ink-500">{t('ledger.noMatches')}</p>
            ) : (
              <>
                <div className="flex justify-between font-serif text-sm tabular-nums">
                  <span className="text-ink-700">
                    {matches.breakdown
                      .map((b) =>
                        t('ledger.breakdown', { tier: tierName(locale, b.tier), n: b.count }),
                      )
                      .join(' · ')}
                  </span>
                  <span className="text-ink-900">
                    +{matches.goldMin.toLocaleString()} ~ +{matches.goldMax.toLocaleString()}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-ink-500">{t('ledger.assumeWins')}</p>
              </>
            )}
          </Section>

          {/* ── 还能撑几天 ────────────────────────── */}
          <div
            className={`mt-4 border-l-4 py-2.5 pl-4 ${
              ledger.daysToBroke === null
                ? 'border-bronze-600 bg-bronze-600/10'
                : ledger.daysToBroke <= 7
                  ? 'border-blood-700 bg-blood-700/8'
                  : 'border-ink-500 bg-ink-900/5'
            }`}
          >
            {ledger.daysToBroke === null ? (
              <p className="font-serif text-sm leading-6 text-ink-700">{t('ledger.safe')}</p>
            ) : (
              <p className="font-serif text-sm leading-6 text-ink-700">
                {rich('ledger.broke', {
                  days: (
                    <span
                      className={`font-serif text-lg tabular-nums ${
                        ledger.daysToBroke <= 7 ? 'text-blood-700' : 'text-ink-900'
                      }`}
                    >
                      {ledger.daysToBroke}
                    </span>
                  ),
                })}
                <span className="text-ink-500">{t('ledger.brokeNote')}</span>
              </p>
            )}
          </div>

          {/* ── 欠账 ──────────────────────────────── */}
          {debt && (
            <div className="mt-3 border-l-4 border-blood-700 bg-blood-700/8 py-2.5 pl-4">
              <div className="font-serif text-sm text-ink-900">{t('ledger.lender')}</div>
              <p className="mt-0.5 font-serif text-sm leading-6 text-ink-700">
                {rich('ledger.debt', {
                  amount: <span className="tabular-nums">{debt.amount.toLocaleString()}</span>,
                  days: (
                    <span className={debt.daysLeft <= LOAN.warnDays ? 'text-blood-700' : ''}>
                      {t('ledger.days', { n: debt.daysLeft })}
                    </span>
                  ),
                  due: (
                    <span className="tabular-nums text-blood-700">
                      {debt.dueTotal.toLocaleString()}
                    </span>
                  ),
                })}
              </p>
              {onRepay && (
                <button
                  onClick={onRepay}
                  className="mt-1 font-serif text-xs text-bronze-600 underline decoration-dotted"
                >
                  {t('ledger.repay')}
                </button>
              )}
            </div>
          )}

          <div className="mt-6 flex justify-end">
            <Button onClick={onClose}>{t('ledger.close')}</Button>
          </div>
        </div>
      </div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-5">
      <div className="text-[10px] tracking-widest text-ink-500">{title}</div>
      <div className="mt-1.5">{children}</div>
    </section>
  )
}

/** 账本行名：设施 / 田产交给庄园区域的 glossary，其余按 key 取文案。 */
function lineLabel(i18n: I18n, l: LedgerLine): string {
  if (l.key === 'estate') return ludusText(i18n.locale, 'estate', l.label, l.label)
  if (l.key.startsWith('fac:')) {
    return ludusText(i18n.locale, 'facility', l.key.slice(4) as FacilityKey, l.label)
  }
  if (l.key === 'food') return i18n.t('ledger.line.food')
  if (l.key === 'interest') return i18n.t('ledger.line.interest')
  return l.label
}

/** 账本行注释。老数据没有结构化 notes 时原样显示中文。 */
function lineNote(i18n: I18n, l: LedgerLine): string | undefined {
  if (!l.notes || i18n.locale === 'zh') return l.note
  return l.notes.map((n) => i18n.t(`ledger.note.${n.key}`, n.params)).join(i18n.t('ledger.noteSep'))
}
