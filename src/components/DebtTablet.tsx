// 放贷人的借据。欠着债的时候常驻在主界面左下角。
//
// 为什么要常驻而不是折进对话框：这是全局唯一一条**会让存档结束**的线。
// 折进去玩家就不看了，等到看见的时候已经是破产画面 —— 那不是失败，那是被伏击。
// 所以它一直挂在那儿，剩几天就报几天，越近越红。
//
// 位置贴在右上角资源条**正下方**：欠款是一笔钱，它该和金币挨着。
// 左下角看着更醒目，但那里是赛程抽屉的地盘。

import { useState } from 'react'

import { LOAN } from '../data/debt'
import { projectedDebt, type Debt } from '../domain/progression'
import { useI18n } from '../hooks/useI18n'
import { Button } from './Button'

interface Props {
  debt: Debt
  gold: number
  dayIndex: number
  onRepay: (amount: number) => void
}

export function DebtTablet({ debt, gold, dayIndex, onRepay }: Props) {
  const [open, setOpen] = useState(false)
  const daysLeft = Math.max(0, debt.dueDay - dayIndex)
  const urgent = daysLeft <= LOAN.warnDays
  const canPayAll = gold >= debt.amount
  const { t } = useI18n()

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className={`absolute right-5 top-[82px] z-30 rounded-sm border bg-sand-950/90 px-4 py-2 text-right backdrop-blur-sm transition hover:scale-[1.03] ${
          urgent ? 'debt-urgent border-blood-600/80' : 'border-bronze-600/40'
        }`}
      >
        <div
          className={`text-[10px] tracking-[0.2em] ${urgent ? 'text-blood-400' : 'text-parchment-200/80'}`}
        >
          {t('debt.tag')}
        </div>
        <div
          className={`font-serif text-lg tabular-nums ${urgent ? 'text-blood-400' : 'text-parchment-100'}`}
        >
          {t('debt.owe', { n: debt.amount.toLocaleString() })}
        </div>
        <div className={`text-[11px] ${urgent ? 'text-blood-400' : 'text-ink-300'}`}>
          {daysLeft === 0 ? t('debt.dueToday') : t('debt.daysLeft', { n: daysLeft })}
          {t('debt.rate', { n: Math.round(LOAN.dailyRate * 100) })}
        </div>
      </button>

      {open && (
        <div
          className="absolute inset-0 z-50 grid place-items-center bg-sand-950/75 px-4 backdrop-blur-[2px]"
          onClick={() => setOpen(false)}
        >
          <div
            className="parchment w-full max-w-md rounded-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-1 bg-gradient-to-r from-blood-700 via-bronze-600 to-blood-700" />
            <div className="px-7 py-6">
              <h2 className="font-serif text-2xl text-ink-900">{t('ledger.lender')}</h2>
              <p className="mt-2 font-serif text-sm leading-6 text-ink-700">
                {t('debt.since', { since: debt.since, due: debt.dueDay })}
                <span className="text-ink-500">{t('debt.noExtend')}</span>
              </p>

              <div className="my-4 h-px bg-ink-900/15" />

              <dl className="space-y-1.5 font-serif text-sm tabular-nums text-ink-700">
                <Row label={t('debt.owed')} value={`${debt.amount.toLocaleString()} g`} strong />
                <Row
                  label={t('debt.tomorrow')}
                  value={`+${Math.round(debt.amount * LOAN.dailyRate)} g`}
                />
                <Row
                  label={t('debt.dueBy', { n: debt.dueDay })}
                  value={`${projectedDebt(debt.amount, daysLeft).toLocaleString()} g`}
                  strong
                />
                <Row label={t('debt.onHand')} value={`${gold.toLocaleString()} g`} />
              </dl>

              <div className="mt-6 flex items-center justify-between gap-3">
                <button
                  onClick={() => setOpen(false)}
                  className="font-serif text-sm text-ink-500 underline decoration-dotted"
                >
                  {t('debt.later')}
                </button>
                <div className="flex gap-2">
                  {!canPayAll && gold > 0 && (
                    <Button
                      variant="ghost"
                      onClick={() => {
                        onRepay(gold)
                        setOpen(false)
                      }}
                    >
                      {t('debt.payPart', { n: gold.toLocaleString() })}
                    </Button>
                  )}
                  <Button
                    disabled={!canPayAll}
                    onClick={() => {
                      onRepay(debt.amount)
                      setOpen(false)
                    }}
                  >
                    {t('debt.payAll', { n: debt.amount.toLocaleString() })}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex justify-between">
      <dt className={strong ? 'text-ink-900' : ''}>{label}</dt>
      <dd className={strong ? 'text-ink-900' : ''}>{value}</dd>
    </div>
  )
}
