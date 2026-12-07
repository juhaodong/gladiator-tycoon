// 工坊里的 3D 战斗试播（#workshop?battle3d=1）：不登录、不连 Firebase，现生成两队、
// 用规则型策略跑一场，按 600ms 一条事件播给 Battle3D。截图和真机看帧率用。
//   &n=1..6 每队人数（默认 3）、&seed= 种子、&speed= 倍速、&portrait=1|0 覆盖横竖屏判断

import { useEffect, useMemo, useState } from 'react'

import { WEAPONS } from '../data/weapons'
import { runBattle } from '../domain/combat'
import { insideArena } from '../domain/combat/shape'
import { generateFighter } from '../domain/fighter/generate'
import { Rng } from '../domain/rng'
import type { BattleEvent } from '../models/Battle'
import { Battle3D, type Battle3DFighter } from '../scene/battle/Battle3D'
import { useGraphicsStore } from '../store/graphics'

const q = new URLSearchParams(location.search)
const N = Math.min(6, Math.max(1, Number(q.get('n') ?? 3)))
const SEED = Number(q.get('seed') ?? 7)
const SPEED = Number(q.get('speed') ?? 1)
/** &stiff=1：关掉动作混合 / 呼吸 / 步伐，和旧版对比用 */
const STIFF = q.get('stiff') === '1'
/** 逐帧截图：脚本设 window.__wsTime（秒），事件进度和动作都按它走 */
const pinned = () => (window as { __wsTime?: number }).__wsTime
const clock = () => pinned() ?? performance.now() / 1000

export function BattleHarness() {
  const quality = useGraphicsStore((s) => s.quality)
  const [run, setRun] = useState<{ events: BattleEvent[]; fighters: Battle3DFighter[] } | null>(
    null,
  )
  const [idx, setIdx] = useState(0)
  // 钉时钟时 idx 可能不变，要另一个计数让轮询继续
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 100)
    return () => window.clearInterval(id)
  }, [])
  const [portrait, setPortrait] = useState(() =>
    q.has('portrait') ? q.get('portrait') === '1' : window.innerHeight > window.innerWidth,
  )
  useEffect(() => {
    const rng = new Rng(SEED)
    const blue = Array.from({ length: N }, () => generateFighter(rng))
    const red = Array.from({ length: N }, () => generateFighter(rng))
    runBattle({ blueRoster: blue, redRoster: red, seed: SEED }).then((out) => {
      const weapon = (id: string) => {
        const f = [...blue, ...red].find((x) => x.id === id)!
        return WEAPONS[f.preferredWeapon].type
      }
      const fighters: Battle3DFighter[] = [
        ...blue.map((f) => ({
          id: f.id,
          side: 'blue' as const,
          weapon: weapon(f.id),
          pos: [0, 0] as const,
          alive: true,
        })),
        ...red.map((f) => ({
          id: f.id,
          side: 'red' as const,
          weapon: weapon(f.id),
          pos: [0, 0] as const,
          alive: true,
        })),
      ]
      // 截图脚本找镜头用（哪条事件是出招、移动）
      ;(window as { __events?: unknown }).__events = out.events
      setRun({ events: out.events, fighters })
    })
  }, [])
  useEffect(() => {
    if (!run || idx >= run.events.length) return
    // 钉时钟时：每 50ms 看一眼时钟，按「时钟 ÷ 每条事件的间隔」算播到哪
    if (pinned() !== undefined) {
      const id = window.setTimeout(
        () => setIdx(Math.min(run.events.length, Math.floor((pinned()! * SPEED) / 0.6))),
        50,
      )
      return () => window.clearTimeout(id)
    }
    const id = window.setTimeout(() => setIdx((i) => i + 1), 600 / SPEED)
    return () => window.clearTimeout(id)
  }, [run, idx, tick])
  useEffect(() => {
    if (q.has('portrait')) return
    const on = () => setPortrait(window.innerHeight > window.innerWidth)
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  const visible = useMemo(() => run?.events.slice(0, idx) ?? [], [run, idx])
  // 位置和死活：把已播到的事件折一遍
  const fighters = useMemo(() => {
    if (!run) return []
    const m = new Map(run.fighters.map((f) => [f.id, { ...f }]))
    for (const e of visible) {
      if (e.type === 'battle-begin')
        for (const p of [...e.bluePositions, ...e.redPositions]) {
          const f = m.get(p.id)
          if (f) f.pos = p.pos
        }
      else if (e.type === 'move') {
        const f = m.get(e.fighterId)
        if (f) f.pos = e.to
      } else if (e.type === 'death') {
        const f = m.get(e.fighterId)
        if (f) f.alive = false
      }
    }
    return [...m.values()]
  }, [run, visible])
  const begin = run?.events.find((e) => e.type === 'battle-begin')
  const w = begin?.type === 'battle-begin' ? begin.width : 20
  const h = begin?.type === 'battle-begin' ? begin.height : 14
  if (!run || !begin) return <div className="h-dvh bg-sand-950" />
  return (
    <div className="h-dvh w-screen bg-sand-950">
      <Battle3D
        fighters={fighters}
        events={visible}
        width={w}
        height={h}
        mood={55}
        quality={quality}
        inside={(x, y) => insideArena(x, y, w, h)}
        portrait={portrait}
        clock={clock}
        fluid={!STIFF}
      />
      <div
        id="harness-idx"
        className="pointer-events-none fixed bottom-1 left-1 text-[10px] text-white/50"
      >
        {idx} / {run.events.length}
      </div>
    </div>
  )
}
