import { useMemo } from 'react'

import { BattleGrid } from '../components/BattleGrid'
import { BattleLog } from '../components/BattleLog'
import { Button } from '../components/Button'
import { FighterStatusCard } from '../components/FighterStatusCard'
import { GAME_CONSTANTS } from '../data/constants'
import { WEAPONS } from '../data/weapons'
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
    const blue = battle.replay.blueRoster.map((f) => initialMark(f, 'blue'))
    const red = battle.replay.redRoster.map((f) => initialMark(f, 'red'))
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

  const beginEvt = events.find((e) => e.type === 'battle-begin')
  const w =
    beginEvt && beginEvt.type === 'battle-begin'
      ? beginEvt.width
      : GAME_CONSTANTS.GRID_SIZE_DEFAULT[0]
  const h =
    beginEvt && beginEvt.type === 'battle-begin'
      ? beginEvt.height
      : GAME_CONSTANTS.GRID_SIZE_DEFAULT[1]
  const roundLimit = GAME_CONSTANTS.ROUND_LIMIT_DAILY

  const ended = session.currentIndex >= session.total
  const winner = battle.result.winner
  const mvpName = battle.result.mvpId ? nameById.get(battle.result.mvpId) : undefined

  const blueFighters = session.fighters.filter((f) => f.side === 'blue')
  const redFighters = session.fighters.filter((f) => f.side === 'red')

  return (
    <div className="mx-auto max-w-7xl space-y-3 px-6 py-5">
      <header className="flex items-center justify-between">
        <h1 className="font-serif text-2xl text-bronze-400">竞技场</h1>
        <div className="flex items-center gap-2 text-sm">
          <span className="text-stone-400 tabular-nums">
            事件 {session.currentIndex} / {session.total}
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
            <option value={16}>16×</option>
          </select>
          <Button variant="secondary" onClick={session.skipToEnd}>
            跳到结束
          </Button>
        </div>
      </header>

      <div className="flex items-baseline justify-between rounded-md border border-stone-700 bg-stone-800/40 px-4 py-2 font-mono text-sm">
        <div className="flex items-center gap-4">
          <span className="text-bronze-400">
            第 <span className="text-lg font-semibold">{session.round || 1}</span>
            <span className="text-stone-500"> / {roundLimit} </span>回合
          </span>
          <span className="text-stone-500">·</span>
          <span className="text-stone-300">Turn {session.turn}</span>
        </div>
        <div className="text-xs text-stone-500">
          B = 蓝方 · R = 红方 · ☠ = 阵亡 · 🏳 = 投降 · 金边 = 行动中
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="space-y-2">
          {blueFighters.map((f) => (
            <FighterStatusCard
              key={f.id}
              fighter={f}
              active={f.id === session.activeFighterId}
            />
          ))}
        </div>
        <div className="space-y-2">
          {redFighters.map((f) => (
            <FighterStatusCard
              key={f.id}
              fighter={f}
              active={f.id === session.activeFighterId}
            />
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[auto_1fr]">
        <BattleGrid
          width={w}
          height={h}
          fighters={session.fighters}
          highlight={session.highlight}
          activeFighterId={session.activeFighterId}
        />
        <BattleLog events={session.visibleEvents} nameById={nameById} />
      </div>

      {ended && (
        <div className="rounded-md border border-bronze-600 bg-stone-800 p-4">
          <h2 className="text-center font-serif text-2xl text-bronze-400">
            {winner === 'draw' ? '和局' : winner === 'blue' ? '你赢了！' : '惜败……'}
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-3 text-center text-sm sm:grid-cols-4">
            <Stat label="总回合" value={session.round || 1} />
            <Stat label="总 turn" value={battle.result.totalTurns} />
            <Stat label="阵亡" value={battle.result.deaths.length} highlight={battle.result.deaths.length > 0} />
            <Stat label="重伤" value={battle.result.injured.length} />
          </div>
          {mvpName && (
            <p className="mt-3 text-center text-sm text-bronze-400">
              MVP：{mvpName}
            </p>
          )}
          <div className="mt-4 flex justify-center gap-2">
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

function Stat({
  label,
  value,
  highlight,
}: {
  label: string
  value: string | number
  highlight?: boolean
}) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-stone-500">{label}</div>
      <div
        className={`font-serif text-xl tabular-nums ${
          highlight ? 'text-blood-600' : 'text-stone-100'
        }`}
      >
        {value}
      </div>
    </div>
  )
}

function hpOf(f: Fighter): number {
  const con = f.properties[0]
  const wil = f.properties[5]
  const wilCoef = 1 - (20 - wil) / 100
  return Math.round((200 + con * 10) * wilCoef)
}

function initialMark(f: Fighter, side: 'blue' | 'red'): FighterMark {
  return {
    id: f.id,
    name: `${f.name}·${f.familyName}`,
    side,
    cultureName: f.cultureName,
    rare: f.rare,
    pos: [0, 0],
    hp: hpOf(f),
    maxHp: hpOf(f),
    combo: 0,
    weaponName: WEAPONS[f.preferredWeapon].name,
    stun: false,
    skip: false,
    alive: true,
    surrendered: false,
  }
}
