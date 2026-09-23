import { useMemo, useState } from 'react'

import { BattleEndModal } from '../components/BattleEndModal'
import { BattleGrid } from '../components/BattleGrid'
import { BattleLog } from '../components/BattleLog'
import { Button } from '../components/Button'
import type { Floater } from '../components/DamageFloater'
import { FighterStatusCard } from '../components/FighterStatusCard'
import { ThoughtBubble } from '../components/ThoughtBubble'
import { GAME_CONSTANTS } from '../data/constants'
import { getCulture } from '../data/cultures'
import type { ProficiencyIndex } from '../data/proficiencies'
import { WEAPONS } from '../data/weapons'
import { useCombatSession, type FighterMark } from '../hooks/useCombatSession'
import { useI18n } from '../hooks/useI18n'
import type { Fighter } from '../models/Fighter'
import { useSaveStore } from '../store/save'
import { useUIStore } from '../store/ui'

const EMPTY_EVENTS: readonly never[] = []
const EMPTY_FIGHTERS: readonly FighterMark[] = []

export function BattlePage() {
  const battle = useSaveStore((s) => s.battleSession)
  const clearBattle = useSaveStore((s) => s.clearBattle)
  const navigate = useUIStore((s) => s.navigate)

  const [endModalDismissed, setEndModalDismissed] = useState(false)
  const [blueExpandedId, setBlueExpandedId] = useState<string | null>(null)
  const [redExpandedId, setRedExpandedId] = useState<string | null>(null)
  const i18n = useI18n()
  const { t } = i18n

  const initialFighters = useMemo<FighterMark[]>(() => {
    if (!battle) return []
    // 战斗运行中 battle.blueRoster / redRoster 已经存在；结束后 replay.* 也能取
    const blueRoster = battle.blueRoster ?? battle.replay?.blueRoster ?? []
    const redRoster = battle.redRoster ?? battle.replay?.redRoster ?? []
    const blue = blueRoster.map((f) => initialMark(f, 'blue', i18n.fullName(f)))
    const red = redRoster.map((f) => initialMark(f, 'red', i18n.fullName(f)))
    return [...blue, ...red]
  }, [battle, i18n])

  const initialRedIds = useMemo(
    () => new Set(initialFighters.filter((f) => f.side === 'red').map((f) => f.id)),
    [initialFighters],
  )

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

  // 最近一个 action-announce 用作 AVG 思考气泡
  const latestAnnounce = useMemo(() => {
    const idx = session.visibleEvents.findLastIndex((e) => e.type === 'action-announce')
    if (idx < 0) return undefined
    const e = session.visibleEvents[idx]
    return e.type === 'action-announce' ? { index: idx, event: e } : undefined
  }, [session.visibleEvents])

  // 红方最近一句话 —— 战斗结束弹窗会把它当 NPC 的绝唱
  const enemyLastLine = useMemo(() => {
    const idx = session.visibleEvents.findLastIndex(
      (e) => e.type === 'action-announce' && initialRedIds.has(e.fighterId) && !!e.reasoning,
    )
    if (idx < 0) return undefined
    const e = session.visibleEvents[idx]
    if (e.type !== 'action-announce' || !e.reasoning) return undefined
    return { reasoning: e.reasoning, fighterId: e.fighterId }
  }, [session.visibleEvents, initialRedIds])

  // 浮字 + 战场抖动 —— 全部从 currentIndex 派生：每个新 event 触发一个浮字，
  // CSS animation 1.4s 后自然 fade 到 opacity:0。下个 event 到来时 React 用
  // floater.id 的新值 unmount 旧浮字、mount 新的。无需 effect 维护数组。
  const currentFloater = useMemo<Floater | null>(() => {
    if (session.currentIndex <= 0) return null
    const last = session.visibleEvents[session.currentIndex - 1]
    if (!last) return null
    const findPos = (id: string) => session.fighters.find((f) => f.id === id)?.pos
    const key = `f_${session.currentIndex}`
    switch (last.type) {
      case 'damage': {
        const pos = findPos(last.targetId)
        return pos ? { id: key, pos, text: `−${Math.round(last.amount)}`, kind: 'damage' } : null
      }
      case 'attack-miss': {
        const pos = findPos(last.targetId)
        return pos ? { id: key, pos, text: t('battle.floater.miss'), kind: 'miss' } : null
      }
      case 'dodge': {
        const pos = findPos(last.targetId)
        return pos ? { id: key, pos, text: t('battle.floater.dodge'), kind: 'dodge' } : null
      }
      case 'block': {
        const pos = findPos(last.targetId)
        return pos ? { id: key, pos, text: t('battle.floater.block'), kind: 'block' } : null
      }
      case 'skill-trigger': {
        const pos = findPos(last.fighterId)
        return pos ? { id: key, pos, text: `✦ ${i18n.skill(last.skillName)}`, kind: 'skill' } : null
      }
      default:
        return null
    }
  }, [session.currentIndex, session.visibleEvents, session.fighters, i18n, t])

  // shakeKey 在重击 / 死亡时变化，触发 BattleGrid 重 mount + CSS shake 动画。
  const shakeKey = useMemo(() => {
    if (session.currentIndex <= 0) return 0
    const last = session.visibleEvents[session.currentIndex - 1]
    if (!last) return 0
    if (last.type === 'damage' && last.amount > 20) return session.currentIndex
    if (last.type === 'death') return session.currentIndex
    return 0
  }, [session.currentIndex, session.visibleEvents])

  if (!battle) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-12 text-center text-stone-400">
        {t('battle.noBattle')}
        <Button onClick={() => navigate('home')} className="ml-3">
          {t('common.backHome')}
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

  const result = battle.result
  // 战斗结束 = events 不再增长（!battle.running）+ replay 已经追到末尾
  const ended = !battle.running && !!result && session.currentIndex >= session.total
  const winner = result?.winner
  const mvpName = result?.mvpId ? nameById.get(result.mvpId) : undefined

  const blueFighters = session.fighters.filter((f) => f.side === 'blue')
  const redFighters = session.fighters.filter((f) => f.side === 'red')

  // 各方默认展开第一个；玩家点别人切过去，互斥单选
  const blueExpanded = blueExpandedId ?? blueFighters[0]?.id ?? null
  const redExpanded = redExpandedId ?? redFighters[0]?.id ?? null

  const announceFighter = latestAnnounce
    ? session.fighters.find((f) => f.id === latestAnnounce.event.fighterId)
    : undefined

  return (
    <div className="mx-auto max-w-[1600px] space-y-3 px-4 py-4">
      {/* 顶部：标题 + 回合指示 + 控制条 */}
      <header className="flex items-center justify-between gap-4 rounded-md border border-stone-700 bg-stone-800/40 px-4 py-2">
        <div className="flex items-baseline gap-4">
          <h1 className="font-serif text-xl text-bronze-400">{t('battle.arena')}</h1>
          <div className="flex items-baseline gap-2 font-mono text-sm">
            <span className="text-bronze-400">
              {i18n.rich('battle.round', {
                n: <span className="text-lg font-semibold">{session.round || 1}</span>,
              })}
              <span className="text-stone-500"> / {roundLimit}</span>
            </span>
            <span className="text-stone-600">·</span>
            <span className="text-stone-300">Turn {session.turn}</span>
          </div>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <span className="flex items-center gap-1.5 text-stone-400 tabular-nums">
            {battle.running && (
              <span
                className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-bronze-400"
                title={t('battle.llmThinking')}
              />
            )}
            {session.currentIndex} / {session.total}
            {battle.running && (
              <span className="text-[10px] text-bronze-400/80">{t('battle.live')}</span>
            )}
          </span>
          {session.playing ? (
            <Button variant="secondary" onClick={session.pause}>
              {t('battle.pause')}
            </Button>
          ) : (
            <Button variant="secondary" onClick={session.play} disabled={ended}>
              {t('battle.play')}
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
            {t('battle.skipToEnd')}
          </Button>
        </div>
      </header>

      {/* 三栏主区 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_minmax(0,1fr)_320px]">
        {/* 左：蓝方面板 */}
        <aside className="space-y-3">
          <SidePanelTitle side="blue" count={blueFighters.length} />
          {blueFighters.map((f) => (
            <FighterStatusCard
              key={f.id}
              fighter={f}
              active={f.id === session.activeFighterId}
              expanded={f.id === blueExpanded}
              onToggle={() => setBlueExpandedId(f.id)}
            />
          ))}
        </aside>

        {/* 中：战场 + 思考 + 日志 */}
        <main className="flex min-w-0 flex-col items-stretch gap-3">
          <div className="flex justify-center">
            <BattleGrid
              width={w}
              height={h}
              fighters={session.fighters}
              highlight={session.highlight}
              activeFighterId={session.activeFighterId}
              floaters={currentFloater ? [currentFloater] : []}
              shakeKey={shakeKey}
            />
          </div>

          {/* 思考独白 + 滚动日志合并在一个面板里 */}
          <div className="overflow-hidden rounded-md border border-stone-700 bg-stone-950 shadow-md shadow-black/30">
            <div className="min-h-[110px] border-b border-stone-800 bg-stone-900/40 px-3 py-3">
              {announceFighter && latestAnnounce ? (
                <ThoughtBubble
                  key={latestAnnounce.index}
                  fighterName={announceFighter.name}
                  cultureName={announceFighter.cultureName}
                  side={announceFighter.side}
                  weaponName={announceFighter.weaponName}
                  action={latestAnnounce.event.action}
                  reasoning={
                    latestAnnounce.event.reasoning && i18n.reasoning(latestAnnounce.event.reasoning)
                  }
                  bare
                />
              ) : (
                <div className="py-3 text-center font-serif text-sm text-stone-600">
                  {t('battle.waiting')}
                </div>
              )}
            </div>
            <BattleLog
              events={session.visibleEvents}
              nameById={nameById}
              bare
              heightClass="h-[420px]"
            />
          </div>
        </main>

        {/* 右：红方面板 */}
        <aside className="space-y-3">
          <SidePanelTitle side="red" count={redFighters.length} />
          {redFighters.map((f) => (
            <FighterStatusCard
              key={f.id}
              fighter={f}
              active={f.id === session.activeFighterId}
              expanded={f.id === redExpanded}
              onToggle={() => setRedExpandedId(f.id)}
            />
          ))}
        </aside>
      </div>

      {ended && result && (
        <BattleEndModal
          open={!endModalDismissed}
          winner={winner ?? 'draw'}
          mvpName={mvpName}
          blue={blueFighters.map(toSimpleFighter)}
          red={redFighters.map(toSimpleFighter)}
          totalRounds={session.round || 1}
          totalTurns={result.totalTurns}
          deaths={result.deaths.length}
          injured={result.injured.length}
          enemyLastLine={enemyLastLine && i18n.reasoning(enemyLastLine.reasoning)}
          enemyLineFighter={
            enemyLastLine
              ? toSimpleFighter(
                  redFighters.find((f) => f.id === enemyLastLine.fighterId) ?? redFighters[0],
                )
              : undefined
          }
          onClose={() => {
            setEndModalDismissed(true)
            clearBattle()
            navigate('home')
          }}
          onReplay={() => {
            setEndModalDismissed(false)
            session.reset()
          }}
        />
      )}
    </div>
  )
}

function toSimpleFighter(f: FighterMark) {
  return {
    id: f.id,
    name: f.name,
    cultureName: f.cultureName,
    rare: f.rare,
    hp: f.hp,
    maxHp: f.maxHp,
    alive: f.alive,
    surrendered: f.surrendered,
  }
}

function SidePanelTitle({ side, count }: { side: 'blue' | 'red'; count: number }) {
  const { t } = useI18n()
  const accent =
    side === 'blue' ? 'border-blue-700 text-blue-300' : 'border-blood-700 text-blood-600'
  const label = side === 'blue' ? t('common.blue') : t('common.red')
  return (
    <div
      className={`flex items-baseline justify-between rounded-sm border-l-4 bg-stone-800/40 px-3 py-1 ${accent}`}
    >
      <span className="font-serif text-sm font-semibold tracking-wider">{label}</span>
      <span className="text-[10px] text-stone-500">{t('common.people', { n: count })}</span>
    </div>
  )
}

function hpOf(f: Fighter): number {
  const con = f.properties[0]
  const wil = f.properties[5]
  const wilCoef = 1 - (20 - wil) / 100
  return Math.round((200 + con * 10) * wilCoef)
}

function maxStOf(f: Fighter): number {
  const con = f.properties[0]
  const wil = f.properties[5]
  const wilCoef = 1 - (20 - wil) / 100
  return Math.round((30 + con * 3) * wilCoef)
}

function pickSecondaryWeapon(profs: readonly number[], primary: number): number {
  let bestIdx = primary
  let bestVal = -1
  for (let i = 0; i < profs.length; i++) {
    if (i === primary) continue
    if (profs[i] > bestVal) {
      bestVal = profs[i]
      bestIdx = i
    }
  }
  return bestIdx
}

function initialMark(f: Fighter, side: 'blue' | 'red', displayName: string): FighterMark {
  const culture = (() => {
    try {
      return getCulture(f.cultureName)
    } catch {
      return null
    }
  })()
  const giftedSkills = culture?.giftedSkills ?? []

  const second = pickSecondaryWeapon(f.proficiencies, f.preferredWeapon) as ProficiencyIndex
  const hasSecond = second !== f.preferredWeapon
  const mainWeapon = WEAPONS[f.preferredWeapon]

  return {
    id: f.id,
    name: displayName,
    side,
    cultureName: f.cultureName,
    rare: f.rare,
    pos: [0, 0],
    hp: hpOf(f),
    maxHp: hpOf(f),
    st: maxStOf(f),
    maxSt: maxStOf(f),
    combo: 0,
    weaponName: mainWeapon.name,
    stun: false,
    skip: false,
    alive: true,
    surrendered: false,
    properties: f.properties,
    proficiencies: f.proficiencies,
    preferredWeapon: f.preferredWeapon,
    skills: f.skills,
    giftedSkills,
    secondWeaponName: hasSecond ? WEAPONS[second].name : undefined,
    secondWeaponProf: hasSecond ? f.proficiencies[second] : undefined,
    mainWeaponProf: f.proficiencies[f.preferredWeapon],
    mainWeaponAmmo: mainWeapon.count,
    mainWeaponShieldHp: mainWeapon.hp,
  }
}
