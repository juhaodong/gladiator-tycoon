import { useState } from 'react'

import { Button } from '../components/Button'
import { FighterCard } from '../components/FighterCard'
import { useSaveStore } from '../store/save'
import { useUIStore } from '../store/ui'

const MODES: { size: 1 | 3 | 5; label: string; desc: string }[] = [
  { size: 1, label: '单挑', desc: '1 v 1 · 短兵相接' },
  { size: 3, label: '三人队', desc: '3 v 3 · 队列配合' },
  { size: 5, label: '五人团', desc: '5 v 5 · 团体对抗' },
]

export function BattleSetupPage() {
  const save = useSaveStore((s) => s.save)
  const startMatch = useSaveStore((s) => s.startMatch)
  const navigate = useUIStore((s) => s.navigate)
  const [size, setSize] = useState<1 | 3 | 5 | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [starting, setStarting] = useState(false)

  if (!save) return null

  const fighters = save.fighters.filter(
    (f) => f.status === 'healthy' || f.status === 'crippled',
  )

  const togglePick = (id: string) => {
    if (!size) return
    setPicked((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id)
      if (prev.length >= size) return prev // 满员，忽略
      return [...prev, id]
    })
  }

  async function onStart() {
    if (!size || picked.length !== size || starting) return
    setStarting(true)
    try {
      await startMatch(picked)
      navigate('battle')
    } finally {
      setStarting(false)
    }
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
          ← 返回
        </button>
        <h1 className="font-serif text-2xl text-bronze-400">安排出战</h1>
        <Button
          onClick={() => void onStart()}
          disabled={!size || picked.length !== size || starting}
        >
          {starting
            ? '准备中……'
            : size
              ? `开战！（${picked.length}/${size}）`
              : '请先选阵容'}
        </Button>
      </header>

      {/* 战斗类型选择 */}
      <section>
        <div className="mb-2 text-[10px] uppercase tracking-[0.2em] text-stone-500">
          战斗类型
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
                  <span className="font-serif text-lg text-bronze-400">{m.label}</span>
                  <span className="text-xs tabular-nums text-stone-500">
                    {m.size} v {m.size}
                  </span>
                </div>
                <p className="mt-1 text-xs text-stone-400">{m.desc}</p>
                {!enough && (
                  <p className="mt-1 text-[10px] text-blood-600">
                    在册 {fighters.length} 人 — 至少需 {m.size}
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
              选择出战阵容
            </span>
            <span className="text-xs tabular-nums text-stone-400">
              {picked.length} / {size}
              {picked.length === size && (
                <span className="ml-2 text-bronze-400">已满</span>
              )}
            </span>
          </div>
          <p className="mb-3 text-sm text-stone-400">
            红方将随机生成 {size} 名 NPC 对手；死亡的斗士会从你的麾下永久消失。
          </p>

          {fighters.length === 0 ? (
            <div className="rounded-md border border-stone-700 bg-stone-800/40 p-12 text-center text-stone-400">
              没有健康的斗士可派出战。先去招募或休养。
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
