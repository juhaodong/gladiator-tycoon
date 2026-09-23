// 战斗结束时浮起的电影感弹窗：胜负 + MVP + 双方最终状态 + 对手的最后一句话。

import { useEffect } from 'react'

import { useI18n } from '../hooks/useI18n'
import type { BattleResult, Side } from '../models/Battle'
import { Button } from './Button'

interface SimpleFighter {
  id: string
  name: string
  cultureName: string
  rare: string
  hp: number
  maxHp: number
  alive: boolean
  surrendered: boolean
}

interface Props {
  open: boolean
  winner: BattleResult['winner']
  mvpName?: string
  blue: readonly SimpleFighter[]
  red: readonly SimpleFighter[]
  totalRounds: number
  totalTurns: number
  deaths: number
  injured: number
  /** 对手最后一句话（reasoning），用作 NPC 的"绝唱" */
  enemyLastLine?: string
  enemyLineFighter?: SimpleFighter
  onClose(): void
  onReplay(): void
}

export function BattleEndModal({
  open,
  winner,
  mvpName,
  blue,
  red,
  totalRounds,
  totalTurns,
  deaths,
  injured,
  enemyLastLine,
  enemyLineFighter,
  onClose,
  onReplay,
}: Props) {
  const { t, culture } = useI18n()
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const verdict =
    winner === 'draw' ? t('end.draw') : winner === 'blue' ? t('end.win') : t('end.lose')
  const verdictColor =
    winner === 'blue'
      ? 'text-bronze-400 drop-shadow-[0_0_12px_rgba(192,138,62,0.6)]'
      : winner === 'red'
        ? 'text-blood-600 drop-shadow-[0_0_12px_rgba(110,20,20,0.6)]'
        : 'text-stone-300'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/80 px-4 py-8 backdrop-blur-sm animate-[fade-in_220ms_ease-out]"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl overflow-hidden rounded-lg border-2 border-bronze-600/70 bg-gradient-to-br from-stone-900 via-stone-900 to-stone-950 shadow-2xl shadow-black/60"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 装饰条 */}
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-transparent via-bronze-400 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r from-transparent via-bronze-400 to-transparent" />

        {/* 大标题 */}
        <div className="px-8 pt-8 pb-4 text-center">
          <div className="text-[10px] uppercase tracking-[0.4em] text-stone-500">FINIS</div>
          <h2 className={`mt-1 font-serif text-5xl font-bold tracking-[0.4em] ${verdictColor}`}>
            {verdict}
          </h2>
          {mvpName && (
            <div className="mt-3 text-sm">
              <span className="text-stone-500">MVP</span>
              <span className="ml-2 font-serif text-bronze-400">{mvpName}</span>
            </div>
          )}
        </div>

        {/* 对手最后一句话 */}
        {enemyLastLine && enemyLineFighter && (
          <div className="mx-8 mb-5 rounded-md border border-stone-700/60 bg-stone-950/60 px-4 py-3">
            <div className="flex items-baseline justify-between text-[10px] text-stone-500">
              <span>
                <span className="text-stone-400">{enemyLineFighter.name}</span>
                <span className="ml-1">· {culture(enemyLineFighter.cultureName)}</span>
                <span className="ml-1 text-stone-600">
                  ·{' '}
                  {!enemyLineFighter.alive
                    ? t('end.lastWordsDead')
                    : enemyLineFighter.surrendered
                      ? t('end.lastWordsSurrender')
                      : t('end.lastWords')}
                </span>
              </span>
            </div>
            <p className="mt-1 font-serif text-base leading-relaxed text-parchment-100">
              <span className="text-bronze-400">「</span>
              {enemyLastLine}
              <span className="text-bronze-400">」</span>
            </p>
          </div>
        )}

        {/* 双方对照 */}
        <div className="grid grid-cols-1 gap-3 px-8 sm:grid-cols-2">
          <FighterSummary side="blue" fighters={blue} />
          <FighterSummary side="red" fighters={red} />
        </div>

        {/* 战况数字 */}
        <div className="mt-5 grid grid-cols-4 gap-2 border-y border-stone-800 bg-stone-950/40 px-8 py-3 text-center">
          <Stat label={t('end.rounds')} value={totalRounds} />
          <Stat label={t('end.turns')} value={totalTurns} />
          <Stat label={t('end.deaths')} value={deaths} highlight={deaths > 0} />
          <Stat label={t('end.injured')} value={injured} />
        </div>

        {/* 按钮 */}
        <div className="flex justify-center gap-3 px-8 py-5">
          <Button variant="secondary" onClick={onReplay}>
            {t('end.replay')}
          </Button>
          <Button onClick={onClose}>{t('common.backHome')}</Button>
        </div>
      </div>
    </div>
  )
}

function FighterSummary({ side, fighters }: { side: Side; fighters: readonly SimpleFighter[] }) {
  const { t, culture, rare } = useI18n()
  const sideLabel = side === 'blue' ? t('common.blue') : t('common.red')
  const sideAccent = side === 'blue' ? 'border-blue-800/60' : 'border-blood-700/60'
  const sideTagCls =
    side === 'blue' ? 'bg-blue-800 text-blue-50' : 'bg-blood-700 text-parchment-100'

  return (
    <div className={`rounded-md border bg-stone-900/40 p-3 ${sideAccent}`}>
      <div className="mb-2 flex items-baseline justify-between">
        <span className={`rounded-sm px-1.5 py-0.5 text-[10px] font-medium ${sideTagCls}`}>
          {sideLabel}
        </span>
        <span className="text-[10px] text-stone-500">
          {t('common.people', { n: fighters.length })}
        </span>
      </div>
      <ul className="space-y-1.5">
        {fighters.map((f) => {
          const ratio = f.maxHp > 0 ? Math.max(0, f.hp / f.maxHp) : 0
          const statusText = !f.alive
            ? t('battle.state.dead')
            : f.surrendered
              ? t('battle.state.surrendered')
              : ''
          const statusCls = !f.alive
            ? 'text-blood-600'
            : f.surrendered
              ? 'text-stone-400'
              : 'text-bronze-400'
          return (
            <li key={f.id} className="text-[11px]">
              <div className="flex items-baseline justify-between">
                <span className="truncate font-serif text-stone-100">{f.name}</span>
                <span className={statusCls}>
                  {statusText || `${Math.round(f.hp)} / ${f.maxHp}`}
                </span>
              </div>
              {!f.alive ? null : (
                <div className="relative mt-0.5 h-1 overflow-hidden rounded-sm bg-stone-950">
                  <div
                    className={`absolute inset-y-0 left-0 ${
                      ratio > 0.5 ? 'bg-bronze-500' : ratio > 0.2 ? 'bg-bronze-400' : 'bg-blood-600'
                    }`}
                    style={{ width: `${ratio * 100}%` }}
                  />
                </div>
              )}
              <div className="mt-0.5 text-[9px] text-stone-500">
                {culture(f.cultureName)} · {rare(f.rare)}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function Stat({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div>
      <div className="text-[9px] uppercase tracking-wider text-stone-500">{label}</div>
      <div
        className={`font-serif text-lg tabular-nums ${
          highlight ? 'text-blood-600' : 'text-stone-100'
        }`}
      >
        {value}
      </div>
    </div>
  )
}
