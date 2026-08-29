// 主界面 = 一块游戏画面，不是一份会滚动的文档。
//
//   中间   角斗士学校的俯视平面图，点房子开对话框
//   四边   经理徽记、资源、招募/名册/日历、床位、收工
//   下沿   今日赛程的名帖
//   细节   全部折进对话框
//
// 页面本身不滚动 —— 滚动只发生在对话框与赛程抽屉内部。

import { useMemo, useState } from 'react'

import { BankruptScreen } from '../components/BankruptScreen'
import { Button } from '../components/Button'
import { CalendarStamp } from '../components/CalendarStamp'
import { DeathLetterModal } from '../components/DeathLetterModal'
import { DebtTablet } from '../components/DebtTablet'
import { GuideScroll } from '../components/GuideScroll'
import { OpeningLetter } from '../components/OpeningLetter'
import { EstateDialog } from '../components/EstateDialog'
import { ExpeditionDialog } from '../components/ExpeditionDialog'
import { FacilityDialog } from '../components/FacilityDialog'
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
  hostedMatch,
  shouldShowOpeningLetter,
  levelOf,
  marketStock,
  type ScheduledMatch,
  prestigeToNextStatus,
  seasonDay,
  seasonOf,
  socialStatusTitle,
} from '../domain/progression'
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
  const repayDebt = useSaveStore((s) => s.repayDebt)
  const pendingFallen = useSaveStore((s) => s.pendingFallen)
  const buryFallen = useSaveStore((s) => s.buryFallen)
  const expandEstate = useSaveStore((s) => s.expandEstate)
  const sendExpedition = useSaveStore((s) => s.sendExpedition)
  const restart = useSaveStore((s) => s.restart)
  const startMatch = useSaveStore((s) => s.startMatch)
  const navigate = useUIStore((s) => s.navigate)
  const user = useAuthStore((s) => s.user)
  const signOut = useAuthStore((s) => s.signOut)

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

  const alive = useMemo(
    () => save?.fighters.filter((f) => f.status !== 'dead' && f.status !== 'retired') ?? [],
    [save],
  )
  const injured = useMemo(() => save?.fighters.filter((f) => f.status === 'injured') ?? [], [save])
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
          status = '点此动土'
        } else if (key === 'infirmary') {
          status = injured.length > 0 ? `${injured.length} 人在床` : '空着'
          alert = injured.length > 0
        } else if (key === 'smithy') {
          status = `今日 ${smithLv * 2} 件`
        } else if (key === 'training') {
          status = trainLv > 1 ? '可升技能' : '每周 3 次'
        } else if (key === 'arena') {
          status = `${alive.length} 人在册`
        }
        return { key, name: FACILITIES[key].name, level, status, alert, ...POS[key] }
      },
    )
  }, [save, injured.length, alive.length])

  if (!save) return null
  const { manager } = save
  const toNext = prestigeToNextStatus(manager.prestige)
  const schedule = generateDaySchedule(save.ownerId, manager.dayIndex)
  const played = save.playedMatchIds ?? []
  const openMatches = schedule.filter((m) => !played.includes(m.id)).length
  const beds = barracksOf(save)
  // 引导进度从存档推导；"信看过没""单子收起没""自办过没"记在 save.guide 里，
  // 所以换设备、换浏览器都跟着账号走
  const guide = guideProgress(save)
  const letterOpen = shouldShowOpeningLetter(save) && !letterClosed
  const guideOff = (save.guide?.dismissed ?? false) || guideClosed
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
  const marketHint = best ? `今日有${best.fighter.rare} · ${best.price} g` : '今天买空了'

  const facilityDetail = (key: FacilityKey): string | undefined => {
    if (key === 'infirmary' && injured.length > 0) {
      return injured.map((f) => `${f.name}（还需 ${f.injuryDaysLeft ?? 1} 天）`).join('、')
    }
    if (key === 'arena') return `观众 ${manager.audience} 人`
    return undefined
  }

  // 破产是终局 —— 接管整块屏幕，别的什么都不用画了
  if (save.bankruptAt) {
    return <BankruptScreen save={save} onRestart={() => void restart()} />
  }

  return (
    <div className="relative h-screen w-screen overflow-hidden">
      <LudusPlan facilities={save.facilities} plots={plots} onPick={setOpenFacility} />

      {/* ── 左上：经理徽记 ─────────────────────────── */}
      <button
        onClick={() => navigate('collection')}
        className="absolute left-5 top-5 z-20 flex items-center gap-3 rounded-sm border border-bronze-600/40 bg-sand-950/85 px-4 py-2.5 text-left backdrop-blur-sm transition hover:border-bronze-400"
      >
        <span className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-bronze-400 to-bronze-600 font-serif text-lg text-sand-950 shadow-[inset_0_-2px_4px_rgba(0,0,0,.45)]">
          经
        </span>
        <span>
          <span className="block font-serif text-base text-parchment-100">{manager.name}</span>
          <span className="block text-[11px] text-ink-300">
            {socialStatusTitle(manager.socialStatus)} · {manager.socialStatus} 级
          </span>
        </span>
      </button>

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
        onOpen={() => navigate('calendar')}
      />

      {/* ── 左中：去处 ─────────────────────────────── */}
      <div className="absolute left-5 top-1/2 z-20 -translate-y-1/2 space-y-2">
        <Stud
          onClick={() => navigate('recruit')}
          label="市场"
          hint={beds.full ? '没床了' : marketHint}
          warn={beds.full}
        />
        <Stud
          onClick={() => navigate('collection')}
          label="名册"
          hint={`${alive.length} 人${injured.length ? ` · ${injured.length} 卧床` : ''}${
            listedCount ? ` · ${listedCount} 待售` : ''
          }${awayCount ? ` · ${awayCount} 在外` : ''}`}
        />
        <Stud
          onClick={() => setShowEstate(true)}
          label="庄园"
          hint={estate.lifestock > 0 ? `每日 +${estate.lifestock} 用品` : '还没有地 · 粮全靠买'}
          warn={estate.lifestock === 0}
        />
        <Stud
          onClick={() => setShowExpedition(true)}
          label="远征"
          hint={
            outCount > 0
              ? `${outCount} 队在外${nextReturn !== null ? ` · ${nextReturn} 天后归` : ''}`
              : '派人出去驮粮'
          }
        />
      </div>

      {/* ── 右中：床位 ─────────────────────────────── */}
      <div className="absolute right-5 top-1/2 z-20 -translate-y-1/2 rounded-sm border border-bronze-600/30 bg-sand-950/85 px-4 py-3 text-right backdrop-blur-sm">
        <div className="text-[10px] tracking-[0.2em] text-parchment-200/80">宿舍</div>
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
        {beds.over && <div className="text-[10px] text-blood-400">超编</div>}
        {beds.nextTier && (
          <button
            onClick={() => void expandBarracks()}
            disabled={manager.gold < beds.nextTier.cost}
            className="mt-1 text-[10px] text-bronze-400 underline decoration-dotted hover:text-bronze-300 disabled:text-ink-300 disabled:no-underline"
          >
            扩建 {beds.nextTier.cost} g
          </button>
        )}
      </div>

      {/* ── 右下：收工 ─────────────────────────────── */}
      <div className="absolute bottom-6 right-6 z-30 text-center">
        <button
          onClick={() => void advanceDay()}
          disabled={advancingDay}
          className="grid h-20 w-20 place-items-center rounded-full border-2 border-parchment-50/20 bg-[radial-gradient(circle_at_35%_30%,#d8a457,#8a5a1f_62%,#5d3c13)] font-serif text-lg text-[#2a1c07] shadow-[0_0_28px_rgba(192,138,62,.35),inset_0_-5px_10px_rgba(0,0,0,.5)] transition hover:scale-105 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {advancingDay ? '…' : '收工'}
        </button>
        <div className="mt-1.5 text-[10px] text-ink-300">
          {openMatches > 0 ? `今日还有 ${openMatches} 场` : '场次已尽'}
        </div>
        {/* 调试用的钱袋只在本地开发时出现 ——
            线上给人玩的时候，一个"点一下 +5000"的按钮会把经济那条线整个抽掉 */}
        {import.meta.env.DEV && (
          <button
            onClick={() => void grantGold(5000)}
            className="mt-0.5 text-[10px] text-ink-300 underline decoration-dotted hover:text-bronze-400"
          >
            金主 +5000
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
      <div className="absolute bottom-0 left-0 right-36 z-20">
        <button
          onClick={() => setShowSchedule((v) => !v)}
          className="absolute -top-7 left-6 rounded-t-sm border border-b-0 border-bronze-600/40 bg-sand-950/90 px-3 py-1 font-serif text-xs text-bronze-400 backdrop-blur-sm"
        >
          今日赛程 · {openMatches} 场待战 {showSchedule ? '▾' : '▴'}
        </button>
        {showSchedule && (
          <div className="bg-gradient-to-t from-sand-950 via-sand-950/92 to-transparent px-6 pb-5 pt-8">
            <div className="flex items-stretch gap-3 overflow-x-auto pb-1">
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
                onClick={() => {
                  setHostingTier('daily')
                  setOpenMatch(hostedMatch('daily', manager.dayIndex))
                }}
                className="parchment flex w-52 shrink-0 flex-col justify-between rounded-sm px-4 py-3 text-left transition hover:-translate-y-0.5"
              >
                <div>
                  <div className="flex items-baseline gap-2">
                    <h3 className="font-serif text-base tracking-wide text-ink-900">自办一场</h3>
                    <span className="text-xs text-ink-500">你就是主办方</span>
                  </div>
                  <p className="mt-1 font-serif text-[11px] leading-5 text-ink-700">
                    掏钱布置场地、自己定票价。没有城邦彩头，门票分成归你。
                  </p>
                </div>
                <div className="mt-2 text-xs tabular-nums text-ink-500">
                  观众盘 {manager.audience} 人 · 主办费 {TIER_AUDIENCE.daily.hostCost} g 起
                </div>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── 对话框 ─────────────────────────────────── */}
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
        />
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
                第 {dailyReport.dayIndex} 日 · 晨间简报
              </h2>
              <div className="my-3 h-px bg-ink-900/15" />

              <ul className="space-y-1 font-serif text-sm leading-6 text-ink-700">
                <li>影响力自然增长 {dailyReport.influenceGain}。</li>
                <li>
                  斗士吃喝耗去生活用品 {dailyReport.lifestockCost}
                  {dailyReport.kitchenSaved > 0 && (
                    <span className="text-ink-500">（厨房省下 {dailyReport.kitchenSaved}）</span>
                  )}
                  。
                  {dailyReport.lifestockEmpty && (
                    <span className="text-blood-700">仓里已经空了，得去补货。</span>
                  )}
                </li>
                {dailyReport.estate.lifestock > 0 && (
                  <li>
                    {dailyReport.estate.name}送来生活用品 {dailyReport.estate.lifestock}
                    <span className="text-ink-500">
                      （雇工开销 {dailyReport.estate.gold} 金币）
                    </span>
                    。
                  </li>
                )}
                {dailyReport.patronGold > 0 && (
                  <li className="text-ink-900">
                    昨夜妓院来了位贵客，临走留下 {dailyReport.patronGold} 金币。
                  </li>
                )}
                {dailyReport.recovered.length > 0 && (
                  <li>{dailyReport.recovered.join('、')} 伤愈归队。</li>
                )}
                {dailyReport.stillInjured > 0 && (
                  <li>还有 {dailyReport.stillInjured} 人躺着，暂时上不了场。</li>
                )}
              </ul>

              {dailyReport.upkeep.lines.length > 0 && (
                <div className="mt-3 border-t border-ink-900/15 pt-2">
                  <div className="text-[10px] uppercase tracking-widest text-ink-500">设施维护</div>
                  <ul className="mt-1 space-y-0.5 text-xs text-ink-700">
                    {dailyReport.upkeep.lines.map((l) => (
                      <li key={l.key} className="flex justify-between tabular-nums">
                        <span>{l.name}</span>
                        <span>
                          {l.gold !== 0 && (
                            <>
                              {l.gold > 0 ? '+' : ''}
                              {l.gold} 金币
                            </>
                          )}
                          {l.gold !== 0 && l.lifestock !== 0 && ' · '}
                          {l.lifestock !== 0 && <>{l.lifestock} 用品</>}
                        </span>
                      </li>
                    ))}
                    <li className="flex justify-between border-t border-ink-900/10 pt-1 font-serif tabular-nums">
                      <span>合计</span>
                      <span className={dailyReport.upkeep.gold < 0 ? 'text-blood-700' : ''}>
                        {dailyReport.upkeep.gold > 0 ? '+' : ''}
                        {dailyReport.upkeep.gold} 金币
                        {dailyReport.upkeep.lifestock !== 0 &&
                          ` · ${dailyReport.upkeep.lifestock} 用品`}
                      </span>
                    </li>
                  </ul>
                </div>
              )}

              {dailyReport.expeditions.length > 0 && (
                <div className="mt-3 border-t border-ink-900/15 pt-2">
                  <div className="text-[10px] tracking-widest text-ink-500">远征归来</div>
                  {dailyReport.expeditions.map((e, i) => (
                    <div key={i} className="mt-1 font-serif text-sm leading-6 text-ink-700">
                      <div>
                        <span className="text-ink-900">{e.label}</span> · {e.names.join('、')}{' '}
                        回来了。
                      </div>
                      <div className="tabular-nums">
                        带回生活用品 <span className="text-ink-900">+{e.lifestock}</span>
                        {e.gold > 0 && <>、金币 +{e.gold}</>}
                        {e.influence > 0 && <>、影响力 +{e.influence}</>}
                        {e.prestige > 0 && <>、声望 +{e.prestige}</>}。
                      </div>
                      {e.captives.length > 0 && (
                        <div>
                          押回来{' '}
                          <span className="text-ink-900">
                            {e.captives
                              .map((c) => `${c.name}·${c.familyName}（${c.rare}）`)
                              .join('、')}
                          </span>
                          —— 已经入册。
                        </div>
                      )}
                      {e.sold.length > 0 && (
                        <div className="text-ink-500">
                          {e.sold.map((x) => x.name).join('、')} 没有床位，当场卖给了中介（+
                          {e.sold.reduce((s, x) => s + x.price, 0)} 金币）。
                        </div>
                      )}
                      {e.injured.length > 0 && (
                        <div className="text-blood-700">{e.injured.join('、')} 带着伤回来。</div>
                      )}
                      {e.died.length > 0 && (
                        <div className="font-serif text-blood-700">
                          {e.died.map((f) => f.name).join('、')} 没有回来。
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {dailyReport.awayCount > 0 && (
                <p className="mt-2 font-serif text-sm text-ink-500">
                  还有 {dailyReport.awayCount} 人在外面 —— 他们不吃院里的存货。
                </p>
              )}

              {(dailyReport.finance.bought > 0 ||
                dailyReport.finance.borrowed > 0 ||
                dailyReport.finance.forcedRepay > 0 ||
                dailyReport.finance.owed > 0) && (
                <div className="mt-3 border-t border-ink-900/15 pt-2">
                  <div className="text-[10px] uppercase tracking-widest text-ink-500">钱粮</div>
                  <ul className="mt-1 space-y-0.5 font-serif text-sm leading-6 text-ink-700">
                    {dailyReport.finance.bought > 0 && (
                      <li>
                        仓里空了，临时补进生活用品 {dailyReport.finance.bought} 份，
                        <span className="tabular-nums text-blood-700">
                          花去 {dailyReport.finance.boughtCost} 金币
                        </span>
                        。
                      </li>
                    )}
                    {dailyReport.finance.interest > 0 && (
                      <li className="text-ink-500">
                        旧债滚出利息{' '}
                        <span className="tabular-nums">{dailyReport.finance.interest}</span> 金币。
                      </li>
                    )}
                    {dailyReport.finance.borrowed > 0 && (
                      <li className="text-blood-700">
                        金库见底 —— 向放贷人借了{' '}
                        <span className="tabular-nums">{dailyReport.finance.borrowed}</span> 金币。
                      </li>
                    )}
                    {dailyReport.finance.forcedRepay > 0 && (
                      <li>
                        借据到期，放贷人当场从金库里取走{' '}
                        <span className="tabular-nums">
                          {dailyReport.finance.forcedRepay.toLocaleString()}
                        </span>{' '}
                        金币。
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
                        现共欠{' '}
                        <span className="tabular-nums">
                          {dailyReport.finance.owed.toLocaleString()}
                        </span>{' '}
                        金币
                        {dailyReport.finance.daysLeft !== undefined &&
                          `，还剩 ${dailyReport.finance.daysLeft} 天`}
                        。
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
                      <span>{x.name} 被人买走了。</span>
                      <span className="tabular-nums text-ink-900">+{x.price} 金币</span>
                    </div>
                  ))}
                  {dailyReport.listings.expired.map((x) => (
                    <div key={x.fighterId} className="font-serif text-ink-500">
                      {x.name} 挂了一轮没人要，撤了牌 —— 人还在院里。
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
                  <div className="font-serif text-base text-ink-900">{dailyReport.event.title}</div>
                  <p className="mt-0.5 font-serif text-sm leading-6 text-ink-700">
                    {dailyReport.event.text}
                  </p>
                </div>
              )}

              <div className="mt-6 flex justify-end">
                <Button onClick={clearDailyReport}>知道了</Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function Stud({
  label,
  hint,
  warn,
  onClick,
}: {
  label: string
  hint: string
  warn?: boolean
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className="block w-36 rounded-sm border border-bronze-600/35 bg-sand-950/85 px-3 py-2 text-left backdrop-blur-sm transition hover:border-bronze-400 hover:bg-bronze-600/15"
    >
      <span className="block font-serif text-sm text-parchment-100">{label}</span>
      <span className={`block text-[10px] ${warn ? 'text-blood-400' : 'text-ink-300'}`}>
        {hint}
      </span>
    </button>
  )
}
