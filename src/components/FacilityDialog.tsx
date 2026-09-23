// 点院子里一栋房子弹出来的东西。羊皮纸压在暗下去的院子上。
// 数值全部来自 data/facilities.ts（docs/05 §3），这里只排版。

import { useEffect } from 'react'

import { FACILITIES, type FacilityKey } from '../data/facilities'
import { levelOf, quoteUpgrade, tierOf, type FacilityLevels } from '../domain/progression'
import { Button } from './Button'

interface Props {
  facilityKey: FacilityKey
  facilities: FacilityLevels | undefined
  gold: number
  /** 这栋房子今天的实况，由调用方给（谁在养伤、货架上有什么…） */
  detail?: string
  onUpgrade(key: FacilityKey): void
  onClose(): void
}

export function FacilityDialog({
  facilityKey,
  facilities,
  gold,
  detail,
  onUpgrade,
  onClose,
}: Props) {
  const def = FACILITIES[facilityKey]
  const level = levelOf(facilities, facilityKey)
  const current = tierOf(facilities, facilityKey)
  const quote = quoteUpgrade(facilities, facilityKey, gold)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      className="absolute inset-0 z-50 grid place-items-center bg-sand-950/75 px-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="parchment w-full max-w-lg overflow-hidden rounded-sm"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1 bg-gradient-to-r from-blood-700 via-bronze-600 to-blood-700" />
        <div className="px-7 py-6">
          <div className="flex items-baseline justify-between">
            <h2 className="font-serif text-2xl tracking-wide text-ink-900">{def.name}</h2>
            <span className="text-xs uppercase tracking-[0.2em] text-ink-500">{def.en}</span>
          </div>
          <p className="mt-1 font-serif text-sm text-ink-700">{def.blurb}</p>

          {/* 三级进度 */}
          <div className="mt-4 flex gap-1.5">
            {[1, 2, 3].map((n) => (
              <span
                key={n}
                className={`h-2 flex-1 rounded-[1px] border ${
                  n <= level ? 'border-bronze-600 bg-bronze-600' : 'border-ink-900/20 bg-ink-900/10'
                }`}
              />
            ))}
          </div>
          <div className="mt-1 text-[11px] text-ink-500">
            {level > 0 ? `第 ${level} 级 / 共 3 级` : '这一格还是空地'}
          </div>

          <div className="my-4 h-px bg-ink-900/15" />

          <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 text-sm">
            {current ? (
              <>
                <dt className="text-ink-500">现在</dt>
                <dd className="m-0 text-ink-900">{current.effect}</dd>
                <dt className="text-ink-500">每日</dt>
                <dd className="m-0 tabular-nums text-ink-900">
                  {current.gold !== 0 && (
                    <span className={current.gold > 0 ? '' : 'text-blood-700'}>
                      {current.gold > 0 ? '+' : ''}
                      {current.gold} 金币
                    </span>
                  )}
                  {current.gold !== 0 && current.lifestock !== 0 && ' · '}
                  {current.lifestock !== 0 && (
                    <span className="text-blood-700">{current.lifestock} 生活用品</span>
                  )}
                  {current.gold === 0 && current.lifestock === 0 && '不花钱'}
                </dd>
              </>
            ) : (
              <>
                <dt className="text-ink-500">现状</dt>
                <dd className="m-0 text-ink-700">没建。空着不花钱，也不是坏事。</dd>
              </>
            )}

            {detail && (
              <>
                <dt className="text-ink-500">今日</dt>
                <dd className="m-0 text-ink-900">{detail}</dd>
              </>
            )}

            {quote.nextEffect && (
              <>
                <dt className="text-ink-500">{level > 0 ? `升到 L${quote.toLevel}` : '建起来'}</dt>
                <dd className="m-0 text-ink-700">
                  <span className="font-serif tabular-nums text-ink-900">{quote.cost} 金币</span>
                  {' — '}
                  {quote.nextEffect}
                </dd>
              </>
            )}
          </dl>

          <div className="mt-6 flex items-center justify-between gap-3">
            <span className="text-[11px] text-blood-700">
              {!quote.ok && quote.reasons.join('；')}
            </span>
            <div className="flex shrink-0 gap-2">
              <button
                onClick={onClose}
                className="rounded-sm px-3 py-2 text-xs text-ink-600 underline decoration-dotted underline-offset-2 hover:text-ink-900"
              >
                关闭
              </button>
              {level < 3 && (
                <Button onClick={() => onUpgrade(facilityKey)} disabled={!quote.ok}>
                  {level > 0 ? '升 级' : '动 土'}
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
