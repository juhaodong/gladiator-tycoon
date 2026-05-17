import { useMemo } from 'react'

import { BattleGrid } from '../components/BattleGrid'
import { BattleLog } from '../components/BattleLog'
import { Button } from '../components/Button'
import { GAME_CONSTANTS } from '../data/constants'
import { useCombatSession, type FighterMark } from '../hooks/useCombatSession'
import type { Fighter } from '../models/Fighter'
import { useSaveStore } from '../store/save'
import { useUIStore } from '../store/ui'

const EMPTY_EVENTS: readonly never[] = []
const EMPTY_FIGHTERS: readonly FighterMark[] = []

export function BattlePage() {
  const battle = useSaveStore((s) => s.battleSession)
  const clearBattle = useSaveStore((s) => s.clearBattle)
  const navigate = useUIStore((s) => s.navigate)

  // 所有 hooks 必须在条件 return 之前
  const initialFighters = useMemo<FighterMark[]>(() => {
    if (!battle) return []
    const blue = battle.replay.blueRoster.map((f) => ({
      id: f.id,
      name: `${f.name}·${f.familyName}`,
      side: 'blue' as const,
      pos: [0, 0] as [number, number],
      hp: hpOf(f),
      maxHp: hpOf(f),
      alive: true,
      surrendered: false,
    }))
    const red = battle.replay.redRoster.map((f) => ({
      id: f.id,
      name: `${f.name}·${f.familyName}`,
      side: 'red' as const,
      pos: [0, 0] as [number, number],
      hp: hpOf(f),
      maxHp: hpOf(f),
      alive: true,
      surrendered: false,
    }))
    return [...blue, ...red]
  }, [battle])

  const events = battle?.events ?? EMPTY_EVENTS
  const session = useCombatSession({
    events,
    initialFighters: battle ? initialFighters : EMPTY_FIGHTERS,
  })
  const nameById = useMemo(() => {
    const m = new Map<string, string>()
    for (const f of initialFighters) m.set(f.id, f.name)
    return m
  }, [initialFighters])

  if (!battle) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-12 text-center text-stone-400">
        没有正在进行的战斗。
        <Button onClick={() => navigate('home')} className="ml-3">
          返回主页
        </Button>
      </div>
    )
  }

  // 从 battle-begin 事件读出 grid 尺寸
  const beginEvt = events.find((e) => e.type === 'battle-begin')
  const w =
    beginEvt && beginEvt.type === 'battle-begin'
      ? beginEvt.width
      : GAME_CONSTANTS.GRID_SIZE_DEFAULT[0]
  const h =
    beginEvt && beginEvt.type === 'battle-begin'
      ? beginEvt.height
      : GAME_CONSTANTS.GRID_SIZE_DEFAULT[1]

  const ended = session.currentIndex >= session.total
  const winner = battle.result.winner

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-6 py-6">
      <header className="flex items-center justify-between">
        <h1 className="font-serif text-2xl text-bronze-400">竞技场</h1>
        <div className="flex items-center gap-2 text-sm">
          <span className="text-stone-400">
            {session.currentIndex} / {session.total}
          </span>
          {session.playing ? (
            <Button variant="secondary" onClick={session.pause}>
              暂停
            </Button>
          ) : (
            <Button variant="secondary" onClick={session.play} disabled={ended}>
              播放
            </Button>
          )}
          <select
            value={session.speed}
            onChange={(e) => session.setSpeed(Number(e.target.value))}
            className="rounded-sm border border-stone-700 bg-stone-800 px-2 py-1 text-stone-200"
          >
            <option value={1}>1×</option>
            <option value={2}>2×</option>
            <option value={4}>4×</option>
            <option value={8}>8×</option>
          </select>
          <Button variant="secondary" onClick={session.skipToEnd}>
            跳到结束
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[auto_1fr]">
        <BattleGrid
          width={w}
          height={h}
          fighters={session.fighters}
          highlight={session.highlight}
        />
        <BattleLog events={session.visibleEvents} nameById={nameById} />
      </div>

      {ended && (
        <div className="rounded-md border border-bronze-600 bg-stone-800 p-4 text-center">
          <h2 className="font-serif text-xl text-bronze-400">
            {winner === 'draw' ? '和局' : winner === 'blue' ? '你赢了！' : '惜败……'}
          </h2>
          <p className="mt-1 text-sm text-stone-400">
            {battle.result.deaths.length} 人阵亡 · {battle.result.injured.length} 人重伤
          </p>
          <div className="mt-3 flex justify-center gap-2">
            <Button
              onClick={() => {
                clearBattle()
                navigate('home')
              }}
            >
              返回主页
            </Button>
            <Button variant="secondary" onClick={session.reset}>
              重看一遍
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function hpOf(f: Fighter): number {
  const con = f.properties[0]
  const wil = f.properties[5]
  const wilCoef = 1 - (20 - wil) / 100
  return Math.round((200 + con * 10) * wilCoef)
}
