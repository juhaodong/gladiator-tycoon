// 报名页：为某一场已选定的赛事点将。
// 场次是从主页「今日赛程」或日历点进来的 —— 派几个人由赛事档次说了算，
// 玩家不能自己决定人数（docs/06 §3.2「玩家在报名时指定出战斗士，一旦报名不能更换」）。

import { useState } from 'react'

import { Button } from '../components/Button'
import { FighterCard } from '../components/FighterCard'
import { checkEligibility, deployable } from '../domain/progression'
import { useSaveStore } from '../store/save'
import { useUIStore } from '../store/ui'

export function BattleSetupPage() {
  const save = useSaveStore((s) => s.save)
  const startMatch = useSaveStore((s) => s.startMatch)
  const match = useUIStore((s) => s.selectedMatch)
  const navigate = useUIStore((s) => s.navigate)
  const [picked, setPicked] = useState<string[]>([])
  const [starting, setStarting] = useState(false)

  if (!save) return null

  // 直接刷新到这一页、或场次被清掉时的兜底
  if (!match) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-16 text-center">
        <p className="font-serif text-stone-400">没有选定的赛事。</p>
        <div className="mt-4">
          <Button onClick={() => navigate('home')}>回主页看今日赛程</Button>
        </div>
      </div>
    )
  }

  const size = match.def.squadSize
  const fighters = deployable(save.fighters, save.listings)
  const eligibility = checkEligibility(
    match,
    save.manager,
    save.fighters,
    save.playedMatchIds ?? [],
    save.listings,
  )

  const togglePick = (id: string) => {
    setPicked((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id)
      if (prev.length >= size) return prev // 满员，忽略
      return [...prev, id]
    })
  }

  function onStart() {
    if (!match || picked.length !== size || starting || !eligibility.ok) return
    setStarting(true)
    // 立即跳到 battle 页 — runBattle 在后台跑，events 通过 store 流式更新到 UI
    navigate('battle', { match })
    void startMatch(match, picked)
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
        <h1 className="font-serif text-2xl text-bronze-400">报名 · {match.def.label}</h1>
        <Button onClick={onStart} disabled={picked.length !== size || starting || !eligibility.ok}>
          {starting ? '开战中……' : `开战！（${picked.length}/${size}）`}
        </Button>
      </header>

      {/* 赛事说明 */}
      <section className="rounded-md border border-bronze-600/40 bg-stone-800/50 p-4">
        <div className="flex items-baseline justify-between">
          <span className="font-serif text-lg text-bronze-400">{match.def.label}</span>
          <span className="text-xs tabular-nums text-stone-500">
            {size} v {size} · 第 {match.dayIndex} 日
          </span>
        </div>
        <p className="mt-1 font-serif text-sm text-stone-400">{match.def.blurb}</p>
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-stone-400">
          <span>
            奖金{' '}
            <span className="tabular-nums text-bronze-400">
              {match.def.goldWinMin}–{match.def.goldWinMax} g
            </span>
          </span>
          <span>
            声望 <span className="tabular-nums text-parchment-100">+{match.def.prestigeWin}</span>
          </span>
          <span className="text-blood-600">阵亡即永久失去</span>
        </div>
        {!eligibility.ok && (
          <ul className="mt-3 space-y-0.5 border-t border-stone-700/60 pt-2 text-xs text-blood-600">
            {eligibility.reasons.map((r) => (
              <li key={r}>· {r}</li>
            ))}
          </ul>
        )}
      </section>

      {/* 阵容选择 */}
      <section>
        <div className="mb-2 flex items-baseline justify-between">
          <span className="text-[10px] uppercase tracking-[0.2em] text-stone-500">点将</span>
          <span className="text-xs tabular-nums text-stone-400">
            {picked.length} / {size}
            {picked.length === size && <span className="ml-2 text-bronze-400">已满</span>}
          </span>
        </div>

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
                  <FighterCard fighter={f} onClick={isFull ? undefined : () => togglePick(f.id)} />
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
