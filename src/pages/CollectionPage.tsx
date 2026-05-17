import { FighterCard } from '../components/FighterCard'
import { useSaveStore } from '../store/save'
import { useUIStore } from '../store/ui'

export function CollectionPage() {
  const save = useSaveStore((s) => s.save)
  const navigate = useUIStore((s) => s.navigate)
  if (!save) return null

  const fighters = save.fighters

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-6 py-8">
      <header className="flex items-center justify-between">
        <button
          onClick={() => navigate('home')}
          className="text-sm text-stone-400 hover:text-bronze-400"
        >
          ← 返回
        </button>
        <h1 className="font-serif text-2xl text-bronze-400">斗士收藏</h1>
        <span className="text-sm text-stone-400">{fighters.length} 人在册</span>
      </header>

      {fighters.length === 0 ? (
        <div className="rounded-md border border-stone-700 bg-stone-800/40 p-12 text-center text-stone-400">
          还没有斗士在你麾下。<br />
          <button
            onClick={() => navigate('recruit')}
            className="mt-2 text-bronze-400 underline"
          >
            去招募一个
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {fighters.map((f) => (
            <FighterCard
              key={f.id}
              fighter={f}
              onClick={() => navigate('fighter-detail', { fighterId: f.id })}
            />
          ))}
        </div>
      )}
    </div>
  )
}
