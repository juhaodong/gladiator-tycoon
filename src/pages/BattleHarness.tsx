// 工坊里的 3D 战斗试播（#workshop?battle3d=1）：不登录、不连 Firebase，现生成两队、
// 用规则型策略跑一场，交给 Battle3D 按动作时长演。截图和真机看帧率用。
//   &n=1..6 每队人数（默认 3）、&seed= 种子、&speed= 倍速、&portrait=1|0 覆盖横竖屏判断

import { loadoutOf, lookOf } from '../domain/combat/loadout'
import { useEffect, useMemo, useState } from 'react'

import { CompactBattleLog } from '../components/CompactBattleLog'
import { RotatePrompt } from '../components/RotatePrompt'

import { WEAPONS } from '../data/weapons'
import { runBattle } from '../domain/combat'
import { insideArena } from '../domain/combat/shape'
import { generateFighter } from '../domain/fighter/generate'
import { Rng } from '../domain/rng'
import type { BattleEvent } from '../models/Battle'
import { Battle3D, type Battle3DFighter } from '../scene/battle/Battle3D'
import { useI18n } from '../hooks/useI18n'
import { SIDEBAR_SHARE, TICKER_SHARE } from '../lib/orientation'
import { useGraphicsStore } from '../store/graphics'
import { useLocaleStore } from '../store/locale'
import { isLocale } from '../i18n'

const q = new URLSearchParams(location.search)
const N = Math.min(6, Math.max(1, Number(q.get('n') ?? 3)))
const SEED = Number(q.get('seed') ?? 7)
const SPEED = Number(q.get('speed') ?? 1)
/**
 * &ui=1：叠上手机横屏的界面（底部两行字幕 / 点开的纪事侧栏、顶部情绪条），看取景让不让得开；
 * &log=1 一开始就展开侧栏；&prompt=1：竖屏旋转提示
 */
const UI = q.get('ui') === '1'
const PROMPT = q.get('prompt') === '1'
const LOG_OPEN = q.get('log') === '1'
/** &lang=zh|en|de：指定界面语言（不给就和正式页面一样：先看存过的，再看浏览器语言，中文手机默认中文） */
const LANG = q.get('lang')
if (isLocale(LANG)) useLocaleStore.getState().setLocale(LANG)
/** &stiff=1：关掉动作混合 / 呼吸 / 步伐，和旧版对比用 */
const STIFF = q.get('stiff') === '1'
/** &cam=side：设计线程的侧面跟拍镜头样片 */
/** 逐帧截图：脚本设 window.__wsTime（秒），事件进度和动作都按它走 */
const pinned = () => (window as { __wsTime?: number }).__wsTime
const clock = () => pinned() ?? performance.now() / 1000

export function BattleHarness() {
  const quality = useGraphicsStore((s) => s.quality)
  const i18n = useI18n()
  const [logOpen, setLogOpen] = useState(LOG_OPEN)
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
        weapon: (() => {
          const kit = loadoutOf(f.proficiencies, f.preferredWeapon)
          return lookOf(
            WEAPONS[kit.main].name,
            kit.offhand !== undefined && WEAPONS[kit.main].grip !== 'two' ? 1 : undefined,
          )
        })(),
        name: f.name,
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
  // 名字跟着页面语言走（和纪事同一种语言，不中英混排）
  const shown = useMemo(
    () => (run?.fighters ?? []).map((f) => ({ ...f, name: i18n.givenName(f.name ?? f.id) })),
    [run, i18n],
  )
  const actors = useMemo(
    () => new Map(shown.map((f) => [f.id, { name: f.name, side: f.side, maxHp: f.maxHp ?? 100 }])),
    [shown],
  )
  const begin = run?.events.find((e) => e.type === 'battle-begin')
  const w = begin?.type === 'battle-begin' ? begin.width : 20
  const h = begin?.type === 'battle-begin' ? begin.height : 14
  if (!run || !begin) return <div className="h-dvh bg-sand-950" />
  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-sand-950">
      <Battle3D
        fighters={shown}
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
        {...(q.get('clips') === '0' ? { clips: false } : {})}
        reserveRight={UI && !portrait && logOpen ? SIDEBAR_SHARE : 0}
        reserveBottom={UI && !logOpen ? TICKER_SHARE : 0}
        skillLabel={i18n.skill}
      />
      {UI && (
        <>
          <div className="hide-on-impact pointer-events-none fixed inset-x-0 top-0 z-20 h-1 bg-black/40">
            <div className="h-full w-[55%] bg-gradient-to-r from-bronze-600 to-blood-400" />
          </div>
          <CompactBattleLog
            events={run.events.slice(0, idx)}
            actors={actors}
            portrait={portrait}
            open={logOpen}
            onOpen={setLogOpen}
          />
        </>
      )}
      {PROMPT && <RotatePrompt onKeep={() => {}} />}
      <div
        id="harness-idx"
        className="hide-on-impact pointer-events-none fixed bottom-1 left-1 text-[12px] text-white/50"
      >
        {idx} / {run.events.length}
      </div>
    </div>
  )
}
