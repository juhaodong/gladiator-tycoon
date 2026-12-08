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
import { loadoutOf, lookOf } from '../domain/combat/loadout'
import { insideArena } from '../domain/combat/shape'
import { BattleArena } from '../components/BattleArena'
import { BattleEndModal } from '../components/BattleEndModal'
import { BustFrame } from '../components/hero/Bust'
import { BattleLog, type CrowdLogLine } from '../components/BattleLog'
import { CompactBattleLog } from '../components/CompactBattleLog'
import { DeathLetterModal } from '../components/DeathLetterModal'
import { FighterStatusCard } from '../components/FighterStatusCard'
import { narrateBattle, type NarrationActor } from '../domain/combat/narrate'
import { isMuted, setMuted } from '../audio/synth'
import { portraitOf } from '../domain/avatar/portrait'
import { useArenaAudio } from '../hooks/useArenaAudio'
import { RotatePrompt } from '../components/RotatePrompt'
import { useCombatSession, type FighterMark } from '../hooks/useCombatSession'
import { SIDEBAR_SHARE, TICKER_SHARE, tryLockLandscape } from '../lib/orientation'
import { useI18n, type I18n } from '../hooks/useI18n'
import { arenaText, crowdLineText, tierName } from '../i18n/glossary/arena'
import { narrationBook } from '../i18n/glossary/battle-narration'
import type { BattleEvent, FallenFighter } from '../models/Battle'
import type { Fighter } from '../models/Fighter'
import { matchService } from '../services'
import { watchUrl } from '../services/ShareService'
import { canAffordFuneral } from '../services/SaveService'
import { useSaveStore } from '../store/save'
import { useUIStore } from '../store/ui'
import { useGraphicsStore } from '../store/graphics'
import { SkillTipText } from '../components/SkillBadge'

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
  const shareBattle = useSaveStore((s) => s.shareBattle)
  const navigate = useUIStore((s) => s.navigate)

  const [endModalDismissed, setEndModalDismissed] = useState(false)
  const [shareState, setShareState] = useState<ShareState>('idle')
  const [shareLink, setShareLink] = useState<string | undefined>()
  const [logView, setLogView] = useState(false)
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
  const [logOpen, setLogOpen] = useState(false)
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
    if (!battle || battle.running || battle.viewOnly) return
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

  // 分享：存一份公开回放，手机上走系统分享面板，电脑上复制链接。
  // 复制被浏览器拦了也把链接摆出来，手动复制。
  const onShare = async () => {
    setShareState('busy')
    try {
      const url = watchUrl(await shareBattle())
      setShareLink(url)
      if (compact && typeof navigator.share === 'function') {
        try {
          await navigator.share({ title: i18n.t('battleEnd.shareTitle'), url })
          setShareState('shared')
        } catch (e) {
          setShareState((e as Error).name === 'AbortError' ? 'idle' : 'ready')
        }
        return
      }
      try {
        await navigator.clipboard.writeText(url)
        setShareState('copied')
      } catch {
        setShareState('ready')
      }
    } catch {
      setShareState('failed')
    }
  }

  const result = battle.result
  const ended = !battle.running && !!result && session.currentIndex >= session.total
  const blue = session.fighters.filter((f) => f.side === 'blue')
  const red = session.fighters.filter((f) => f.side === 'red')
  const inspected = session.fighters.find((f) => f.id === inspectId)
  // 3D 沙场只要阵营、主武器流派、名牌（位置和死活它自己从事件里排）
  const fighters3d = session.fighters.map((f) => ({
    id: f.id,
    side: f.side,
    weapon: lookOf(f.weaponName, f.mainWeaponShieldHp),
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
              reserveRight={compact && !portrait && logOpen ? SIDEBAR_SHARE : 0}
              reserveBottom={compact && !logOpen ? TICKER_SHARE : 0}
              skillLabel={i18n.skill}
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
          {/* ── 底部两角：两队状态（顶部留给交锋画面的血条） ───── */}
          <div className="pointer-events-none absolute bottom-4 left-4 z-20 flex flex-col gap-1.5">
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
          <div className="pointer-events-none absolute bottom-4 right-[26rem] z-20 flex flex-col items-end gap-1.5">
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

          <div
            className="cut pointer-events-none absolute top-0 z-20 -translate-x-1/2 bg-gradient-to-b from-night-950/90 to-night-950/70 px-8 pb-2 pt-2 text-center [--cut:14px]"
            style={{ left: 'calc((100% - 25rem) / 2)' }}
          >
            <div className="kicker text-[12px] text-gold-400/80">
              {i18n.t('battle.roundGrid', { n: session.round || 1, w: gridW, h: gridH })}
            </div>
            <div className="title-hero text-xl text-parchment-50 drop-shadow-[0_2px_6px_rgba(0,0,0,.95)]">
              {battle.tier ? tierName(locale, battle.tier) : i18n.t('battle.arena')}
            </div>
            <div className="mx-auto mt-1 h-px w-40 bg-gradient-to-r from-transparent via-gold-400/70 to-transparent" />
            {/* 看台的数字跟着标题走一行小字就够了 —— 观众本体在沙场边上，不在仪表盘里 */}
            <div className="mt-1 text-[13px] tracking-wider text-ink-300 drop-shadow-[0_1px_3px_rgba(0,0,0,.9)]">
              {i18n.t('battle.watching', { n: battle.plan.attendance.toLocaleString() })}{' '}
              <span className={band.cls}>
                {arenaText(locale, 'audience', band.label, band.label)}
              </span>
              <span className="ml-1 text-ink-300">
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
                className={`mt-1 animate-[fade-in_260ms_ease-out] text-xs italic drop-shadow-[0_1px_3px_rgba(0,0,0,.9)] ${REACTION_STYLES[latestReaction.kind].cls}`}
              >
                {crowdLineText(locale, latestReaction, nameOfId)}
              </div>
            )}
          </div>

          {/* ── 右侧：纪事 + 播放控制 ─────────────── */}
          <aside className="absolute inset-y-0 right-0 z-20 flex w-[25rem] flex-col border-l border-cobalt-500/30 bg-night-950/92 shadow-[-12px_0_30px_rgba(0,0,0,.45)] backdrop-blur-sm">
            <div className="flex items-baseline gap-2 border-b border-gold-400/25 bg-gradient-to-r from-cobalt-700/40 to-transparent px-4 py-2.5">
              <span className="kicker text-[12px] text-gold-400">CHRONICLE</span>
              <span className="text-sm font-bold tracking-widest text-parchment-50">
                {i18n.t('battle.chronicle')}
              </span>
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
            <div className="space-y-2 border-t border-gold-400/25 bg-night-900/80 px-4 py-3">
              <div className="flex items-center gap-2">
                <div className="relative h-1.5 flex-1 overflow-hidden bg-black/60">
                  <div
                    className="absolute inset-y-0 left-0 bg-gradient-to-r from-cobalt-500 to-gold-400"
                    style={{
                      width: `${session.total ? (session.currentIndex / session.total) * 100 : 0}%`,
                    }}
                  />
                </div>
                <span className="num text-xs text-ink-300">
                  {session.currentIndex} / {session.total}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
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
                  className="num border border-cobalt-500/50 bg-night-950 px-1.5 py-1 text-xs text-parchment-100"
                >
                  <option value={0.5}>0.5×</option>
                  <option value={1}>1×</option>
                  <option value={2}>2×</option>
                  <option value={4}>4×</option>
                </select>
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
          </aside>
        </>
      )}

      {compact && (
        <>
          {/* 顶部一条细的看台情绪条 */}
          <div className="hide-on-impact pointer-events-none absolute inset-x-0 top-0 z-20 h-1 bg-black/40">
            <div
              className="h-full bg-gradient-to-r from-bronze-600 to-blood-400 transition-[width] duration-500"
              style={{ width: `${Math.round(currentMood)}%` }}
            />
          </div>
          {/* 纪事：默认收起成底部两行字幕（左边是播放控制），点一下展开成侧栏 */}
          <CompactBattleLog
            events={session.visibleEvents}
            actors={narrationActors}
            crowdByIndex={crowdByIndex}
            portrait={portrait}
            open={logOpen}
            onOpen={setLogOpen}
            controls={
              <>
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
                <span className="font-serif text-[13px] tabular-nums text-ink-300">
                  {session.currentIndex}/{session.total}
                </span>
                <Ctl onClick={session.skipToEnd}>{i18n.t('battle.skipToEnd')}</Ctl>
                {ended && <Ctl onClick={session.reset}>{i18n.t('battle.replay')}</Ctl>}
              </>
            }
          />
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
          open={!endModalDismissed && !logView}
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
          share={{ state: shareState, url: shareLink, onShare: () => void onShare() }}
          viewOnly={battle.viewOnly}
          onLog={() => setLogView(true)}
          onClose={() => {
            if (battle.viewOnly) {
              window.location.href = '/'
              return
            }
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

      {/* ── 整场纪事（结算卡上「战斗记录」打开） ── */}
      {ended && logView && (
        <div
          className="absolute inset-0 z-50 grid place-items-center bg-sand-950/85 backdrop-blur-[3px] sm:px-4 sm:py-6"
          onClick={() => setLogView(false)}
        >
          <div
            className="flex h-full w-full max-w-2xl flex-col border-cobalt-500/40 bg-night-950/95 shadow-[0_12px_40px_rgba(0,0,0,.6)] sm:h-[88vh] sm:border"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 border-b border-gold-400/25 bg-gradient-to-r from-cobalt-700/40 to-transparent px-4 py-2.5">
              <span className="kicker text-[10px] text-gold-400">CHRONICLE</span>
              <span className="text-sm font-bold tracking-widest text-parchment-50">
                {i18n.t('battleEnd.logTitle')}
              </span>
              <span className="flex-1" />
              <Ctl onClick={() => setLogView(false)} primary>
                {i18n.t('battleEnd.logBack')}
              </Ctl>
            </div>
            <div className="min-h-0 flex-1">
              <BattleLog
                events={events}
                actors={narrationActors}
                crowdByIndex={crowdByIndex}
                bare
                overlay
                fromTop
                heightClass="h-full"
              />
            </div>
          </div>
        </div>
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
  const teamHex = f.side === 'blue' ? '#2F6BFF' : '#E8343A'
  const weapon = lookOf(f.weaponName, f.mainWeaponShieldHp)
  return (
    <button
      onClick={onClick}
      className={`cut-card pointer-events-auto block border-gold-400 bg-night-950/88 px-2.5 py-1.5 text-left backdrop-blur-sm transition [--cut:10px] ${
        mirror ? 'border-r-[3px]' : 'border-l-[3px]'
      } ${active ? 'shadow-[0_0_0_1px_rgba(240,200,110,.9),0_0_18px_rgba(240,200,110,.35)]' : ''} ${
        dim ? 'opacity-45' : 'hover:bg-night-800/90'
      }`}
      style={{ borderColor: active ? '#F0C86E' : teamHex }}
    >
      <span className={`flex items-center gap-2 ${mirror ? 'flex-row-reverse' : ''}`}>
        {/* 头像和 3D 里这个人同一套装备 —— 一眼认出是谁、哪边的 */}
        <BustFrame
          weapon={weapon}
          rare={f.rare}
          gender={f.gender}
          portrait={f.portrait}
          team={f.side}
          size={36}
          dead={!f.alive}
        />
        <span className={`w-36 ${mirror ? 'text-right' : ''}`}>
          <span className={`flex items-baseline gap-1.5 ${mirror ? 'flex-row-reverse' : ''}`}>
            <span className="truncate text-xs font-bold text-parchment-50">
              {i18n.givenName(f.name)}
            </span>
            <span className="truncate text-[12px] text-ink-300">
              {!f.alive
                ? i18n.t('battle.state.dead')
                : f.surrendered
                  ? i18n.t('battle.state.surrendered')
                  : i18n.weapon(f.weaponName)}
            </span>
          </span>
          <span className={`mt-0.5 flex items-center gap-1.5 ${mirror ? 'flex-row-reverse' : ''}`}>
            <span className="num w-5 text-[11px] text-gold-400">HP</span>
            <span className="block h-2 flex-1 -skew-x-[20deg] overflow-hidden bg-black/70">
              <span
                className={`block h-full transition-[width] duration-300 ${mirror ? 'ml-auto' : ''}`}
                style={{
                  width: `${hp * 100}%`,
                  background:
                    f.side === 'blue'
                      ? 'linear-gradient(90deg,#2F6BFF,#7FA6FF)'
                      : 'linear-gradient(90deg,#E8343A,#FF8A7A)',
                }}
              />
            </span>
            <span className="num w-7 text-right text-[13px] text-parchment-50">
              {Math.round(f.hp)}
            </span>
          </span>
          <span className={`mt-0.5 flex items-center gap-1.5 ${mirror ? 'flex-row-reverse' : ''}`}>
            <span className="num w-5 text-[11px] text-gold-400">ST</span>
            <span className="block h-1 flex-1 -skew-x-[20deg] overflow-hidden bg-black/70">
              <span
                className={`block h-full bg-gold-400 ${mirror ? 'ml-auto' : ''}`}
                style={{ width: `${st * 100}%` }}
              />
            </span>
            <span className="w-7" />
          </span>
        </span>
      </span>

      {detailed && f.alive && <Props f={f} delta={delta} mirror={mirror} i18n={i18n} />}

      {/* 身上挂着什么 —— 这是 modifier 系统最该被看见的地方 */}
      {detailed && f.modifiers.length > 0 && (
        <span className={`mt-1 flex flex-wrap gap-1 ${mirror ? 'justify-end' : ''}`}>
          {f.modifiers.map((m, i) => (
            <span
              key={i}
              className={`-skew-x-12 border px-1 text-[11px] ${
                (m.props ?? 0) < 0
                  ? 'border-verm-500/60 text-verm-300'
                  : 'border-gold-400/50 text-gold-400'
              }`}
            >
              <SkillTipText name={m.source} />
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
      className={`mt-1 flex gap-2 border-t border-gold-400/20 pt-1 ${mirror ? 'justify-end' : ''}`}
    >
      {f.properties.map((base, i) => {
        const v = Math.max(0, base + delta)
        return (
          <span key={i} className="text-center leading-tight">
            <span className="block text-[11px] tracking-wider text-ink-400">
              {i18n.locale === 'zh' ? i18n.property(i) : i18n.propertyShort(i)}
            </span>
            <span
              className={`num block text-[14px] ${
                delta > 0 ? 'text-gold-400' : delta < 0 ? 'text-verm-300' : 'text-parchment-100'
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
      className={`cut whitespace-nowrap px-3 py-1 text-xs font-bold tracking-wider transition [--cut:6px] disabled:cursor-not-allowed disabled:opacity-40 ${
        primary ? 'btn-verm' : 'btn-gold-ghost'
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
  const kit = loadoutOf(f.proficiencies, f.preferredWeapon)
  return {
    id: f.id,
    name: f.name,
    side,
    cultureName: f.cultureName,
    rare: f.rare,
    portrait: portraitOf(f),
    gender: f.gender,
    pos: side === 'blue' ? [1, 1] : [2, 2],
    hp: maxHp,
    maxHp,
    st: maxSt,
    maxSt,
    combo: 0,
    // 和引擎上场时的装备一致（engine.ts initFighterState → loadout.ts），
    // 否则沙场上会先画错兵器的小人。鱼盔斗士右手短剑、左臂举盾。
    weaponName: WEAPONS[kit.main].name,
    mainWeaponShieldHp:
      kit.offhand !== undefined && WEAPONS[kit.main].grip !== 'two'
        ? WEAPONS[kit.offhand].hp
        : undefined,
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
    mainWeaponProf: f.proficiencies[kit.main],
    secondWeaponName: kit.second !== undefined ? WEAPONS[kit.second].name : undefined,
    secondWeaponProf: kit.second !== undefined ? f.proficiencies[kit.second] : undefined,
  }
}

type ShareState = 'idle' | 'busy' | 'copied' | 'shared' | 'ready' | 'failed'

/** 手机：短边小于 520 像素 */
function isPhone() {
  return Math.min(window.innerWidth, window.innerHeight) < 520
}
