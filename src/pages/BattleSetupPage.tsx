import { useState } from 'react'

import { Button } from '../components/Button'
import { FighterCard } from '../components/FighterCard'
import { useSaveStore } from '../store/save'
import { useUIStore } from '../store/ui'

export function BattleSetupPage() {
  const save = useSaveStore((s) => s.save)
  const start1v1 = useSaveStore((s) => s.start1v1)
  const navigate = useUIStore((s) => s.navigate)
  const [picked, setPicked] = useState<string | undefined>()
  const [starting, setStarting] = useState(false)

  if (!save) return null

  const fighters = save.fighters.filter(
    (f) => f.status === 'healthy' || f.status === 'crippled',
  )

  async function onStart() {
    if (!picked || starting) return
    setStarting(true)
    try {
      await start1v1(picked)
      navigate('battle')
    } finally {
      setStarting(false)
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-6 py-8">
      <header className="flex items-center justify-between">
        <button
          onClick={() => navigate('home')}
          className="text-sm text-stone-400 hover:text-bronze-400"
        >
          ← 返回
        </button>
        <h1 className="font-serif text-2xl text-bronze-400">安排出战</h1>
        <Button
          onClick={() => void onStart()}
          disabled={!picked || starting}
        >
          {starting ? '准备中……' : '开战！'}
        </Button>
      </header>

      <p className="text-sm text-stone-400">
        选一名健康斗士与系统随机生成的对手在 2D 网格上展开一场练兵赛。死亡的斗士会从你的麾下永久消失。
      </p>

      {fighters.length === 0 ? (
        <div className="rounded-md border border-stone-700 bg-stone-800/40 p-12 text-center text-stone-400">
          没有健康的斗士可派出战。先去招募或休养。
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {fighters.map((f) => (
            <div
              key={f.id}
              className={`rounded-md border-2 transition ${
                picked === f.id ? 'border-bronze-400' : 'border-transparent'
              }`}
            >
              <FighterCard fighter={f} onClick={() => setPicked(f.id)} />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
