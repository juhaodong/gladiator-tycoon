// 战斗回放 hook：从初始状态 + events[] 按节奏推进，给 UI 用。
// 维护扩展的 FighterMark（含 combo / weapon / stun / skip）与当前 active fighter，
// 供 BattlePage 渲染信息密集的双方状态栏。

import { useEffect, useMemo, useState } from 'react'

import type { ProficiencyIndex } from '../data/proficiencies'
import type { RareType } from '../data/rares'
import type { Portrait } from '../domain/avatar/portrait'
import type { Gender } from '../models/Fighter'
import type { Modifier } from '../domain/combat/types'
import type { BattleEvent, Pos } from '../models/Battle'

export interface FighterMark {
  id: string
  name: string
  side: 'blue' | 'red'
  cultureName: string
  rare: RareType
  /** 头像描述 —— 战斗中不变，从 Fighter 派生一次 */
  portrait: Portrait
  /** 3D 立绘选男 / 女底模用 */
  gender?: Gender
  pos: Pos
  hp: number
  maxHp: number
  st: number
  maxSt: number
  combo: number
  weaponName: string
  stun: boolean
  skip: boolean
  /** 身上挂着的属性增减 —— UI 要能回答「他为什么这么强」。类型直接复用 domain 的，别另抄一份。 */
  modifiers: readonly Modifier[]
  alive: boolean
  surrendered: boolean

  // 静态档案 —— 战斗中通常不变，weaponName 切武器时也只换主武器名
  properties: readonly number[] // 6 项
  proficiencies: readonly number[] // 7 项
  preferredWeapon: ProficiencyIndex
  skills: readonly string[]
  giftedSkills: readonly string[] // 来自文化的赠送技能（高亮用）
  secondWeaponName?: string
  secondWeaponProf?: number
  mainWeaponProf: number

  // 主武器消耗 —— 战斗中会变化
  mainWeaponAmmo?: number // 远程弹药（当前值）
  mainWeaponShieldHp?: number // 盾耐久（当前值）
}

export interface CombatSession {
  currentIndex: number
  total: number
  playing: boolean
  speed: number
  fighters: FighterMark[]
  visibleEvents: BattleEvent[]
  highlight?: { from: Pos; to: Pos }
  activeFighterId?: string
  round: number
  turn: number
  play(): void
  pause(): void
  setSpeed(s: number): void
  skipToEnd(): void
  reset(): void
  /** 外部驱动时（3D 画面按动作时长揭晓）：画面演到第几条就报到这里 */
  seek(n: number): void
}

interface ReplayState {
  fighters: FighterMark[]
  activeFighterId?: string
  round: number
  turn: number
  highlight?: { from: Pos; to: Pos }
}

function update(state: FighterMark[], id: string, patch: Partial<FighterMark>): FighterMark[] {
  return state.map((f) => (f.id === id ? { ...f, ...patch } : f))
}

function applyEvent(prev: ReplayState, e: BattleEvent): ReplayState {
  switch (e.type) {
    case 'battle-begin': {
      const placed = prev.fighters.map((f) => {
        const b = e.bluePositions.find((p) => p.id === f.id)
        const r = e.redPositions.find((p) => p.id === f.id)
        if (b) return { ...f, pos: b.pos }
        if (r) return { ...f, pos: r.pos }
        return f
      })
      return { ...prev, fighters: placed }
    }
    case 'round-begin':
      // 回合切换时给限时增减减一，归零的清掉 —— 与 engine 的 tickModifiers 同步
      return {
        ...prev,
        round: e.round,
        fighters: prev.fighters.map((f) =>
          f.modifiers.length === 0
            ? f
            : {
                ...f,
                modifiers: f.modifiers
                  .map((m) =>
                    m.roundsLeft === undefined ? m : { ...m, roundsLeft: m.roundsLeft - 1 },
                  )
                  .filter((m) => m.roundsLeft === undefined || m.roundsLeft > 0),
              },
        ),
      }

    case 'skill-trigger': {
      // 技能挂上来的属性增减。事件流是回放的唯一真相 ——
      // 界面上的实时属性就是靠累加这些算出来的。
      if (!e.modifier) return prev
      const { target, ...m } = e.modifier
      return {
        ...prev,
        fighters: prev.fighters.map((f) =>
          f.id === target ? { ...f, modifiers: [...f.modifiers, m] } : f,
        ),
      }
    }
    case 'turn-begin':
      return {
        ...prev,
        activeFighterId: e.fighterId,
        round: e.round,
        turn: e.turn,
        highlight: undefined,
      }
    case 'move':
      return { ...prev, fighters: update(prev.fighters, e.fighterId, { pos: e.to }) }
    case 'damage': {
      let fs = update(prev.fighters, e.targetId, { hp: Math.max(0, e.remainingHp) })
      const attacker = fs.find((x) => x.id === e.attackerId)
      if (attacker) fs = update(fs, e.attackerId, { combo: attacker.combo + 1 })
      return { ...prev, fighters: fs }
    }
    case 'attack-attempt': {
      const at = prev.fighters.find((f) => f.id === e.attackerId)
      const tg = prev.fighters.find((f) => f.id === e.targetId)
      if (at && tg) return { ...prev, highlight: { from: at.pos, to: tg.pos } }
      return prev
    }
    case 'attack-miss':
    case 'dodge':
    case 'parry':
      return { ...prev, fighters: update(prev.fighters, e.attackerId, { combo: 0 }) }
    case 'block': {
      const at = prev.fighters.find((x) => x.id === e.attackerId)
      if (!at) return prev
      return { ...prev, fighters: update(prev.fighters, e.attackerId, { combo: at.combo + 1 }) }
    }
    case 'state-change':
      switch (e.change) {
        case 'stun':
          return { ...prev, fighters: update(prev.fighters, e.fighterId, { stun: true }) }
        case 'unstun':
          return { ...prev, fighters: update(prev.fighters, e.fighterId, { stun: false }) }
        case 'skip':
          return { ...prev, fighters: update(prev.fighters, e.fighterId, { skip: true }) }
        case 'unskip':
          return { ...prev, fighters: update(prev.fighters, e.fighterId, { skip: false }) }
        default:
          return prev
      }
    case 'weapon-switch':
      return {
        ...prev,
        fighters: update(prev.fighters, e.fighterId, {
          weaponName: e.toWeapon,
          mainWeaponAmmo: e.ammo,
          mainWeaponShieldHp: e.shieldHp,
        }),
      }
    case 'weapon-state': {
      const patch: Partial<FighterMark> = {}
      if (e.ammo !== undefined) patch.mainWeaponAmmo = e.ammo
      if (e.shieldHp !== undefined) patch.mainWeaponShieldHp = e.shieldHp
      return { ...prev, fighters: update(prev.fighters, e.fighterId, patch) }
    }
    case 'stamina-update':
      return {
        ...prev,
        fighters: update(prev.fighters, e.fighterId, { st: e.current, maxSt: e.max }),
      }
    case 'death':
      return { ...prev, fighters: update(prev.fighters, e.fighterId, { alive: false }) }
    case 'surrender':
      return { ...prev, fighters: update(prev.fighters, e.fighterId, { surrendered: true }) }
    default:
      return prev
  }
}

interface UseCombatSessionInput {
  events: readonly BattleEvent[]
  initialFighters: readonly FighterMark[]
  /** 单条事件之间的最小毫秒间隔（1× = 600ms 让 AVG 演出和 roll 详情看得清）；倍率缩短 */
  baseTickMs?: number
  /** 进度由外部推（3D 画面）：自己的定时器停掉，靠 seek() 前进 */
  external?: boolean
}

// 调用方应通过 React 的 key={replay.id} 保证不同战斗用独立 hook 实例。
export function useCombatSession(input: UseCombatSessionInput): CombatSession {
  const baseTick = input.baseTickMs ?? 600
  const [currentIndex, setCurrentIndex] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [speed, setSpeed] = useState(1)

  const external = input.external ?? false
  useEffect(() => {
    if (!playing || external) return
    if (currentIndex >= input.events.length) return
    const id = window.setTimeout(
      () => {
        setCurrentIndex((i) => Math.min(i + 1, input.events.length))
      },
      Math.max(30, baseTick / speed),
    )
    return () => window.clearTimeout(id)
  }, [playing, external, currentIndex, speed, baseTick, input.events.length])

  const { fighters, highlight, visibleEvents, activeFighterId, round, turn } = useMemo(() => {
    let state: ReplayState = {
      fighters: input.initialFighters.slice(),
      activeFighterId: undefined,
      round: 0,
      turn: 0,
      highlight: undefined,
    }
    const vis: BattleEvent[] = []
    for (let i = 0; i < currentIndex; i++) {
      const e = input.events[i]
      state = applyEvent(state, e)
      vis.push(e)
    }
    return {
      fighters: state.fighters,
      highlight: state.highlight,
      visibleEvents: vis,
      activeFighterId: state.activeFighterId,
      round: state.round,
      turn: state.turn,
    }
  }, [currentIndex, input.events, input.initialFighters])

  return {
    currentIndex,
    total: input.events.length,
    playing,
    speed,
    fighters,
    visibleEvents,
    highlight,
    activeFighterId,
    round,
    turn,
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
    seek: (n: number) => {
      setCurrentIndex(Math.max(0, Math.min(n, input.events.length)))
    },
  }
}
