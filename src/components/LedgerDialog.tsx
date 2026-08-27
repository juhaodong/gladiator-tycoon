// 账本。点顶栏的金币打开。
//
// 它要回答的不是「我有多少钱」（顶栏已经写着了），而是三个更要紧的问题：
//   钱往哪儿去了？   —— 每一处设施逐条列出来，「维护费 −60」不告诉你该拆哪间
//   今天还能进多少？ —— 赛程剩下的场次，给区间不给平均数
//   还能撑几天？     —— 这是决定「要不要现在扩建」的那个数

import { LOAN } from '../data/debt'
import type { Ledger } from '../domain/progression'
import { Button } from './Button'

interface Props {
  ledger: Ledger
  onClose: () => void
  onRepay?: () => void
}

export function LedgerDialog({ ledger, onClose, onRepay }: Props) {
  const { matches, debt } = ledger
  const bleeding = ledger.dailyNet < 0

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
            <h2 className="font-serif text-2xl text-ink-900">账本</h2>
            <span className="font-serif text-2xl tabular-nums text-ink-900">
              {ledger.gold.toLocaleString()}
              <span className="ml-1 text-sm text-ink-500">金币</span>
            </span>
          </div>

          {/* ── 每日固定收支 ──────────────────────── */}
          <Section title="每日固定">
            {ledger.lines.length === 0 ? (
              <p className="font-serif text-sm text-ink-500">还没有任何固定开支。</p>
            ) : (
              <ul className="space-y-1">
                {ledger.lines.map((l) => (
                  <li key={l.key}>
                    <div className="flex justify-between font-serif text-sm tabular-nums">
                      <span className="text-ink-700">{l.label}</span>
                      <span className={l.gold < 0 ? 'text-blood-700' : 'text-ink-900'}>
                        {l.gold > 0 ? '+' : ''}
                        {l.gold}
                      </span>
                    </div>
                    {l.note && <div className="text-[11px] text-ink-500">{l.note}</div>}
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-2 flex justify-between border-t border-ink-900/15 pt-1.5 font-serif tabular-nums">
              <span className="text-ink-900">合计</span>
              <span className={bleeding ? 'text-blood-700' : 'text-ink-900'}>
                {ledger.dailyNet > 0 ? '+' : ''}
                {ledger.dailyNet} / 日
              </span>
            </div>
          </Section>

          {/* ── 仓储 ──────────────────────────────── */}
          <Section title="仓储">
            <div className="flex justify-between font-serif text-sm tabular-nums text-ink-700">
              <span>每日消耗生活用品</span>
              <span>{ledger.lifestockPerDay}</span>
            </div>
            <p className="mt-1 font-serif text-sm leading-6 text-ink-700">
              {ledger.lifestockDaysLeft === Infinity ? (
                '存货只增不减 —— 眼下不用操心口粮。'
              ) : ledger.lifestockDaysLeft > 0 ? (
                <>
                  仓里的货还够{' '}
                  <span className="tabular-nums text-ink-900">{ledger.lifestockDaysLeft}</span> 天。
                  空了之后每天要花{' '}
                  <span className="tabular-nums text-blood-700">{ledger.foodGoldPerDay}</span>{' '}
                  金币买粮。
                </>
              ) : (
                <span className="text-blood-700">
                  仓已经空了 —— 每天照价买粮 {ledger.foodGoldPerDay} 金币，这笔钱已经算在上面。
                </span>
              )}
            </p>
          </Section>

          {/* ── 今日还能进账 ──────────────────────── */}
          <Section title="今日还能进账">
            {matches.count === 0 ? (
              <p className="font-serif text-sm text-ink-500">今天的场次都打完了 —— 只出不进。</p>
            ) : (
              <>
                <div className="flex justify-between font-serif text-sm tabular-nums">
                  <span className="text-ink-700">
                    {matches.breakdown.map((b) => `${b.label} ×${b.count}`).join(' · ')}
                  </span>
                  <span className="text-ink-900">
                    +{matches.goldMin.toLocaleString()} ~ +{matches.goldMax.toLocaleString()}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-ink-500">
                  按全胜算。输了没有奖金，还可能折人。
                </p>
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
              <p className="font-serif text-sm leading-6 text-ink-700">
                照这个流速，金库不会见底 —— 可以考虑扩建了。
              </p>
            ) : (
              <p className="font-serif text-sm leading-6 text-ink-700">
                照这个流速，金库还能撑{' '}
                <span
                  className={`font-serif text-lg tabular-nums ${
                    ledger.daysToBroke <= 7 ? 'text-blood-700' : 'text-ink-900'
                  }`}
                >
                  {ledger.daysToBroke}
                </span>{' '}
                天。
                <span className="text-ink-500">
                  （已经把「仓空之后改花金币买粮」那一档跳升算进去了。）
                </span>
              </p>
            )}
          </div>

          {/* ── 欠账 ──────────────────────────────── */}
          {debt && (
            <div className="mt-3 border-l-4 border-blood-700 bg-blood-700/8 py-2.5 pl-4">
              <div className="font-serif text-sm text-ink-900">放贷人的账</div>
              <p className="mt-0.5 font-serif text-sm leading-6 text-ink-700">
                欠 <span className="tabular-nums">{debt.amount.toLocaleString()}</span>，还剩{' '}
                <span className={debt.daysLeft <= LOAN.warnDays ? 'text-blood-700' : ''}>
                  {debt.daysLeft} 天
                </span>
                。拖到期满要还{' '}
                <span className="tabular-nums text-blood-700">
                  {debt.dueTotal.toLocaleString()}
                </span>
                。
              </p>
              {onRepay && (
                <button
                  onClick={onRepay}
                  className="mt-1 font-serif text-xs text-bronze-600 underline decoration-dotted"
                >
                  去还债 →
                </button>
              )}
            </div>
          )}

          <div className="mt-6 flex justify-end">
            <Button onClick={onClose}>合上</Button>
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
