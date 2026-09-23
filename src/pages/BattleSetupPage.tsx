import { useState } from 'react'

import { Button } from '../components/Button'
import { FighterCard } from '../components/FighterCard'
import { useI18n } from '../hooks/useI18n'
import type { MessageKey } from '../i18n'
import { useSaveStore } from '../store/save'
import { useUIStore } from '../store/ui'

const MODES: { size: 1 | 3 | 5; label: MessageKey; desc: MessageKey }[] = [
  { size: 1, label: 'setup.duel', desc: 'setup.duelDesc' },
  { size: 3, label: 'setup.trio', desc: 'setup.trioDesc' },
  { size: 5, label: 'setup.squad', desc: 'setup.squadDesc' },
]

export function BattleSetupPage() {
  const save = useSaveStore((s) => s.save)
  const startMatch = useSaveStore((s) => s.startMatch)
  const navigate = useUIStore((s) => s.navigate)
  const [size, setSize] = useState<1 | 3 | 5 | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [starting, setStarting] = useState(false)
  const { t } = useI18n()

  if (!save) return null

  const fighters = save.fighters.filter((f) => f.status === 'healthy' || f.status === 'crippled')

  const togglePick = (id: string) => {
    if (!size) return
    setPicked((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id)
      if (prev.length >= size) return prev // 满员，忽略
      return [...prev, id]
    })
  }

  function onStart() {
    if (!size || picked.length !== size || starting) return
    setStarting(true)
    // 立即跳到 battle 页 — runBattle 在后台跑，events 通过 store 流式更新到 UI
    navigate('battle')
    void startMatch(picked)
  }

  function chooseSize(next: 1 | 3 | 5) {
    setSize(next)
    setPicked([])
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-6 py-8">
      <header className="flex items-center justify-between">
        <button
          onClick={() => navigate('home')}
          className="text-sm text-stone-400 hover:text-bronze-400"
        >
          {t('common.back')}
        </button>
        <h1 className="font-serif text-2xl text-bronze-400">{t('setup.title')}</h1>
        <Button onClick={onStart} disabled={!size || picked.length !== size || starting}>
          {starting
            ? t('setup.starting')
            : size
              ? t('setup.start', { picked: picked.length, size })
              : t('setup.pickFirst')}
        </Button>
      </header>

      {/* 战斗类型选择 */}
      <section>
        <div className="mb-2 text-[10px] uppercase tracking-[0.2em] text-stone-500">
          {t('setup.modeLabel')}
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {MODES.map((m) => {
            const enough = fighters.length >= m.size
            const active = size === m.size
            return (
              <button
                key={m.size}
                onClick={() => enough && chooseSize(m.size)}
                disabled={!enough}
                className={`rounded-md border bg-stone-800/40 p-4 text-left transition disabled:cursor-not-allowed disabled:opacity-40 ${
                  active
                    ? 'border-bronze-400 bg-bronze-600/15 shadow-lg shadow-bronze-600/20'
                    : 'border-stone-700 hover:border-bronze-400/60'
                }`}
              >
                <div className="flex items-baseline justify-between">
                  <span className="font-serif text-lg text-bronze-400">{t(m.label)}</span>
                  <span className="text-xs tabular-nums text-stone-500">
                    {m.size} v {m.size}
                  </span>
                </div>
                <p className="mt-1 text-xs text-stone-400">{t(m.desc)}</p>
                {!enough && (
                  <p className="mt-1 text-[10px] text-blood-600">
                    {t('setup.notEnough', { have: fighters.length, need: m.size })}
                  </p>
                )}
              </button>
            )
          })}
        </div>
      </section>

      {/* 阵容选择 */}
      {size && (
        <section>
          <div className="mb-2 flex items-baseline justify-between">
            <span className="text-[10px] uppercase tracking-[0.2em] text-stone-500">
              {t('setup.lineup')}
            </span>
            <span className="text-xs tabular-nums text-stone-400">
              {picked.length} / {size}
              {picked.length === size && (
                <span className="ml-2 text-bronze-400">{t('setup.full')}</span>
              )}
            </span>
          </div>
          <p className="mb-3 text-sm text-stone-400">{t('setup.warning', { n: size })}</p>

          {fighters.length === 0 ? (
            <div className="rounded-md border border-stone-700 bg-stone-800/40 p-12 text-center text-stone-400">
              {t('setup.noneHealthy')}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {fighters.map((f) => {
                const isPicked = picked.includes(f.id)
                const isFull = !isPicked && picked.length >= size
                return (
                  <div
                    key={f.id}
                    className={`rounded-md border-2 transition ${
                      isPicked
                        ? 'border-bronze-400 shadow-lg shadow-bronze-600/20'
                        : 'border-transparent'
                    } ${isFull ? 'opacity-40' : ''}`}
                  >
                    <FighterCard
                      fighter={f}
                      onClick={isFull ? undefined : () => togglePick(f.id)}
                    />
                  </div>
                )
              })}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
