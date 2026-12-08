// 把回放中的事件流变成声音。
//
// 只认**已播放到**的事件（session.visibleEvents），所以声音和画面、纪事永远同一拍。
// 三条规矩：
//   1. 一次涌入太多事件（跳到结束、拖进度）就不放一次性音效 —— 否则是一堆爆音
//   2. 同一 tick 里只挑最响的那一个放，不叠十层
//   3. 离开战斗页把音频上下文关掉，别让人声跟着玩家回主页

import { useEffect, useRef } from 'react'

import { CrowdBed, play, type Cue } from '../audio/arena'
import { shutdown } from '../audio/synth'
import type { ReactionKind } from '../data/audience'
import type { BattleEvent } from '../models/Battle'
import type { FighterMark } from './useCombatSession'

/** 一次性音效的优先级：同一批事件里只放分数最高的那个。 */
const PRIORITY: Record<Cue, number> = {
  death: 100,
  gong: 95,
  horn: 90,
  roar: 80,
  hit: 70,
  skill: 65,
  stun: 60,
  block: 50,
  parry: 52,
  boo: 45,
  clash: 40,
  cheer: 35,
  dodge: 20,
  swing: 10,
}

const CROWD_CUE: Partial<Record<ReactionKind, Cue>> = {
  roar: 'roar',
  chant: 'roar',
  cheer: 'cheer',
  gasp: 'cheer',
  boo: 'boo',
  mercy: 'boo',
  // hush 没有声音 —— 冷场就是没人吭声
}

interface Input {
  /** 已播放到的事件（session.visibleEvents） */
  visibleEvents: readonly BattleEvent[]
  /** 当前场上状态，用来把伤害换算成"这一下有多重" */
  fighters: readonly FighterMark[]
  /** 当前看台情绪 0-100 */
  mood: number
  /** 事件下标 → 看台这一下喊了什么 */
  crowdByIndex: ReadonlyMap<number, { kind: ReactionKind }>
  enabled: boolean
}

export function useArenaAudio({ visibleEvents, fighters, mood, crowdByIndex, enabled }: Input) {
  const seenRef = useRef(0)
  const bedRef = useRef<CrowdBed | null>(null)
  const fightersRef = useRef(fighters)
  useEffect(() => {
    fightersRef.current = fighters
  }, [fighters])

  // 看台底噪：进战斗页起、离开时停
  useEffect(() => {
    if (!enabled) return
    const bed = new CrowdBed()
    bed.start()
    bedRef.current = bed
    return () => {
      bed.stop()
      bedRef.current = null
      shutdown()
    }
  }, [enabled])

  useEffect(() => {
    bedRef.current?.setMood(mood)
  }, [mood])

  useEffect(() => {
    if (!enabled) {
      seenRef.current = visibleEvents.length
      return
    }
    // 回放被重置 → 从头开始记
    if (visibleEvents.length < seenRef.current) {
      seenRef.current = visibleEvents.length
      return
    }
    const fresh = visibleEvents.length - seenRef.current
    const from = seenRef.current
    seenRef.current = visibleEvents.length

    // 跳到结束 / 拖进度：一次涌进来一大批，放出来就是爆音墙
    if (fresh === 0 || fresh > 4) return

    // 同一批事件里只放最响的那个，不叠十层
    let bestCue: Cue | null = null
    let bestPower = 0.5
    const bid = (cue: Cue, power = 0.5) => {
      if (bestCue === null || PRIORITY[cue] > PRIORITY[bestCue]) {
        bestCue = cue
        bestPower = power
      }
    }

    for (let i = from; i < visibleEvents.length; i++) {
      const e = visibleEvents[i]
      switch (e.type) {
        case 'battle-begin':
          bid('horn')
          break
        case 'battle-end':
          bid('gong')
          break
        case 'attack-attempt':
          bid('swing')
          break
        case 'damage': {
          const t = fightersRef.current.find((f) => f.id === e.targetId)
          const power = t && t.maxHp > 0 ? Math.min(1, e.amount / (t.maxHp * 0.25)) : 0.5
          bid('hit', power)
          break
        }
        case 'attack-miss':
          bid('clash')
          break
        case 'block':
          bid('block')
          break
        case 'parry':
          bid('parry')
          break
        case 'dodge':
          bid('dodge')
          break
        case 'skill-trigger':
          bid('skill')
          break
        case 'state-change':
          if (e.change === 'stun') bid('stun')
          break
        case 'death':
          bid('death')
          break
        default:
          break
      }
      // 看台在这条事件上喊了什么
      const reaction = crowdByIndex.get(i)
      const cue = reaction && CROWD_CUE[reaction.kind]
      if (cue) bid(cue, mood / 100)
    }

    if (bestCue) play(bestCue, bestPower)
    // mood / crowdByIndex 只作为读取源，不该重跑这个副作用 —— 它按事件推进
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleEvents, enabled])
}
