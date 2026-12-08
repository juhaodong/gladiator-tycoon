// 庄园。城外的地，生活用品的唯一产地。
//
// 这个对话框只需要回答一个问题：**值不值得投。**
// 所以主角是「每天省下多少」和「几天回本」，不是「产出 25 份」——
// 玩家心里的单位是金币，不是用品。

import { LIFESTOCK_PRICE } from '../data/debt'
import { ESTATE_TIERS } from '../data/estate'
import { estateState, quoteEstate } from '../domain/progression'
import { useI18n } from '../hooks/useI18n'
import { ludusIssue, ludusText } from '../i18n/glossary/ludus'
import { Button } from './Button'

interface Props {
  tier: number | undefined
  gold: number
  onUpgrade: () => void
  onClose: () => void
}

export function EstateDialog({ tier, gold, onUpgrade, onClose }: Props) {
  const st = estateState(tier)
  const q = quoteEstate(tier, gold)
  const { t, rich, locale } = useI18n()
  const tierName = (name: string) => ludusText(locale, 'estate', name, name)
  const reason = q.issue ? ludusIssue(locale, q.issue) : q.reason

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
            <h2 className="font-serif text-2xl text-ink-900">{tierName(st.def.name)}</h2>
            <span className="font-serif text-sm text-ink-500">{t('estate.subtitle')}</span>
          </div>
          <p className="mt-1.5 font-serif text-sm leading-6 text-ink-700">
            {ludusText(locale, 'estate', st.def.name, st.def.blurb, 'blurb')}
          </p>

          <div className="my-4 h-px bg-ink-900/15" />

          {st.tier === 0 ? (
            <p className="font-serif text-sm leading-7 text-ink-700">
              {rich('estate.noneIntro', {
                price: (
                  <span className="text-blood-700">
                    {t('estate.emergencyPrice', { n: LIFESTOCK_PRICE })}
                  </span>
                ),
              })}
            </p>
          ) : (
            <dl className="space-y-1 font-serif text-sm tabular-nums text-ink-700">
              <Row
                label={t('estate.output')}
                value={t('estate.outputValue', { n: st.lifestock })}
              />
              <Row label={t('estate.expense')} value={t('estate.expenseValue', { n: st.gold })} />
              <Row
                label={t('estate.perUnit')}
                value={t('estate.perUnitValue', { n: st.goldPerUnit.toFixed(1) })}
                note={t('estate.perUnitNote', { n: LIFESTOCK_PRICE })}
              />
            </dl>
          )}

          {/* ── 各档一览 ─────────────────────────── */}
          <div className="mt-5">
            <div className="text-[12px] tracking-widest text-ink-500">{t('estate.path')}</div>
            <ul className="mt-1.5 space-y-1">
              {ESTATE_TIERS.map((et, i) => (
                <li
                  key={et.name}
                  className={`flex items-baseline justify-between rounded-sm px-2 py-1 font-serif text-sm tabular-nums ${
                    i === st.tier
                      ? 'bg-bronze-600/15 text-ink-900'
                      : i < st.tier
                        ? 'text-ink-500 line-through'
                        : 'text-ink-700'
                  }`}
                >
                  <span>{tierName(et.name)}</span>
                  <span className="text-xs">
                    {et.lifestock > 0
                      ? t('estate.tierYield', { lifestock: et.lifestock, gold: et.gold })
                      : t('estate.tierNothing')}
                    {i > st.tier && (
                      <span className="ml-2 text-ink-500">
                        {t('estate.tierCost', { n: et.cost })}
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* ── 值不值得投 ───────────────────────── */}
          {q.next && (
            <div className="mt-5 border-l-4 border-bronze-600 bg-bronze-600/10 py-2.5 pl-4">
              <div className="font-serif text-sm text-ink-900">
                {t('estate.buildTitle', { name: tierName(q.next.name) })}
              </div>
              <p className="mt-0.5 font-serif text-sm leading-6 text-ink-700">
                {rich('estate.saves', {
                  n: <span className="tabular-nums">{q.savesPerDay}</span>,
                  payback:
                    q.paybackDays !== undefined
                      ? rich('estate.payback', {
                          n: <span className="tabular-nums">{q.paybackDays}</span>,
                        })
                      : null,
                  note: <span className="text-ink-500">{t('estate.savesNote')}</span>,
                })}
              </p>
            </div>
          )}

          <div className="mt-6 flex items-center justify-between">
            <span className="font-serif text-sm tabular-nums text-ink-500">
              {t('estate.hand', { n: gold.toLocaleString() })}
            </span>
            <div className="flex gap-3">
              <Button variant="ghost" onClick={onClose}>
                {t('estate.close')}
              </Button>
              {q.next && (
                <Button disabled={!q.ok} onClick={onUpgrade} title={reason}>
                  {q.ok
                    ? t('estate.buildBtn', { name: tierName(q.next.name), cost: q.cost })
                    : reason}
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function Row({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex justify-between">
      <dt>{label}</dt>
      <dd className="text-ink-900">
        {value}
        {note && <span className="ml-2 text-xs text-ink-500">{note}</span>}
      </dd>
    </div>
  )
}
