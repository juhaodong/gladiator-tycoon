// 主界面 = 一块游戏画面，不是一份会滚动的文档。JRPG 大厅的排法：
//
//   背景   竞技场全景（3D 截图），压一层夜幕蓝
//   左     当家斗士的名号与属性；中间是他的大立绘
//   右     菜单：市场 / 名册 / 训练所 / 庄园 / 远征 / 赛历
//   顶     经理徽记、日子、资源
//   下沿   今日赛程的名帖 + 收工
//   训练所 切到角斗士学校的俯视平面图，点房子开对话框（以前它就是主界面）
//
// 页面本身不滚动 —— 滚动只发生在对话框与赛程抽屉内部。

import { useMemo, useState } from 'react'

import { HallHero } from '../components/HallHero'
import { MenuTile } from '../components/ui/MenuTile'

import { BankruptScreen } from '../components/BankruptScreen'
import { Button } from '../components/Button'
import { CalendarStamp } from '../components/CalendarStamp'
import { DeathLetterModal } from '../components/DeathLetterModal'
import { DebtTablet } from '../components/DebtTablet'
import { GuideScroll } from '../components/GuideScroll'
import { Handbook } from '../components/Handbook'
import { StoryDialog } from '../components/StoryDialog'
import { SeasonReviewDialog } from '../components/SeasonReviewDialog'
import type { StoryBeatDef } from '../data/story'
import { LanguageSwitcher } from '../components/LanguageSwitcher'
import { OpeningLetter } from '../components/OpeningLetter'
import { EstateDialog } from '../components/EstateDialog'
import { ExpeditionDialog } from '../components/ExpeditionDialog'
import { FacilityDialog } from '../components/FacilityDialog'
import { InfirmaryRoom, TrainingRoom } from '../components/FacilityRooms'
import { LedgerDialog } from '../components/LedgerDialog'
import { LudusPlan, type PlotInfo } from '../components/LudusPlan'
import { MatchDialog } from '../components/MatchDialog'
import { ScheduleBoard } from '../components/ScheduleBoard'
import { StatusBar } from '../components/StatusBar'
import { TIER_AUDIENCE } from '../data/audience'
import { LOAN } from '../data/debt'
import { FACILITIES, FACILITY_ORDER, type FacilityKey } from '../data/facilities'
import { RARES } from '../data/rares'
import { SEASON_DAYS, type MatchTier } from '../data/tournaments'
import {
  awayFighterIds,
  buildLedger,
  estateState,
  generateDaySchedule,
  guideProgress,
  pendingBeat,
  pendingSeasonReview,
  ratingFor,
  seasonTally,
  legendWall,
  seenBeats,
  hostedMatch,
  isHostedId,
  shouldShowOpeningLetter,
  levelOf,
  marketStock,
  type ScheduledMatch,
  prestigeToNextStatus,
  seasonDay,
  seasonOf,
  socialStatusTitle,
} from '../domain/progression'
import { useI18n } from '../hooks/useI18n'
import { statusTitle } from '../i18n/glossary/arena'
import { ludusEventText, ludusText } from '../i18n/glossary/ludus'
import { barracksOf, canAffordFuneral } from '../services/SaveService'
import { useSaveStore } from '../store/save'
import { useUIStore } from '../store/ui'
import { useAuthStore } from '../store/auth'

/** 稀有度由低到高，用来挑出「今天摊上最好的那个」。 */
const RARE_ORDER = RARES.map((r) => r.type)

/** 标牌位置。与 LudusPlan 的 PLOT_LAYOUT 对齐 —— 改一处要改两处。 */
const POS: Record<FacilityKey, { x: number; y: number }> = {
  arena: { x: 0.5, y: 0.46 },
  seating: { x: 0.5, y: 0.17 },
  training: { x: 0.215, y: 0.33 },
  infirmary: { x: 0.785, y: 0.33 },
  kitchen: { x: 0.215, y: 0.65 },
  smithy: { x: 0.785, y: 0.65 },
  brothel: { x: 0.5, y: 0.73 },
}

export function HomePage() {
  const save = useSaveStore((s) => s.save)
  const grantGold = useSaveStore((s) => s.grantGold)
  const advanceDay = useSaveStore((s) => s.advanceDay)
  const advancingDay = useSaveStore((s) => s.advancingDay)
  const dailyReport = useSaveStore((s) => s.lastDailyReport)
  const clearDailyReport = useSaveStore((s) => s.clearDailyReport)
  const expandBarracks = useSaveStore((s) => s.expandBarracks)
  const upgradeFacility = useSaveStore((s) => s.upgradeFacility)
  const trainFighter = useSaveStore((s) => s.trainFighter)
  const repayDebt = useSaveStore((s) => s.repayDebt)
  const pendingFallen = useSaveStore((s) => s.pendingFallen)
  const markStory = useSaveStore((s) => s.markStory)
  const buryFallen = useSaveStore((s) => s.buryFallen)
  const expandEstate = useSaveStore((s) => s.expandEstate)
  const sendExpedition = useSaveStore((s) => s.sendExpedition)
  const restart = useSaveStore((s) => s.restart)
  const startMatch = useSaveStore((s) => s.startMatch)
  const navigate = useUIStore((s) => s.navigate)
  const user = useAuthStore((s) => s.user)
  const signOut = useAuthStore((s) => s.signOut)
  const i18n = useI18n()
  const { t, rich, locale } = i18n

  const [openFacility, setOpenFacility] = useState<FacilityKey | null>(null)
  const [openMatch, setOpenMatch] = useState<ScheduledMatch | null>(null)
  const markGuide = useSaveStore((s) => s.markGuide)
  // 写盘是异步的（Firestore），点了就得立刻消失，不能等回执
  const [letterClosed, setLetterClosed] = useState(false)
  const [guideClosed, setGuideClosed] = useState(false)
  /** 非空 = 这张名帖是"自己攒的局"，可以挑档次与票价 */
  const [hostingTier, setHostingTier] = useState<MatchTier | null>(null)
  const [showSchedule, setShowSchedule] = useState(true)
  const [showLedger, setShowLedger] = useState(false)
  const [showEstate, setShowEstate] = useState(false)
  const [showExpedition, setShowExpedition] = useState(false)
  const [showHandbook, setShowHandbook] = useState(false)
  /** 手册里点了「重读」的那一段（不记已看、不再发奖励） */
  const [replayBeat, setReplayBeat] = useState<StoryBeatDef | null>(null)
  /** 刚演完、写盘还没回来的那一段 —— 写盘是异步的，点完得立刻消失 */
  const [doneBeat, setDoneBeat] = useState<string | null>(null)
  /** 刚挑完赏赐、写盘还没回来的那一季 */
  const [claimedSeason, setClaimedSeason] = useState<number | null>(null)
  const claimSeason = useSaveStore((s) => s.claimSeason)
  /** 大厅 / 训练所平面图 */
  const [view, setView] = useState<'hall' | 'ludus'>('hall')

  const alive = useMemo(
    () => save?.fighters.filter((f) => f.status !== 'dead' && f.status !== 'retired') ?? [],
    [save],
  )
  const injured = useMemo(() => save?.fighters.filter((f) => f.status === 'injured') ?? [], [save])
  // 今天在院子里的人：3D 训练所里走动、练剑（出征的、养伤的不在）
  const homeFighters = useMemo(() => {
    if (!save) return []
    const out = awayFighterIds(save.expeditions)
    return alive.filter((f) => f.status !== 'injured' && !out.has(f.id))
  }, [save, alive])
  const stock = useMemo(
    () => (save ? marketStock(save.ownerId, save.manager.dayIndex) : []),
    [save],
  )

  // 标牌上的实况。这是「不点进去就知道院子今天什么样」的关键。
  const plots = useMemo<PlotInfo[]>(() => {
    if (!save) return []
    const smithLv = levelOf(save.facilities, 'smithy')
    const trainLv = levelOf(save.facilities, 'training')
    return FACILITY_ORDER.filter((k) => k !== 'brothel' || levelOf(save.facilities, k) > 0).map(
      (key) => {
        const level = levelOf(save.facilities, key)
        let status: string | undefined
        let alert = false
        if (level === 0) {
          status = t('home.plot.build')
        } else if (key === 'infirmary') {
          status =
            injured.length > 0 ? t('home.plot.inBed', { n: injured.length }) : t('home.plot.empty')
          alert = injured.length > 0
        } else if (key === 'smithy') {
          status = t('home.plot.forged', { n: smithLv * 2 })
        } else if (key === 'training') {
          status = trainLv > 1 ? t('home.plot.skillUp') : t('home.plot.weekly')
        } else if (key === 'arena') {
          status = t('home.plot.roster', { n: alive.length })
        }
        const name = ludusText(locale, 'facility', key, FACILITIES[key].name)
        const tier = level < 3 ? FACILITIES[key].tiers[level as 0 | 1 | 2] : undefined
        const next = tier
          ? { cost: tier.cost, affordable: save.manager.gold >= tier.cost }
          : undefined
        return { key, name, level, status, alert, next, ...POS[key] }
      },
    )
  }, [save, injured.length, alive.length, t, locale])

  if (!save) return null
  const { manager } = save
  const toNext = prestigeToNextStatus(manager.prestige)
  const schedule = generateDaySchedule(save.ownerId, manager.dayIndex)
  const played = save.playedMatchIds ?? []
  const hostedToday = played.some(isHostedId)
  const openMatches = schedule.filter((m) => !played.includes(m.id)).length
  const beds = barracksOf(save)
  // 引导进度从存档推导；"信看过没""单子收起没""自办过没"记在 save.guide 里，
  // 所以换设备、换浏览器都跟着账号走
  const guide = guideProgress(save)
  const letterOpen = shouldShowOpeningLetter(save) && !letterClosed
  const guideOff = (save.guide?.dismissed ?? false) || guideClosed
  // 剧情 / 老教头的话：别的对话框都关着的时候才出来，一次一段
  const anyDialog =
    letterOpen ||
    !!openMatch ||
    !!openFacility ||
    !!dailyReport ||
    pendingFallen.length > 0 ||
    showLedger ||
    showEstate ||
    showExpedition ||
    showHandbook
  // 赛季落幕的结算排在剧情前面：先挑完赏赐，新一季的开场戏才演
  const review = pendingSeasonReview(save)
  const reviewNow = !anyDialog && review && review.season !== claimedSeason ? review : undefined
  const beat = pendingBeat(save)
  const storyBeatNow = !anyDialog && !reviewNow && beat && beat.id !== doneBeat ? beat : undefined
  const seasonGain = Math.max(0, manager.prestige - seasonTally(save).prestige0)
  const listedCount = save.listings?.length ?? 0
  // 门牌上只报「今天摊上最好的是什么」—— 那是玩家决定去不去的唯一依据。
  // 报「4 人待售」等于没报：数字每天都一样。
  const estate = estateState(manager.estateTier)
  const away = awayFighterIds(save.expeditions)
  const awayCount = away.size
  const outCount = save.expeditions?.length ?? 0
  const nextReturn =
    outCount > 0
      ? Math.max(0, Math.min(...save.expeditions!.map((e) => e.returnsDay - manager.dayIndex)))
      : null
  const bought = save.boughtMarketIds ?? []
  const onOffer = stock.filter((s) => !bought.includes(s.id))
  const best = onOffer.reduce<(typeof onOffer)[number] | undefined>(
    (b, s) =>
      !b || RARE_ORDER.indexOf(s.fighter.rare) > RARE_ORDER.indexOf(b.fighter.rare) ? s : b,
    undefined,
  )
  // 当家斗士：在家的人里稀有度最高、同档看属性总和
  const lead = alive
    .filter((f) => !away.has(f.id))
    .reduce<(typeof alive)[number] | undefined>((b, f) => {
      if (!b) return f
      const d = RARE_ORDER.indexOf(f.rare) - RARE_ORDER.indexOf(b.rare)
      if (d !== 0) return d > 0 ? f : b
      const sum = (x: typeof f) => x.properties.reduce((a, v) => a + v, 0)
      return sum(f) > sum(b) ? f : b
    }, undefined)
  const plotsToBuild = plots.filter((p) => p.level === 0).length
  const marketHint = best
    ? t('home.marketBest', { rare: i18n.rare(best.fighter.rare), price: best.price })
    : t('home.marketEmpty')
  const sep = t('home.listSep')
  const names = (list: readonly string[]) => list.map((n) => i18n.givenName(n)).join(sep)

  const facilityDetail = (key: FacilityKey): string | undefined => {
    if (key === 'infirmary' && injured.length > 0) {
      return injured
        .map((f) =>
          t('home.infirmaryPatient', {
            name: i18n.givenName(f.name),
            n: f.injuryDaysLeft ?? 1,
          }),
        )
        .join(sep)
    }
    if (key === 'arena') return t('home.arenaAudience', { n: manager.audience })
    return undefined
  }

  // 破产是终局 —— 接管整块屏幕，别的什么都不用画了
  if (save.bankruptAt) {
    return <BankruptScreen save={save} onRestart={() => void restart()} />
  }

  return (
    // 手机竖屏（< md）：大厅改成一列往下滚，桌面那些绝对定位的块各自 max-md: 回到文档流里按 order 排
    <div
      className={`relative h-screen w-screen overflow-hidden ${
        view === 'hall'
          ? 'max-md:flex max-md:h-auto max-md:min-h-screen max-md:flex-col max-md:overflow-x-hidden max-md:pb-8'
          : ''
      }`}
    >
      {view === 'ludus' ? (
        <>
          <LudusPlan
            facilities={save.facilities}
            plots={plots}
            onPick={setOpenFacility}
            fighters={homeFighters}
          />
          <button
            onClick={() => setView('hall')}
            className="cut absolute left-5 top-[100px] z-20 bg-night-900/90 max-md:top-[236px] px-5 py-2 text-sm font-black text-white shadow-[inset_0_0_0_1px_rgba(91,140,255,.6)] transition hover:bg-cobalt-500"
          >
            ‹ {t('home.backHall')}
          </button>
        </>
      ) : (
        <>
          {/* 竞技场全景当底，左右两边和下沿压暗，人和菜单才立得住 */}
          <div
            className="absolute inset-0 bg-cover bg-center max-md:fixed"
            style={{ backgroundImage: `url(${import.meta.env.BASE_URL}ui/arena-backdrop.webp)` }}
          />
          <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(5,10,30,.94)_0%,rgba(5,10,30,.6)_30%,rgba(5,10,30,.15)_52%,rgba(5,10,30,.62)_74%,rgba(5,10,30,.95)_100%),linear-gradient(0deg,rgba(5,10,30,.96)_0%,rgba(5,10,30,0)_40%),linear-gradient(180deg,rgba(5,10,30,.85)_0%,rgba(5,10,30,0)_18%)]" />
          <div className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(-60deg,transparent_0_34px,rgba(255,255,255,.025)_34px_36px)]" />
          <HallHero
            fighter={lead}
            onOpen={(f) => navigate('fighter-detail', { fighterId: f.id })}
            onMarket={() => navigate('recruit')}
          />
        </>
      )}

      {/* 顶上一条深色带，徽记、日子、资源都压在它上面 */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[84px] bg-gradient-to-b from-night-950/95 to-night-950/0" />

      {/* 顶栏：桌面上各块各自绝对定位（contents 不占位）；手机上排成一行 + 一排资源 */}
      <div className="contents max-md:relative max-md:z-20 max-md:order-1 max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-3 max-md:gap-y-2 max-md:px-3 max-md:pt-3">
        {/* ── 左上：经理徽记 ─────────────────────────── */}
        <button
          onClick={() => navigate('collection')}
          className="group absolute left-5 top-4 z-20 flex items-center gap-3 text-left max-md:static max-md:gap-2"
        >
          <span className="cut grid h-12 w-14 place-items-center bg-gradient-to-br from-gold-400 to-gold-600 text-xl font-black text-[#201300] [--cut:12px] transition group-hover:brightness-110">
            {t('home.badge')}
          </span>
          <span>
            <span className="block text-lg font-black text-white">{manager.name}</span>
            <span className="block text-[13px] text-ink-500">
              {t('home.statusLine', {
                title: statusTitle(
                  locale,
                  manager.socialStatus,
                  socialStatusTitle(manager.socialStatus),
                ),
                n: manager.socialStatus,
              })}
            </span>
          </span>
        </button>

        {/* 语言切换：挂在经理徽记下面 */}
        <LanguageSwitcher className="absolute left-[260px] top-[26px] z-20 bg-night-900/80 max-md:static max-md:order-last" />
        {/* 经理手册：规矩随时能翻，演过的剧情能重读 */}
        {/* 百科：技能、天赋、武器、设施……从数据表现生成的总表 */}
        <div className="absolute left-[440px] top-[24px] z-20 flex gap-2 max-md:static max-md:order-last">
          <button
            onClick={() => setShowHandbook(true)}
            className="cut bg-night-900/80 px-4 py-1 text-xs font-bold text-gold-200 shadow-[inset_0_0_0_1px_rgba(245,184,46,.5)] transition [--cut:8px] hover:bg-gold-400/15"
          >
            ? {t('handbook.open')}
          </button>
          <button
            onClick={() => navigate('codex')}
            title={t('codex.hint')}
            className="cut bg-night-900/80 px-4 py-1 text-xs font-bold text-gold-200 shadow-[inset_0_0_0_1px_rgba(245,184,46,.5)] transition [--cut:8px] hover:bg-gold-400/15"
          >
            ◆ {t('codex.open')}
          </button>
        </div>

        {/* ── 右上：资源 ─────────────────────────────── */}
        <StatusBar
          gold={manager.gold}
          prestige={manager.prestige}
          influence={manager.influence}
          lifestock={manager.lifestock}
          toNextStatus={toNext}
          email={user?.email ?? undefined}
          onSignOut={() => void signOut()}
          onOpenLedger={() => setShowLedger(true)}
        />

        {/* ── 顶中：日子，同时就是日历入口 ───────────── */}
        <CalendarStamp
          seasonDay={seasonDay(manager.dayIndex)}
          season={seasonOf(manager.dayIndex)}
          seasonDays={SEASON_DAYS}
          seasonPrestige={seasonGain}
          rating={ratingFor(seasonGain)}
          onOpen={() => navigate('calendar')}
        />
      </div>

      {/* ── 右侧：菜单（训练所平面图里收起，免得盖住房子） ── */}
      {view === 'hall' && (
        <nav className="absolute right-8 top-[96px] z-20 flex w-[min(25vw,340px)] flex-col gap-2 max-md:relative max-md:right-auto max-md:top-auto max-md:order-4 max-md:mx-3 max-md:mt-5 max-md:grid max-md:w-auto max-md:grid-cols-2">
          <MenuTile
            featured
            onClick={() => navigate('recruit')}
            kicker={t('home.kicker.market')}
            label={t('home.market')}
            hint={beds.full ? t('home.noBeds') : marketHint}
            warn={beds.full}
          />
          <MenuTile
            onClick={() => navigate('collection')}
            kicker={t('home.kicker.roster')}
            label={t('home.roster')}
            hint={`${t('home.rosterCount', { n: alive.length })} · ${beds.used} / ${beds.beds}${
              injured.length ? t('home.rosterInjured', { n: injured.length }) : ''
            }${listedCount ? t('home.rosterListed', { n: listedCount }) : ''}${
              awayCount ? t('home.rosterAway', { n: awayCount }) : ''
            }`}
          />
          <MenuTile
            onClick={() => setView('ludus')}
            kicker={t('home.kicker.ludus')}
            label={t('home.ludus')}
            hint={
              plotsToBuild > 0
                ? t('home.ludusHint', { n: plotsToBuild })
                : t('home.ludusBuilt', { n: plots.length })
            }
          />
          <MenuTile
            onClick={() => setShowEstate(true)}
            kicker={t('home.kicker.estate')}
            label={t('home.estate')}
            hint={
              estate.lifestock > 0
                ? t('home.estateYield', { n: estate.lifestock })
                : t('home.estateNone')
            }
            warn={estate.lifestock === 0}
          />
          <MenuTile
            onClick={() => setShowExpedition(true)}
            kicker={t('home.kicker.expedition')}
            label={t('home.expedition')}
            hint={
              outCount > 0
                ? `${t('home.expeditionOut', { n: outCount })}${
                    nextReturn !== null ? t('home.expeditionBack', { n: nextReturn }) : ''
                  }`
                : t('home.expeditionIdle')
            }
          />
          <MenuTile
            onClick={() => navigate('calendar')}
            kicker={t('home.kicker.calendar')}
            label={t('home.calendar')}
            hint={t('home.calendarHint', {
              day: seasonDay(manager.dayIndex),
              days: SEASON_DAYS,
            })}
          />
        </nav>
      )}

      {/* ── 右中：床位 ─────────────────────────────── */}
      {view === 'ludus' && (
        <div className="tablet absolute right-5 top-1/2 z-20 -translate-y-1/2 px-4 py-3 text-right max-md:bottom-4 max-md:right-3 max-md:top-auto max-md:translate-y-0">
          <div className="text-[12px] tracking-[0.2em] text-parchment-200">
            {t('home.barracks')}
          </div>
          <div className="mt-1 flex justify-end gap-0.5">
            {Array.from({ length: Math.max(beds.beds, beds.used) }, (_, i) => (
              <span
                key={i}
                className={`h-3 w-2 rounded-[1px] ${
                  i >= beds.beds
                    ? 'bg-blood-600'
                    : i < beds.used
                      ? 'bg-bronze-600'
                      : 'border border-bronze-600/40'
                }`}
              />
            ))}
          </div>
          <div className="mt-1 font-serif text-sm tabular-nums text-parchment-100">
            {beds.used} / {beds.beds}
          </div>
          {beds.over && <div className="text-[12px] text-blood-400">{t('home.overfull')}</div>}
          {beds.nextTier && (
            <button
              onClick={() => void expandBarracks()}
              disabled={manager.gold < beds.nextTier.cost}
              className="mt-1 text-[12px] text-bronze-400 underline decoration-dotted hover:text-bronze-300 disabled:text-ink-300 disabled:no-underline"
            >
              {t('home.expand', { cost: beds.nextTier.cost })}
            </button>
          )}
        </div>
      )}

      {/* ── 右下：收工 ─────────────────────────────── */}
      <div
        className={`absolute bottom-5 right-8 z-30 text-center max-md:relative max-md:bottom-auto max-md:right-auto max-md:order-6 max-md:mx-3 max-md:mt-5 ${
          view === 'ludus' ? 'max-md:hidden' : ''
        }`}
      >
        <button
          onClick={() => void advanceDay()}
          disabled={advancingDay}
          className="cut btn-cobalt flex h-[118px] w-[164px] max-md:h-20 max-md:w-full flex-col items-center justify-center shadow-[inset_0_-3px_0_var(--color-gold-400)] [--cut:18px] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span
            className={`font-black tracking-[0.12em] ${locale === 'zh' ? 'text-4xl' : 'text-2xl'}`}
          >
            {advancingDay ? '…' : t('home.endDay')}
          </span>
          <span className="kicker mt-1 text-xs text-[#dce6ff]">END DAY</span>
        </button>
        <div className="mt-1.5 text-[13px] text-ink-500">
          {openMatches > 0 ? t('home.boutsLeft', { n: openMatches }) : t('home.boutsDone')}
        </div>
        {/* 调试用的钱袋只在本地开发时出现 ——
            线上给人玩的时候，一个"点一下 +5000"的按钮会把经济那条线整个抽掉 */}
        {import.meta.env.DEV && (
          <button
            onClick={() => void grantGold(5000)}
            className="mt-0.5 text-[12px] text-ink-300 underline decoration-dotted hover:text-bronze-400"
          >
            {t('home.devGold')}
          </button>
        )}
      </div>

      {/* 讣告排在最前：远征没回来的人也在这条队列里，死讯比日常账目要紧 */}
      {pendingFallen.length > 0 && (
        <DeathLetterModal
          fallen={pendingFallen[0]}
          remaining={pendingFallen.length - 1}
          canAffordFuneral={canAffordFuneral(save)}
          onFuneral={() => void buryFallen(true)}
          onDismiss={() => void buryFallen(false)}
        />
      )}

      {showEstate && (
        <EstateDialog
          tier={manager.estateTier}
          gold={manager.gold}
          onUpgrade={() => void expandEstate()}
          onClose={() => setShowEstate(false)}
        />
      )}

      {showExpedition && (
        <ExpeditionDialog
          save={save}
          onClose={() => setShowExpedition(false)}
          onSend={(kind, ids) => {
            setShowExpedition(false)
            void sendExpedition(kind, ids)
          }}
        />
      )}

      {showLedger && (
        <LedgerDialog
          ledger={buildLedger({
            manager,
            fighters: save.fighters,
            facilities: save.facilities,
            debt: save.debt,
            openMatches: schedule.filter((m) => !played.includes(m.id)),
          })}
          onClose={() => setShowLedger(false)}
        />
      )}

      {/* ── 左下：借据（欠债时才有） ──────────────── */}
      {save.debt && (
        <DebtTablet
          debt={save.debt}
          gold={manager.gold}
          dayIndex={manager.dayIndex}
          onRepay={(amt) => void repayDebt(amt)}
        />
      )}

      {/* ── 下沿：今日赛程 ─────────────────────────── */}
      <div
        className={`absolute bottom-0 left-0 right-[210px] z-20 max-md:relative max-md:bottom-auto max-md:right-auto max-md:order-5 max-md:mt-12 ${
          view === 'ludus' ? 'max-md:hidden' : ''
        }`}
      >
        <button
          onClick={() => setShowSchedule((v) => !v)}
          className="absolute -top-8 left-14 flex items-baseline gap-3 max-md:left-3"
        >
          <span className="kicker text-lg text-gold-400">{t('home.kicker.today')}</span>
          <span className="text-sm font-bold text-ink-700">
            {t('home.scheduleTab', { n: openMatches })} {showSchedule ? '▾' : '▴'}
          </span>
        </button>
        {showSchedule && (
          <div className="px-14 pb-5 pt-2 max-md:px-3 max-md:pb-0">
            <div className="flex h-[176px] items-stretch gap-3 overflow-x-auto pb-1">
              {!guideOff && (
                <GuideScroll
                  progress={guide}
                  onDismiss={() => {
                    setGuideClosed(true)
                    void markGuide({ dismissed: true })
                  }}
                />
              )}
              <ScheduleBoard compact save={save} matches={schedule} onEnter={setOpenMatch} />
              <button
                disabled={hostedToday}
                onClick={() => {
                  setHostingTier('daily')
                  setOpenMatch(hostedMatch('daily', manager.dayIndex))
                }}
                className="cut-card flex w-60 shrink-0 flex-col justify-between bg-gradient-to-br from-night-700/95 to-night-900/95 px-5 py-3 text-left shadow-[inset_0_2px_0_var(--color-gold-400)] transition [--cut:12px] enabled:hover:-translate-y-0.5 disabled:opacity-50"
              >
                <div>
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <h3 className="text-lg font-black tracking-wide text-gold-200">
                      {t('home.host.title')}
                    </h3>
                    <span className="text-xs text-ink-500">{t('home.host.tag')}</span>
                  </div>
                  <p className="mt-1 text-[13px] leading-5 text-ink-700">{t('home.host.desc')}</p>
                </div>
                <div className="mt-2 text-xs tabular-nums text-ink-500">
                  {hostedToday
                    ? t('home.host.doneToday')
                    : t('home.host.footer', {
                        n: manager.audience,
                        cost: TIER_AUDIENCE.daily.hostCost,
                      })}
                </div>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── 对话框 ─────────────────────────────────── */}
      {reviewNow && (
        <SeasonReviewDialog
          key={reviewNow.season}
          record={reviewNow}
          onClaim={(boon) => {
            setClaimedSeason(reviewNow.season)
            void claimSeason(reviewNow.season, boon)
          }}
        />
      )}

      {storyBeatNow && !replayBeat && (
        <StoryDialog
          key={storyBeatNow.id}
          beat={storyBeatNow}
          onDone={(go) => {
            setDoneBeat(storyBeatNow.id)
            void markStory(storyBeatNow.id)
            if (go === 'market') navigate('recruit')
            if (go === 'training') setView('ludus')
          }}
        />
      )}

      {replayBeat && (
        <StoryDialog key={replayBeat.id} beat={replayBeat} onDone={() => setReplayBeat(null)} />
      )}

      {showHandbook && !replayBeat && (
        <Handbook
          seen={seenBeats(save)}
          legends={legendWall(save)}
          onReplay={setReplayBeat}
          onClose={() => setShowHandbook(false)}
        />
      )}

      {letterOpen && (
        <OpeningLetter
          managerName={manager.name}
          gold={manager.gold}
          onClose={() => {
            setLetterClosed(true)
            void markGuide({ letterSeen: true })
          }}
        />
      )}

      {openMatch && (
        <MatchDialog
          match={openMatch}
          save={save}
          onClose={() => {
            setOpenMatch(null)
            setHostingTier(null)
          }}
          hosted={hostingTier !== null}
          onStart={(plan) => {
            setOpenMatch(null)
            setHostingTier(null)
            navigate('battle', { match: plan.match })
            void startMatch(plan)
          }}
        />
      )}

      {openFacility && (
        <FacilityDialog
          facilityKey={openFacility}
          facilities={save.facilities}
          gold={manager.gold}
          detail={facilityDetail(openFacility)}
          onUpgrade={(k) => void upgradeFacility(k)}
          onClose={() => setOpenFacility(null)}
        >
          {openFacility === 'training' && levelOf(save.facilities, 'training') > 0 ? (
            <TrainingRoom
              save={save}
              fighters={alive.filter((f) => !away.has(f.id))}
              onTrain={(id, target) => void trainFighter(id, target)}
            />
          ) : openFacility === 'infirmary' && levelOf(save.facilities, 'infirmary') > 0 ? (
            <InfirmaryRoom
              save={save}
              onOpen={(f) => {
                setOpenFacility(null)
                navigate('fighter-detail', { fighterId: f.id })
              }}
            />
          ) : undefined}
        </FacilityDialog>
      )}

      {dailyReport && (
        <div
          className="absolute inset-0 z-50 grid place-items-center bg-sand-950/75 px-4 backdrop-blur-[2px]"
          onClick={clearDailyReport}
        >
          <div
            className="parchment max-h-[82vh] w-full max-w-xl overflow-y-auto rounded-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-1 bg-gradient-to-r from-blood-700 via-bronze-600 to-blood-700" />
            <div className="px-7 py-6">
              <h2 className="font-serif text-2xl text-ink-900">
                {t('dayReport.title', { day: dailyReport.dayIndex })}
              </h2>
              <div className="my-3 h-px bg-ink-900/15" />

              <ul className="space-y-1 font-serif text-sm leading-6 text-ink-700">
                <li>{t('dayReport.influence', { n: dailyReport.influenceGain })}</li>
                <li>
                  {t('dayReport.food', { n: dailyReport.lifestockCost })}
                  {dailyReport.kitchenSaved > 0 && (
                    <span className="text-ink-500">
                      {t('dayReport.kitchenSaved', { n: dailyReport.kitchenSaved })}
                    </span>
                  )}
                  {t('dayReport.end')}
                  {dailyReport.lifestockEmpty && (
                    <span className="text-blood-700">{t('dayReport.storeEmpty')}</span>
                  )}
                </li>
                {dailyReport.estate.lifestock > 0 && (
                  <li>
                    {t('dayReport.estate', {
                      name: ludusText(
                        locale,
                        'estate',
                        dailyReport.estate.name,
                        dailyReport.estate.name,
                      ),
                      n: dailyReport.estate.lifestock,
                    })}
                    <span className="text-ink-500">
                      {t('dayReport.estateCost', { gold: dailyReport.estate.gold })}
                    </span>
                    {t('dayReport.end')}
                  </li>
                )}
                {dailyReport.patronGold > 0 && (
                  <li className="text-ink-900">
                    {t('dayReport.patron', { n: dailyReport.patronGold })}
                  </li>
                )}
                {dailyReport.recovered.length > 0 && (
                  <li>{t('dayReport.recovered', { names: names(dailyReport.recovered) })}</li>
                )}
                {dailyReport.stillInjured > 0 && (
                  <li>{t('dayReport.stillInjured', { n: dailyReport.stillInjured })}</li>
                )}
              </ul>

              {dailyReport.upkeep.lines.length > 0 && (
                <div className="mt-3 border-t border-ink-900/15 pt-2">
                  <div className="text-[12px] uppercase tracking-widest text-ink-500">
                    {t('dayReport.upkeep')}
                  </div>
                  <ul className="mt-1 space-y-0.5 text-xs text-ink-700">
                    {dailyReport.upkeep.lines.map((l) => (
                      <li key={l.key} className="flex justify-between tabular-nums">
                        <span>{ludusText(locale, 'facility', l.key, l.name)}</span>
                        <span>
                          {l.gold !== 0 &&
                            t('dayReport.gold', { n: `${l.gold > 0 ? '+' : ''}${l.gold}` })}
                          {l.gold !== 0 && l.lifestock !== 0 && ' · '}
                          {l.lifestock !== 0 && t('dayReport.supplies', { n: l.lifestock })}
                        </span>
                      </li>
                    ))}
                    <li className="flex justify-between border-t border-ink-900/10 pt-1 font-serif tabular-nums">
                      <span>{t('dayReport.total')}</span>
                      <span className={dailyReport.upkeep.gold < 0 ? 'text-blood-700' : ''}>
                        {t('dayReport.gold', {
                          n: `${dailyReport.upkeep.gold > 0 ? '+' : ''}${dailyReport.upkeep.gold}`,
                        })}
                        {dailyReport.upkeep.lifestock !== 0 &&
                          ` · ${t('dayReport.supplies', { n: dailyReport.upkeep.lifestock })}`}
                      </span>
                    </li>
                  </ul>
                </div>
              )}

              {dailyReport.expeditions.length > 0 && (
                <div className="mt-3 border-t border-ink-900/15 pt-2">
                  <div className="text-[12px] tracking-widest text-ink-500">
                    {t('dayReport.expeditions')}
                  </div>
                  {dailyReport.expeditions.map((e, i) => (
                    <div key={i} className="mt-1 font-serif text-sm leading-6 text-ink-700">
                      <div>
                        {rich('dayReport.expeditionBack', {
                          label: (
                            <span className="text-ink-900">
                              {ludusText(locale, 'expedition', e.kind, e.label, 'label')}
                            </span>
                          ),
                          names: names(e.names),
                        })}
                      </div>
                      <div className="tabular-nums">
                        {rich('dayReport.broughtBack', {
                          n: <span className="text-ink-900">+{e.lifestock}</span>,
                        })}
                        {e.gold > 0 && t('dayReport.broughtGold', { n: e.gold })}
                        {e.influence > 0 && t('dayReport.broughtInfluence', { n: e.influence })}
                        {e.prestige > 0 && t('dayReport.broughtPrestige', { n: e.prestige })}
                        {t('dayReport.end')}
                      </div>
                      {e.captives.length > 0 && (
                        <div>
                          {rich('dayReport.captives', {
                            list: (
                              <span className="text-ink-900">
                                {e.captives
                                  .map((c) =>
                                    t('dayReport.captive', {
                                      name: i18n.fullName(c),
                                      rare: i18n.rare(c.rare),
                                    }),
                                  )
                                  .join(sep)}
                              </span>
                            ),
                          })}
                        </div>
                      )}
                      {e.sold.length > 0 && (
                        <div className="text-ink-500">
                          {t('dayReport.sold', {
                            names: names(e.sold.map((x) => x.name)),
                            n: e.sold.reduce((s, x) => s + x.price, 0),
                          })}
                        </div>
                      )}
                      {e.injured.length > 0 && (
                        <div className="text-blood-700">
                          {t('dayReport.injured', { names: names(e.injured) })}
                        </div>
                      )}
                      {e.died.length > 0 && (
                        <div className="font-serif text-blood-700">
                          {t('dayReport.died', { names: names(e.died.map((f) => f.name)) })}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {dailyReport.awayCount > 0 && (
                <p className="mt-2 font-serif text-sm text-ink-500">
                  {t('dayReport.away', { n: dailyReport.awayCount })}
                </p>
              )}

              {(dailyReport.finance.bought > 0 ||
                dailyReport.finance.borrowed > 0 ||
                dailyReport.finance.forcedRepay > 0 ||
                dailyReport.finance.owed > 0) && (
                <div className="mt-3 border-t border-ink-900/15 pt-2">
                  <div className="text-[12px] uppercase tracking-widest text-ink-500">
                    {t('dayReport.finance')}
                  </div>
                  <ul className="mt-1 space-y-0.5 font-serif text-sm leading-6 text-ink-700">
                    {dailyReport.finance.bought > 0 && (
                      <li>
                        {rich('dayReport.bought', {
                          n: dailyReport.finance.bought,
                          cost: (
                            <span className="tabular-nums text-blood-700">
                              {t('dayReport.boughtCost', { n: dailyReport.finance.boughtCost })}
                            </span>
                          ),
                        })}
                      </li>
                    )}
                    {dailyReport.finance.interest > 0 && (
                      <li className="text-ink-500">
                        {rich('dayReport.interest', {
                          n: <span className="tabular-nums">{dailyReport.finance.interest}</span>,
                        })}
                      </li>
                    )}
                    {dailyReport.finance.borrowed > 0 && (
                      <li className="text-blood-700">
                        {rich('dayReport.borrowed', {
                          n: <span className="tabular-nums">{dailyReport.finance.borrowed}</span>,
                        })}
                      </li>
                    )}
                    {dailyReport.finance.forcedRepay > 0 && (
                      <li>
                        {rich('dayReport.forcedRepay', {
                          n: (
                            <span className="tabular-nums">
                              {dailyReport.finance.forcedRepay.toLocaleString()}
                            </span>
                          ),
                        })}
                      </li>
                    )}
                    {dailyReport.finance.owed > 0 && (
                      <li
                        className={
                          (dailyReport.finance.daysLeft ?? 99) <= LOAN.warnDays
                            ? 'font-serif text-blood-700'
                            : ''
                        }
                      >
                        {rich('dayReport.owed', {
                          n: (
                            <span className="tabular-nums">
                              {dailyReport.finance.owed.toLocaleString()}
                            </span>
                          ),
                        })}
                        {dailyReport.finance.daysLeft !== undefined &&
                          t('dayReport.owedDays', { n: dailyReport.finance.daysLeft })}
                        {t('dayReport.end')}
                      </li>
                    )}
                  </ul>
                </div>
              )}

              {(dailyReport.listings.sold.length > 0 ||
                dailyReport.listings.expired.length > 0) && (
                <div className="mt-3 border-t border-ink-900/15 pt-2 text-sm text-ink-700">
                  {dailyReport.listings.sold.map((x) => (
                    <div key={x.fighterId} className="flex justify-between font-serif">
                      <span>{t('dayReport.listingSold', { name: i18n.givenName(x.name) })}</span>
                      <span className="tabular-nums text-ink-900">
                        {t('dayReport.gold', { n: `+${x.price}` })}
                      </span>
                    </div>
                  ))}
                  {dailyReport.listings.expired.map((x) => (
                    <div key={x.fighterId} className="font-serif text-ink-500">
                      {t('dayReport.listingExpired', { name: i18n.givenName(x.name) })}
                    </div>
                  ))}
                </div>
              )}

              {dailyReport.event && (
                <div
                  className={`mt-4 border-l-4 py-2 pl-4 ${
                    dailyReport.event.tone === 'bad'
                      ? 'border-blood-700 bg-blood-700/5'
                      : dailyReport.event.tone === 'good'
                        ? 'border-bronze-600 bg-bronze-600/10'
                        : 'border-ink-500 bg-ink-900/5'
                  }`}
                >
                  <div className="font-serif text-base text-ink-900">
                    {ludusText(
                      locale,
                      'event',
                      dailyReport.event.kind,
                      dailyReport.event.title,
                      'title',
                    )}
                  </div>
                  <p className="mt-0.5 font-serif text-sm leading-6 text-ink-700">
                    {ludusEventText(locale, dailyReport.event, i18n.givenName)}
                  </p>
                </div>
              )}

              <div className="mt-6 flex justify-end">
                <Button onClick={clearDailyReport}>{t('dayReport.ok')}</Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
