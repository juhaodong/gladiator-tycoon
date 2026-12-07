// 工坊里的 3D 战斗试播（#workshop?battle3d=1）：不登录、不连 Firebase，现生成两队、
// 用规则型策略跑一场，交给 Battle3D 按动作时长演。截图和真机看帧率用。
//   &n=1..6 每队人数（默认 3）、&seed= 种子、&speed= 倍速、&portrait=1|0 覆盖横竖屏判断

import { useEffect, useState } from 'react'

import { WEAPONS } from '../data/weapons'
import { runBattle } from '../domain/combat'
import { insideArena } from '../domain/combat/shape'
import { generateFighter } from '../domain/fighter/generate'
import { Rng } from '../domain/rng'
import type { BattleEvent } from '../models/Battle'
import { Battle3D, type Battle3DFighter } from '../scene/battle/Battle3D'
import { Battle3D2 } from '../scene/battle2/Battle3D2'
import { useGraphicsStore } from '../store/graphics'

const q = new URLSearchParams(location.search)
const N = Math.min(6, Math.max(1, Number(q.get('n') ?? 3)))
const SEED = Number(q.get('seed') ?? 7)
const SPEED = Number(q.get('speed') ?? 1)
/** &stiff=1：关掉动作混合 / 呼吸 / 步伐，和旧版对比用 */
const STIFF = q.get('stiff') === '1'
/** &cam=side：设计线程的侧面跟拍镜头样片 */
const View = q.get('cam') === 'side' ? Battle3D2 : Battle3D
/** 逐帧截图：脚本设 window.__wsTime（秒），事件进度和动作都按它走 */
const pinned = () => (window as { __wsTime?: number }).__wsTime
const clock = () => pinned() ?? performance.now() / 1000

export function BattleHarness() {
  const quality = useGraphicsStore((s) => s.quality)
  const [run, setRun] = useState<{ events: BattleEvent[]; fighters: Battle3DFighter[] } | null>(
    null,
  )
  // 进度由画面推（一次演一件事），这里只记着、显示在角上
  const [idx, setIdx] = useState(0)
  const [portrait, setPortrait] = useState(() =>
    q.has('portrait') ? q.get('portrait') === '1' : window.innerHeight > window.innerWidth,
  )
  useEffect(() => {
    const rng = new Rng(SEED)
    const blue = Array.from({ length: N }, () => generateFighter(rng))
    const red = Array.from({ length: N }, () => generateFighter(rng))
    runBattle({ blueRoster: blue, redRoster: red, seed: SEED }).then((out) => {
      const fighters: Battle3DFighter[] = [
        ...blue.map((f) => ({ f, side: 'blue' as const })),
        ...red.map((f) => ({ f, side: 'red' as const })),
      ].map(({ f, side }) => ({
        id: f.id,
        side,
        weapon: WEAPONS[f.preferredWeapon].type,
        name: f.name.split(/[·\s]/)[0],
        maxHp: out.finalStates.find((x) => x.id === f.id)?.maxHp,
      }))
      // 截图脚本找镜头用（哪条事件是出招、移动）
      ;(window as { __events?: unknown }).__events = out.events
      setRun({ events: out.events, fighters })
    })
  }, [])
  useEffect(() => {
    if (q.has('portrait')) return
    const on = () => setPortrait(window.innerHeight > window.innerWidth)
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  const begin = run?.events.find((e) => e.type === 'battle-begin')
  const w = begin?.type === 'battle-begin' ? begin.width : 20
  const h = begin?.type === 'battle-begin' ? begin.height : 14
  if (!run || !begin) return <div className="h-dvh bg-sand-950" />
  return (
    <div className="h-dvh w-screen bg-sand-950">
      <View
        fighters={run.fighters}
        events={run.events}
        index={idx}
        onIndex={setIdx}
        playing
        speed={SPEED}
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
