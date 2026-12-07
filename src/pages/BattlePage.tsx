// 战斗页 = 剧场。
//
//   中间   沙场，撑满左侧主体
//   右侧   纪事，固定一栏，旧行往上淡出
//   顶部   两侧状态条（点开是完整属性卡）
//   底部   播放控制
//
// 页面不滚动，滚动只发生在纪事栏与对话框里。

import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'

import { REACTION_STYLES, getTicketPrice, moodBand } from '../data/audience'
import { WEAPONS } from '../data/weapons'
import { deriveVitals } from '../domain/combat'
import { insideArena } from '../domain/combat/shape'
import { BattleArena } from '../components/BattleArena'
import { BattleEndModal } from '../components/BattleEndModal'
import { FighterAvatar } from '../components/FighterAvatar'
import { BattleLog, type CrowdLogLine } from '../components/BattleLog'
import { DeathLetterModal } from '../components/DeathLetterModal'
import { FighterStatusCard } from '../components/FighterStatusCard'
import { narrateBattle, type NarrationActor } from '../domain/combat/narrate'
import { isMuted, setMuted } from '../audio/synth'
import { portraitOf } from '../domain/avatar/portrait'
import { useArenaAudio } from '../hooks/useArenaAudio'
import { RotatePrompt } from '../components/RotatePrompt'
import { useCombatSession, type FighterMark } from '../hooks/useCombatSession'
import { tryLockLandscape } from '../lib/orientation'
import { useI18n, type I18n } from '../hooks/useI18n'
import { arenaText, crowdLineText, tierName } from '../i18n/glossary/arena'
import { narrationBook } from '../i18n/glossary/battle-narration'
import type { BattleEvent, FallenFighter } from '../models/Battle'
import type { Fighter } from '../models/Fighter'
import { matchService } from '../services'
import { canAffordFuneral } from '../services/SaveService'
import { useSaveStore } from '../store/save'
import { useUIStore } from '../store/ui'
import { useGraphicsStore } from '../store/graphics'

// 3D 沙场按需加载：three.js 和底模只在真要用时才下
const Battle3D = lazy(() =>
  import('../scene/battle/Battle3D').then((m) => ({ default: m.Battle3D })),
)

const EMPTY_EVENTS: readonly never[] = []
const EMPTY_FIGHTERS: readonly FighterMark[] = []

export function BattlePage() {
  const battle = useSaveStore((s) => s.battleSession)
  const pendingFallen = useSaveStore((s) => s.pendingFallen)
  const save = useSaveStore((s) => s.save)
  const clearBattle = useSaveStore((s) => s.clearBattle)
  const buryFallen = useSaveStore((s) => s.buryFallen)
  const match = useUIStore((s) => s.selectedMatch)
  const navigate = useUIStore((s) => s.navigate)

  const [endModalDismissed, setEndModalDismissed] = useState(false)
  const [inspectId, setInspectId] = useState<string | null>(null)
  const [soundOn, setSoundOn] = useState(() => !isMuted())
  const renderer = useGraphicsStore((s) => s.renderer)
  const quality = useGraphicsStore((s) => s.quality)
  const webgl = useGraphicsStore((s) => s.webgl)
  const setRenderer = useGraphicsStore((s) => s.setRenderer)
  const [portrait, setPortrait] = useState(() => window.innerHeight > window.innerWidth)
  // 手机（短边 < 520px）：3D 铺满、战报做成可收起的半透明侧栏；竖屏先提示横过来
  const [compact, setCompact] = useState(() => isPhone())
  const [keepPortrait, setKeepPortrait] = useState(false)
  const [logOpen, setLogOpen] = useState(true)
  useEffect(() => {
    const on = () => {
      setPortrait(window.innerHeight > window.innerWidth)
      setCompact(isPhone())
    }
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  useEffect(() => {
    if (isPhone()) tryLockLandscape()
  }, [])
  const i18n = useI18n()
  const { locale } = i18n

  const initialFighters = useMemo<FighterMark[]>(() => {
    if (!battle) return []
    const blueRoster = battle.blueRoster ?? battle.replay?.blueRoster ?? []
    const redRoster = battle.redRoster ?? battle.replay?.redRoster ?? []
    return [
      ...blueRoster.map((f) => initialMark(f, 'blue')),
      ...redRoster.map((f) => initialMark(f, 'red')),
    ]
  }, [battle])

  const initialRedIds = useMemo(
    () => new Set(initialFighters.filter((f) => f.side === 'red').map((f) => f.id)),
    [initialFighters],
  )

  const events = battle?.events ?? EMPTY_EVENTS
  const session = useCombatSession({
    events,
    initialFighters: battle ? initialFighters : EMPTY_FIGHTERS,
    // 3D 画面按动作时长揭晓事件（一次演一件事），战报跟着画面走
    external: renderer === '3d',
  })

  const narrationActors = useMemo(() => {
    const m = new Map<string, NarrationActor>()
    for (const f of initialFighters) {
      m.set(f.id, { name: i18n.givenName(f.name), side: f.side, maxHp: f.maxHp })
    }
    return m
  }, [initialFighters, i18n])

  const nameOfId = useCallback(
    (id: string) => narrationActors.get(id)?.name ?? id,
    [narrationActors],
  )

  // 讣告队列的队首。战斗结束弹窗关掉之后才开始一封封送。
  const nextFallen = endModalDismissed ? pendingFallen[0] : undefined

  useEffect(() => {
    if (!endModalDismissed) return
    if (!battle || battle.running) return
    if (pendingFallen.length > 0) return
    clearBattle()
    navigate('home')
    // pendingFallen.length 必须在依赖里：埋完最后一封讣告队列才空，
    // 而「队列空了」正是这个 effect 该回主页的时机。漏掉它就卡在战斗页。
  }, [endModalDismissed, battle, pendingFallen.length, clearBattle, navigate])

  // 看台：整场情绪曲线一次算好（runCrowd 是前缀稳定的折叠，直播/回放结果一致），
  // 再按当前播放进度切片 —— 观众的反应必须跟着纪事一条条出来。
  const crowd = useMemo(() => {
    if (!battle) return null
    return matchService.crowdFor({
      events,
      roster: [...(battle.blueRoster ?? []), ...(battle.redRoster ?? [])],
      seed: battle.plan.seed,
      startMood: battle.startMood,
    })
  }, [battle, events])

  const visibleReactions = useMemo(
    () => (crowd ? crowd.reactions.filter((r) => r.index < session.currentIndex) : []),
    [crowd, session.currentIndex],
  )

  const latestReaction = visibleReactions[visibleReactions.length - 1]

  const crowdByIndex = useMemo(() => {
    const m = new Map<number, CrowdLogLine>()
    for (const r of visibleReactions) {
      // 看台台词归经营主界面区域翻译
      m.set(r.index, { kind: r.kind, text: crowdLineText(locale, r, nameOfId) })
    }
    return m
  }, [visibleReactions, locale, nameOfId])

  const currentMood =
    crowd && session.currentIndex > 0
      ? (crowd.moodAt[session.currentIndex - 1] ?? battle?.startMood ?? 45)
      : (battle?.startMood ?? 45)

  // 观众爆发的次数 —— 每多一次，沙场边就推一道人浪出去
  const cheerKey = useMemo(
    () =>
      crowd
        ? crowd.reactions.filter(
            (r) =>
              r.index < session.currentIndex &&
              (r.kind === 'roar' || r.kind === 'chant' || r.kind === 'cheer'),
          ).length
        : 0,
    [crowd, session.currentIndex],
  )

  // 声音跟着"已播放到"的事件走，所以画面、纪事、音效永远同一拍
  useArenaAudio({
    visibleEvents: session.visibleEvents,
    fighters: session.fighters,
    mood: currentMood,
    crowdByIndex,
    enabled: soundOn && !!battle,
  })

  // 红方最近一句话 —— 结束弹窗把它当 NPC 的绝唱
  const enemyLastLine = useMemo(() => {
    const idx = session.visibleEvents.findLastIndex(
      (e) => e.type === 'action-announce' && initialRedIds.has(e.fighterId) && !!e.reasoning,
    )
    if (idx < 0) return undefined
    const e = session.visibleEvents[idx]
    return e.type === 'action-announce'
      ? { fighterId: e.fighterId, reasoning: e.reasoning }
      : undefined
  }, [session.visibleEvents, initialRedIds])

  // 讣告里「致命一击」那句：存档里存的是中文纪事，界面是其他语言时按当前语言重新叙述一遍
  const fatalLineFor = (fallen: FallenFighter): string | undefined =>
    locale === 'zh' ? undefined : localizedFatalLine(events, narrationActors, fallen, i18n)

  if (!battle) {
    return (
      <div className="grid h-screen place-items-center text-stone-400">
        {i18n.t('battle.noBattle')}
      </div>
    )
  }

  const band = moodBand(currentMood)

  const result = battle.result
  const ended = !battle.running && !!result && session.currentIndex >= session.total
  const blue = session.fighters.filter((f) => f.side === 'blue')
  const red = session.fighters.filter((f) => f.side === 'red')
  const inspected = session.fighters.find((f) => f.id === inspectId)
  // 3D 沙场只要阵营、主武器流派、名牌（位置和死活它自己从事件里排）
  const fighters3d = session.fighters.map((f) => ({
    id: f.id,
    side: f.side,
    weapon: WEAPONS.find((w) => w.name === f.weaponName)?.type ?? ('BareHand' as const),
    name: i18n.givenName(f.name),
    maxHp: f.maxHp,
  }))

  // 场地尺寸从 battle-begin 事件读 —— 它随竞技场等级变
  const begin = events.find((e) => e.type === 'battle-begin')
  const gridW = begin?.type === 'battle-begin' ? begin.width : 20
  const gridH = begin?.type === 'battle-begin' ? begin.height : 14

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-sand-950">
      {/* ── 沙场 ─────────────────────────────── */}
      <div className={compact ? 'absolute inset-0' : 'absolute inset-y-0 left-0 right-[25rem]'}>
        {renderer === '3d' ? (
          <Suspense fallback={null}>
            <Battle3D
              fighters={fighters3d}
              events={events}
              index={session.currentIndex}
              onIndex={session.seek}
              playing={session.playing}
              speed={session.speed}
              width={gridW}
              height={gridH}
              mood={currentMood}
              quality={quality}
              inside={(x, y) => insideArena(x, y, gridW, gridH)}
              portrait={portrait}
              reserveRight={compact && !portrait && logOpen ? 0.28 : 0}
            />
          </Suspense>
        ) : (
          <BattleArena
            fighters={session.fighters}
            events={session.visibleEvents}
            width={gridW}
            height={gridH}
            activeId={session.activeFighterId}
            attendance={battle.plan.attendance}
            mood={currentMood}
            cheerKey={cheerKey}
          />
        )}
      </div>

      {!compact && (
        <>
          {/* ── 顶部：两侧状态 ───────────────────── */}
          <div className="pointer-events-none absolute left-4 top-4 z-20 flex flex-col gap-1.5">
            {blue.map((f) => (
              <Strip
                key={f.id}
                f={f}
                detailed={blue.length <= 2}
                i18n={i18n}
                active={f.id === session.activeFighterId}
                onClick={() => setInspectId(f.id)}
              />
            ))}
          </div>
          <div className="pointer-events-none absolute right-[26rem] top-4 z-20 flex flex-col items-end gap-1.5">
            {red.map((f) => (
              <Strip
                key={f.id}
                f={f}
                mirror
                detailed={red.length <= 2}
                i18n={i18n}
                active={f.id === session.activeFighterId}
                onClick={() => setInspectId(f.id)}
              />
            ))}
          </div>

          <div className="pointer-events-none absolute left-1/2 top-4 z-20 -translate-x-1/2 text-center">
            <div className="font-serif text-lg tracking-widest text-bronze-400 drop-shadow-[0_2px_5px_rgba(0,0,0,.95)]">
              {match ? tierName(locale, match.def.tier) : i18n.t('battle.arena')}
            </div>
            <div className="text-[10px] uppercase tracking-[0.3em] text-ink-300/70">
              {i18n.t('battle.roundGrid', { n: session.round || 1, w: gridW, h: gridH })}
            </div>
            {/* 看台的数字跟着标题走一行小字就够了 —— 观众本体在沙场边上，不在仪表盘里 */}
            <div className="mt-0.5 text-[11px] tracking-wider text-ink-300/80">
              {i18n.t('battle.watching', { n: battle.plan.attendance.toLocaleString() })}{' '}
              <span className={band.cls}>
                {arenaText(locale, 'audience', band.label, band.label)}
              </span>
              <span className="ml-1 text-ink-300/50">
                {battle.plan.hosted
                  ? i18n.t('battle.hosted', {
                      ticket: arenaText(
                        locale,
                        'audience',
                        battle.plan.ticket,
                        getTicketPrice(battle.plan.ticket).name,
                      ),
                    })
                  : i18n.t('battle.away')}
              </span>
            </div>
            {latestReaction && (
              <div
                key={latestReaction.index}
                className={`mt-1 animate-[fade-in_260ms_ease-out] font-serif text-xs italic ${REACTION_STYLES[latestReaction.kind].cls}`}
              >
                {crowdLineText(locale, latestReaction, nameOfId)}
              </div>
            )}
          </div>

          {/* ── 右侧：纪事 ───────────────────────── */}
          <aside className="absolute inset-y-0 right-0 z-20 flex w-[25rem] flex-col border-l border-bronze-600/25 bg-sand-950/92 backdrop-blur-sm">
            <div className="border-b border-bronze-600/20 px-4 py-2.5 font-serif text-sm tracking-widest text-bronze-400">
              {i18n.t('battle.chronicle')}
            </div>
            <div className="min-h-0 flex-1">
              <BattleLog
                events={session.visibleEvents}
                actors={narrationActors}
                crowdByIndex={crowdByIndex}
                bare
                heightClass="h-full"
              />
            </div>
          </aside>

          {/* ── 底部：播放控制 ───────────────────── */}
          <div
            className="absolute bottom-5 left-1/2 z-20 -translate-x-1/2"
            style={{ marginLeft: '-12.5rem' }}
          >
            <div className="flex items-center gap-3 rounded-sm border border-bronze-600/35 bg-sand-950/92 px-4 py-2.5 backdrop-blur-sm">
              {session.playing ? (
                <Ctl onClick={session.pause} primary>
                  {i18n.t('battle.pause')}
                </Ctl>
              ) : (
                <Ctl onClick={session.play} disabled={ended} primary>
                  {i18n.t('battle.play')}
                </Ctl>
              )}
              <select
                value={session.speed}
                onChange={(e) => session.setSpeed(Number(e.target.value))}
                className="rounded-sm border border-bronze-600/35 bg-transparent px-1.5 py-1 text-xs text-parchment-100"
              >
                <option value={0.5}>0.5×</option>
                <option value={1}>1×</option>
                <option value={2}>2×</option>
                <option value={4}>4×</option>
              </select>
              <div className="relative h-1 w-48 rounded-sm bg-black/60">
                <div
                  className="absolute inset-y-0 left-0 rounded-sm bg-bronze-600"
                  style={{
                    width: `${session.total ? (session.currentIndex / session.total) * 100 : 0}%`,
                  }}
                />
              </div>
              <span className="font-serif text-xs tabular-nums text-ink-300">
                {session.currentIndex} / {session.total}
              </span>
              <Ctl
                onClick={() => {
                  const next = !soundOn
                  setSoundOn(next)
                  setMuted(!next)
                }}
                title={soundOn ? i18n.t('battle.muteTitle') : i18n.t('battle.unmuteTitle')}
              >
                {soundOn ? i18n.t('battle.soundOn') : i18n.t('battle.soundOff')}
              </Ctl>
              {webgl && (
                <Ctl
                  onClick={() => setRenderer(renderer === '3d' ? '2d' : '3d')}
                  title={i18n.t('battle.viewTitle')}
                >
                  {renderer === '3d' ? i18n.t('battle.view2d') : i18n.t('battle.view3d')}
                </Ctl>
              )}
              <Ctl onClick={session.skipToEnd}>{i18n.t('battle.skipToEnd')}</Ctl>
              {ended && <Ctl onClick={session.reset}>{i18n.t('battle.replay')}</Ctl>}
            </div>
          </div>
        </>
      )}

      {compact && (
        <>
          {/* 顶部一条细的看台情绪条 */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-20 h-1 bg-black/40">
            <div
              className="h-full bg-gradient-to-r from-bronze-600 to-blood-400 transition-[width] duration-500"
              style={{ width: `${Math.round(currentMood)}%` }}
            />
          </div>
          {/* 纪事：横屏右侧 28% 半透明侧栏，竖屏放下方 40%；都能收起 */}
          {logOpen ? (
            <aside
              className={`absolute z-20 flex flex-col rounded-l-md bg-sand-950/60 backdrop-blur-[2px] ${
                portrait
                  ? 'inset-x-0 bottom-0 h-[40%] rounded-none'
                  : 'bottom-14 right-0 top-3 w-[28%]'
              }`}
              style={{ paddingRight: 'env(safe-area-inset-right)' }}
            >
              <button
                onClick={() => setLogOpen(false)}
                className="self-end px-2 py-1 text-[11px] text-ink-300 hover:text-bronze-400"
              >
                {i18n.t('battle.logHide')} ›
              </button>
              <div className="min-h-0 flex-1 text-[12px]">
                <BattleLog
                  events={session.visibleEvents}
                  actors={narrationActors}
                  crowdByIndex={crowdByIndex}
                  bare
                  heightClass="h-full"
                />
              </div>
            </aside>
          ) : (
            <button
              onClick={() => setLogOpen(true)}
              className="absolute right-2 top-3 z-20 rounded-sm border border-bronze-600/40 bg-sand-950/70 px-2 py-1 text-[11px] text-parchment-100"
              style={{ marginRight: 'env(safe-area-inset-right)' }}
            >
              ‹ {i18n.t('battle.logShow')}
            </button>
          )}
          {/* 播放控制：左下，避开刘海和手势条 */}
          <div
            className="absolute bottom-2 left-2 z-20 flex items-center gap-2 rounded-sm border border-bronze-600/35 bg-sand-950/75 px-2 py-1.5"
            style={{
              marginLeft: 'env(safe-area-inset-left)',
              marginBottom: 'env(safe-area-inset-bottom)',
            }}
          >
            {session.playing ? (
              <Ctl onClick={session.pause} primary>
                {i18n.t('battle.pause')}
              </Ctl>
            ) : (
              <Ctl onClick={session.play} disabled={ended} primary>
                {i18n.t('battle.play')}
              </Ctl>
            )}
            <select
              value={session.speed}
              onChange={(e) => session.setSpeed(Number(e.target.value))}
              className="rounded-sm border border-bronze-600/35 bg-transparent px-1 py-0.5 text-xs text-parchment-100"
            >
              <option value={0.5}>0.5×</option>
              <option value={1}>1×</option>
              <option value={2}>2×</option>
              <option value={4}>4×</option>
            </select>
            <span className="font-serif text-[11px] tabular-nums text-ink-300">
              {session.currentIndex}/{session.total}
            </span>
            <Ctl onClick={session.skipToEnd}>{i18n.t('battle.skipToEnd')}</Ctl>
            {ended && <Ctl onClick={session.reset}>{i18n.t('battle.replay')}</Ctl>}
          </div>
          {portrait && !keepPortrait && renderer === '3d' && (
            <RotatePrompt onKeep={() => setKeepPortrait(true)} />
          )}
        </>
      )}

      {/* ── 属性卡（点状态条弹出） ───────────── */}
      {inspected && (
        <div
          className="absolute inset-0 z-40 grid place-items-center bg-sand-950/70 px-4 backdrop-blur-[2px]"
          onClick={() => setInspectId(null)}
        >
          <div className="w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <FighterStatusCard fighter={inspected} expanded active={false} />
            <button
              onClick={() => setInspectId(null)}
              className="mt-2 w-full text-center text-xs text-ink-300 underline decoration-dotted hover:text-bronze-400"
            >
              {i18n.t('battle.close')}
            </button>
          </div>
        </div>
      )}

      {ended && result && (
        <BattleEndModal
          open={!endModalDismissed}
          winner={result.winner}
          mvpName={result.mvpId ? narrationActors.get(result.mvpId)?.name : undefined}
          blue={blue.map(toSimpleFighter)}
          red={red.map(toSimpleFighter)}
          totalRounds={session.round || 1}
          totalTurns={result.totalTurns}
          deaths={result.deaths.length}
          injured={result.injured.length}
          settlement={battle.settlement}
          statusUp={battle.statusUp}
          enemyLastLine={enemyLastLine?.reasoning}
          enemyLineFighter={
            enemyLastLine
              ? toSimpleFighter(red.find((f) => f.id === enemyLastLine.fighterId) ?? red[0])
              : undefined
          }
          onClose={() => {
            setEndModalDismissed(true)
            if (pendingFallen.length === 0) {
              clearBattle()
              navigate('home')
            }
          }}
          onReplay={() => {
            setEndModalDismissed(false)
            session.reset()
          }}
        />
      )}

      {nextFallen && save && (
        <DeathLetterModal
          fallen={nextFallen}
          fatalLine={fatalLineFor(nextFallen)}
          remaining={pendingFallen.length - 1}
          canAffordFuneral={canAffordFuneral(save)}
          onFuneral={() => void buryFallen(true)}
          onDismiss={() => void buryFallen(false)}
        />
      )}
    </div>
  )
}

/**
 * 顶部的一条状态。5v5 时十条叠起来也放得下；
 * 人少（≤2）时展开六维 —— 1v1 的时候屏幕上全是空地，没理由把属性藏起来。
 */
function Strip({
  f,
  mirror,
  detailed,
  active,
  onClick,
  i18n,
}: {
  f: FighterMark
  i18n: I18n
  mirror?: boolean
  detailed?: boolean
  active?: boolean
  onClick(): void
}) {
  const hp = f.maxHp > 0 ? Math.max(0, f.hp / f.maxHp) : 0
  const st = f.maxSt > 0 ? Math.max(0, f.st / f.maxSt) : 0
  const dim = !f.alive || f.surrendered
  // 六维的增减来自身上挂着的 modifier
  const delta = f.modifiers.reduce((sum, m) => sum + (m.props ?? 0), 0)
  return (
    <button
      onClick={onClick}
      className={`pointer-events-auto block rounded-sm border bg-sand-950/85 px-2.5 py-1.5 text-left backdrop-blur-sm transition ${
        active
          ? 'border-bronze-400'
          : f.side === 'blue'
            ? 'border-blue-800/60'
            : 'border-blood-700/60'
      } ${dim ? 'opacity-45' : 'hover:border-bronze-400'}`}
    >
      <span className={`flex items-center gap-2 ${mirror ? 'flex-row-reverse' : ''}`}>
        {/* 脸放在阵营色环里：一眼认出是谁，也一眼看出是哪边的 */}
        <span
          className="flex shrink-0 rounded-full p-[1.5px]"
          style={{ background: f.side === 'blue' ? '#5b7fbf' : '#a13a30' }}
        >
          <FighterAvatar
            portrait={f.portrait}
            label={i18n.givenName(f.name)}
            size={26}
            dead={!f.alive}
          />
        </span>
        <span
          className={`w-24 truncate font-serif text-xs text-parchment-100 ${mirror ? 'text-right' : ''}`}
        >
          {i18n.givenName(f.name)}
        </span>
        <span className="w-24 space-y-0.5">
          <span className="block h-1.5 overflow-hidden rounded-sm bg-black/60">
            <span
              className="block h-full bg-gradient-to-r from-blood-600 to-blood-400"
              style={{ width: `${hp * 100}%` }}
            />
          </span>
          <span className="block h-1 overflow-hidden rounded-sm bg-black/60">
            <span className="block h-full bg-[#6e9a52]" style={{ width: `${st * 100}%` }} />
          </span>
        </span>
        <span className="w-24 shrink-0 truncate text-[10px] tabular-nums text-ink-300">
          {!f.alive
            ? i18n.t('battle.state.dead')
            : f.surrendered
              ? i18n.t('battle.state.surrendered')
              : `${Math.round(f.hp)} · ${i18n.weapon(f.weaponName)}`}
        </span>
      </span>

      {detailed && f.alive && <Props f={f} delta={delta} mirror={mirror} i18n={i18n} />}

      {/* 身上挂着什么 —— 这是 modifier 系统最该被看见的地方 */}
      {detailed && f.modifiers.length > 0 && (
        <span className={`mt-1 flex flex-wrap gap-1 ${mirror ? 'justify-end' : ''}`}>
          {f.modifiers.map((m, i) => (
            <span
              key={i}
              className={`rounded-[1px] border px-1 text-[9px] ${
                (m.props ?? 0) < 0
                  ? 'border-blood-600/50 text-blood-400'
                  : 'border-bronze-600/50 text-bronze-400'
              }`}
            >
              {i18n.skill(m.source)}
              {m.props ? ` ${m.props > 0 ? '+' : ''}${m.props}` : ''}
              {m.damageMult && m.damageMult !== 1 ? ` ×${m.damageMult}` : ''}
              {m.move ? ` ${i18n.t('battle.moveShort')}${m.move > 0 ? '+' : ''}${m.move}` : ''}
            </span>
          ))}
        </span>
      )}
    </button>
  )
}

/** 六维一行。带增减时显示实际值并标出加了多少。 */
function Props({
  f,
  delta,
  mirror,
  i18n,
}: {
  f: FighterMark
  delta: number
  mirror?: boolean
  i18n: I18n
}) {
  return (
    <div
      className={`mt-1 flex gap-2 border-t border-bronze-600/20 pt-1 ${
        mirror ? 'justify-end' : ''
      }`}
    >
      {f.properties.map((base, i) => {
        const v = Math.max(0, base + delta)
        return (
          <span key={i} className="text-center leading-tight">
            <span className="block text-[8px] tracking-wider text-ink-500">
              {i18n.locale === 'zh' ? i18n.property(i) : i18n.propertyShort(i)}
            </span>
            <span
              className={`block font-serif text-[13px] tabular-nums ${
                delta > 0 ? 'text-bronze-400' : delta < 0 ? 'text-blood-400' : 'text-parchment-100'
              }`}
            >
              {v}
            </span>
          </span>
        )
      })}
    </div>
  )
}

function Ctl({
  children,
  onClick,
  primary,
  disabled,
  title,
}: {
  children: React.ReactNode
  onClick(): void
  primary?: boolean
  disabled?: boolean
  title?: string
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`whitespace-nowrap rounded-sm px-3 py-1 text-xs tracking-wider transition disabled:cursor-not-allowed disabled:opacity-40 ${
        primary
          ? 'bg-bronze-600 text-parchment-50 hover:bg-bronze-400'
          : 'border border-bronze-600/40 text-parchment-100 hover:border-bronze-400'
      }`}
    >
      {children}
    </button>
  )
}

/**
 * 按当前语言重讲一遍「致命一击」那一句。判定与 domain/combat/postmortem.ts 一致：
 * 该斗士 death 事件之前最后一条打在他身上的 damage，取它产出的第一行散文。
 */
function localizedFatalLine(
  events: readonly BattleEvent[],
  actors: ReadonlyMap<string, NarrationActor>,
  fallen: FallenFighter,
  i18n: I18n,
): string | undefined {
  const deadId = fallen.fighter.id
  const deathIndex = events.findIndex((e) => e.type === 'death' && e.fighterId === deadId)
  if (deathIndex < 0) return undefined
  let hitIndex = -1
  for (let i = deathIndex - 1; i >= 0; i--) {
    const e = events[i]
    if (e.type === 'damage' && e.targetId === deadId) {
      hitIndex = i
      break
    }
  }
  if (hitIndex < 0) return undefined
  const lines = narrateBattle(events.slice(0, hitIndex + 1), actors, narrationBook(i18n.locale))
  return lines.find((l) => l.index === hitIndex && l.kind === 'prose')?.text
}

function toSimpleFighter(f: FighterMark) {
  return {
    id: f.id,
    name: f.name,
    cultureName: f.cultureName,
    rare: f.rare,
    portrait: f.portrait,
    hp: f.hp,
    maxHp: f.maxHp,
    alive: f.alive,
    surrendered: f.surrendered,
  }
}

function initialMark(f: Fighter, side: 'blue' | 'red'): FighterMark {
  // battle-begin 到达之前的占位。公式与武器都从 domain 拿 —— 别在这儿抄。
  const { maxHp, maxSt } = deriveVitals(f)
  return {
    id: f.id,
    name: f.name,
    side,
    cultureName: f.cultureName,
    rare: f.rare,
    portrait: portraitOf(f),
    pos: side === 'blue' ? [1, 1] : [2, 2],
    hp: maxHp,
    maxHp,
    st: maxSt,
    maxSt,
    combo: 0,
    // 引擎装备的就是 preferredWeapon（engine.ts initFighterState）。
    // 这里必须一致，否则沙场上会先画错兵器的小人。
    weaponName: WEAPONS[f.preferredWeapon].name,
    stun: false,
    skip: false,
    alive: true,
    surrendered: false,
    modifiers: [],
    properties: f.properties,
    proficiencies: f.proficiencies,
    preferredWeapon: f.preferredWeapon,
    skills: f.skills,
    giftedSkills: [],
    mainWeaponProf: f.proficiencies[f.preferredWeapon],
  }
}

/** 手机：短边小于 520 像素 */
function isPhone() {
  return Math.min(window.innerWidth, window.innerHeight) < 520
}
