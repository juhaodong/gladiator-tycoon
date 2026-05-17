import { Button } from '../components/Button'
import { FighterCard } from '../components/FighterCard'
import { PROFICIENCY_NAMES } from '../data/proficiencies'
import { fighterStory } from '../domain/fighter/generate'
import { useSaveStore } from '../store/save'
import { useUIStore } from '../store/ui'

export function FighterDetailPage() {
  const save = useSaveStore((s) => s.save)
  const setStrategist = useSaveStore((s) => s.setStrategist)
  const start1v1 = useSaveStore((s) => s.start1v1)
  const selectedId = useUIStore((s) => s.selectedFighterId)
  const navigate = useUIStore((s) => s.navigate)

  if (!save || !selectedId) return null
  const fighter = save.fighters.find((f) => f.id === selectedId)
  if (!fighter) return null

  const canBattle = fighter.status === 'healthy' || fighter.status === 'crippled'

  async function onBattle() {
    if (!fighter) return
    await start1v1(fighter.id)
    navigate('battle')
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-6 py-8">
      <header className="flex items-center justify-between">
        <button
          onClick={() => navigate('collection')}
          className="text-sm text-stone-400 hover:text-bronze-400"
        >
          ← 返回收藏
        </button>
        <h1 className="font-serif text-2xl text-bronze-400">斗士档案</h1>
        <span />
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        <FighterCard fighter={fighter} />

        <div className="space-y-4">
          <section className="rounded-md border border-stone-700 bg-stone-800/40 p-4">
            <h3 className="text-sm uppercase tracking-wider text-stone-500">武器熟练度</h3>
            <ul className="mt-2 space-y-1 text-sm">
              {PROFICIENCY_NAMES.map((name, i) => (
                <li
                  key={name}
                  className={`flex justify-between ${
                    i === fighter.preferredWeapon ? 'text-bronze-400 font-medium' : 'text-stone-300'
                  }`}
                >
                  <span>{name}</span>
                  <span className="tabular-nums">{fighter.proficiencies[i]}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-md border border-stone-700 bg-stone-800/40 p-4">
            <h3 className="text-sm uppercase tracking-wider text-stone-500">战斗模式</h3>
            <div className="mt-2 flex gap-2">
              <Button
                variant={fighter.strategist === 'rule-based' ? 'primary' : 'secondary'}
                onClick={() => void setStrategist(fighter.id, 'rule-based')}
              >
                规则型
              </Button>
              <Button
                variant={fighter.strategist === 'llm' ? 'primary' : 'secondary'}
                onClick={() => void setStrategist(fighter.id, 'llm')}
              >
                LLM agent
              </Button>
            </div>
            <p className="mt-2 text-xs text-stone-500">
              {fighter.strategist === 'llm'
                ? 'LLM Strategist 尚在 Phase 2.5 接入；MVP 暂用规则型决策。'
                : '复刻原型决策树：贴近 / 风筝 / 攻击 / 投降。'}
            </p>
          </section>

          <section className="rounded-md border border-stone-700 bg-stone-800/40 p-4">
            <h3 className="text-sm uppercase tracking-wider text-stone-500">派 ta 出战</h3>
            <Button
              onClick={() => void onBattle()}
              disabled={!canBattle}
              className="mt-2 w-full"
            >
              在 2D 网格上与一名 NPC 一战
            </Button>
            {!canBattle && (
              <p className="mt-1 text-xs text-blood-600">该斗士暂不可出战（{fighter.status}）</p>
            )}
          </section>
        </div>
      </div>

      <section className="rounded-md border border-stone-700 bg-stone-900/60 p-4 font-serif leading-relaxed text-parchment-200 whitespace-pre-line">
        {fighterStory(fighter)}
      </section>
    </div>
  )
}
