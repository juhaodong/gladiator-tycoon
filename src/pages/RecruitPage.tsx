import { useState } from 'react'

import { Button } from '../components/Button'
import { FighterCard } from '../components/FighterCard'
import { GAME_CONSTANTS } from '../data/constants'
import { useI18n } from '../hooks/useI18n'
import { useSaveStore } from '../store/save'
import { useUIStore } from '../store/ui'

export function RecruitPage() {
  const save = useSaveStore((s) => s.save)
  const lastRecruit = useSaveStore((s) => s.lastRecruit)
  const recruit = useSaveStore((s) => s.recruit)
  const clearLastRecruit = useSaveStore((s) => s.clearLastRecruit)
  const navigate = useUIStore((s) => s.navigate)
  const [rolling, setRolling] = useState(false)
  const i18n = useI18n()
  const { t } = i18n

  if (!save) return null

  async function onRecruit() {
    if (rolling) return
    setRolling(true)
    try {
      await recruit()
    } finally {
      setRolling(false)
    }
  }

  const canAfford = save.manager.gold >= GAME_CONSTANTS.RECRUIT_COST

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-6 py-8">
      <header className="flex items-center justify-between">
        <button
          onClick={() => {
            clearLastRecruit()
            navigate('home')
          }}
          className="text-sm text-stone-400 hover:text-bronze-400"
        >
          {t('common.back')}
        </button>
        <h1 className="font-serif text-2xl text-bronze-400">{t('recruit.title')}</h1>
        <div className="text-sm text-stone-300 tabular-nums">
          {t('common.gold')} <span className="text-bronze-400">{save.manager.gold}</span>
        </div>
      </header>

      <section className="rounded-md border border-stone-700 bg-stone-800/40 p-6 text-center">
        <p className="text-stone-300">
          {i18n.rich('recruit.cost', {
            cost: <span className="text-bronze-400">{GAME_CONSTANTS.RECRUIT_COST}</span>,
          })}
        </p>
        <Button onClick={() => void onRecruit()} disabled={!canAfford || rolling} className="mt-4">
          {rolling ? t('recruit.rolling') : t('recruit.button')}
        </Button>
        {!canAfford && <p className="mt-2 text-xs text-blood-600">{t('recruit.cantAfford')}</p>}
      </section>

      {lastRecruit && (
        <section>
          <h2 className="mb-2 text-sm uppercase tracking-wider text-stone-500">
            {t('recruit.latest')}
          </h2>
          <FighterCard fighter={lastRecruit} />
          <p className="mt-3 whitespace-pre-line rounded-md border border-stone-700 bg-stone-900/60 p-3 font-serif text-sm leading-relaxed text-parchment-200">
            {i18n.story(lastRecruit)}
          </p>
        </section>
      )}
    </div>
  )
}
