import { useState } from 'react'

import { Button } from '../components/Button'
import { FighterCard } from '../components/FighterCard'
import { GAME_CONSTANTS } from '../data/constants'
import { fighterStory } from '../domain/fighter/generate'
import { useSaveStore } from '../store/save'
import { useUIStore } from '../store/ui'

export function RecruitPage() {
  const save = useSaveStore((s) => s.save)
  const lastRecruit = useSaveStore((s) => s.lastRecruit)
  const recruit = useSaveStore((s) => s.recruit)
  const clearLastRecruit = useSaveStore((s) => s.clearLastRecruit)
  const navigate = useUIStore((s) => s.navigate)
  const [rolling, setRolling] = useState(false)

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
          ← 返回
        </button>
        <h1 className="font-serif text-2xl text-bronze-400">招募斗士</h1>
        <div className="text-sm text-stone-300 tabular-nums">
          金币 <span className="text-bronze-400">{save.manager.gold}</span>
        </div>
      </header>

      <section className="rounded-md border border-stone-700 bg-stone-800/40 p-6 text-center">
        <p className="text-stone-300">
          每次招募花费 <span className="text-bronze-400">{GAME_CONSTANTS.RECRUIT_COST}</span>{' '}
          金币。命运决定你拿到的是什么。
        </p>
        <Button
          onClick={() => void onRecruit()}
          disabled={!canAfford || rolling}
          className="mt-4"
        >
          {rolling ? '抽取中……' : '招募一名斗士'}
        </Button>
        {!canAfford && (
          <p className="mt-2 text-xs text-blood-600">金币不足以再招一人。</p>
        )}
      </section>

      {lastRecruit && (
        <section>
          <h2 className="mb-2 text-sm uppercase tracking-wider text-stone-500">最近抽到</h2>
          <FighterCard fighter={lastRecruit} />
          <p className="mt-3 whitespace-pre-line rounded-md border border-stone-700 bg-stone-900/60 p-3 font-serif text-sm leading-relaxed text-parchment-200">
            {fighterStory(lastRecruit)}
          </p>
        </section>
      )}
    </div>
  )
}
