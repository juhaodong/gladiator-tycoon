// 战斗回放 hook：从初始状态 + events[] 按节奏推进，给 UI 用。
// 当前实现走"事件回放"模式：节奏与速度由本 hook 控制，引擎已跑完。

import { useEffect, useMemo, useState } from 'react'

import type { BattleEvent, Pos } from '../models/Battle'

export interface FighterMark {
  id: string
  name: string
  side: 'blue' | 'red'
  pos: Pos
  hp: number
  maxHp: number
  alive: boolean
  surrendered: boolean
}

export interface CombatSession {
  currentIndex: number
  total: number
  playing: boolean
  speed: number
  fighters: FighterMark[]
  visibleEvents: BattleEvent[]
  highlight?: { from: Pos; to: Pos }
  play(): void
  pause(): void
  setSpeed(s: number): void
  skipToEnd(): void
  reset(): void
}

function applyEvent(state: FighterMark[], e: BattleEvent): FighterMark[] {
  switch (e.type) {
    case 'battle-begin':
      return state.map((f) => {
        const b = e.bluePositions.find((p) => p.id === f.id)
        const r = e.redPositions.find((p) => p.id === f.id)
        if (b) return { ...f, pos: b.pos }
        if (r) return { ...f, pos: r.pos }
        return f
      })
    case 'move':
      return state.map((f) => (f.id === e.fighterId ? { ...f, pos: e.to } : f))
    case 'damage':
      return state.map((f) =>
        f.id === e.targetId ? { ...f, hp: Math.max(0, e.remainingHp) } : f,
      )
    case 'death':
      return state.map((f) => (f.id === e.fighterId ? { ...f, alive: false } : f))
    case 'surrender':
      return state.map((f) => (f.id === e.fighterId ? { ...f, surrendered: true } : f))
    default:
      return state
  }
}

interface UseCombatSessionInput {
  events: readonly BattleEvent[]
  initialFighters: readonly FighterMark[]
  /** 单条事件之间的最小毫秒间隔（1× = 200ms）；速度通过倍率缩短 */
  baseTickMs?: number
}

// 调用方应当通过 React 的 key={replay.id} 保证不同战斗使用独立的 hook 实例 ——
// 这样 events / initialFighters 在一个 mount 周期内不变，无需 ref。
export function useCombatSession(input: UseCombatSessionInput): CombatSession {
  const baseTick = input.baseTickMs ?? 250
  const [currentIndex, setCurrentIndex] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [speed, setSpeed] = useState(1)

  useEffect(() => {
    if (!playing) return
    if (currentIndex >= input.events.length) return
    const id = window.setTimeout(() => {
      // 用回调形式避免依赖陈旧的 currentIndex
      setCurrentIndex((i) => Math.min(i + 1, input.events.length))
    }, Math.max(30, baseTick / speed))
    return () => window.clearTimeout(id)
  }, [playing, currentIndex, speed, baseTick, input.events.length])

  const { fighters, highlight, visibleEvents } = useMemo(() => {
    let state: FighterMark[] = input.initialFighters.slice()
    let hl: { from: Pos; to: Pos } | undefined
    const vis: BattleEvent[] = []
    for (let i = 0; i < currentIndex; i++) {
      const e = input.events[i]
      state = applyEvent(state, e)
      vis.push(e)
      if (e.type === 'attack-attempt') {
        const at = state.find((f) => f.id === e.attackerId)
        const tg = state.find((f) => f.id === e.targetId)
        if (at && tg) hl = { from: at.pos, to: tg.pos }
      }
      if (e.type === 'turn-begin') hl = undefined
    }
    return { fighters: state, highlight: hl, visibleEvents: vis }
  }, [currentIndex, input.events, input.initialFighters])

  return {
    currentIndex,
    total: input.events.length,
    playing,
    speed,
    fighters,
    visibleEvents,
    highlight,
    play: () => setPlaying(true),
    pause: () => setPlaying(false),
    setSpeed,
    skipToEnd: () => {
      setCurrentIndex(input.events.length)
      setPlaying(false)
    },
    reset: () => {
      setCurrentIndex(0)
      setPlaying(true)
    },
  }
}
