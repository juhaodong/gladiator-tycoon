import { create } from 'zustand'

import type { Fighter, StrategistType } from '../models/Fighter'
import type { Save, SaveSettings } from '../models/Save'
import { battleService, matchService, recruitService, saveService, shareService } from '../services'
import type {
  BattleReplay,
  BattleEvent,
  BattleResult,
  FallenFighter,
  SharedBattle,
} from '../models/Battle'
import type { MatchTier } from '../data/tournaments'
import { generateFighter } from '../domain/fighter/generate'
import type {
  BattleSettlement,
  DailyReport,
  MarketSlot,
  TrainingTarget,
} from '../domain/progression'
import type { MatchPlan } from '../models/Match'
import type { AskKey } from '../data/roster'
import type { ExpeditionKind } from '../data/expeditions'
import type { FacilityKey } from '../data/facilities'
import type { StoryBeatId } from '../data/story'
import type { SeasonBoonId } from '../data/season'
import { Rng, randomSeed } from '../domain/rng'
import { LLM_REPLY_LANGUAGE } from '../i18n'
import { useLocaleStore } from './locale'

interface BattleSession {
  events: readonly BattleEvent[]
  /** 战斗仍在跑时是 undefined；UI 用它判断是否显示结算 modal */
  result?: BattleResult
  /** 完成后才 set */
  replay?: BattleReplay
  /** 战利品清单（奖金 / 声望 / 门票 / 观众），结算 modal 用 */
  settlement?: BattleSettlement
  /** 本场的筹办方案 —— 看台要它的到场人数、票价、主客场；分享回放只带这几项 */
  plan: Pick<MatchPlan, 'seed' | 'hosted' | 'ticket' | 'attendance'>
  /** 赛事等级，标题用 */
  tier?: MatchTier
  /** 别人分享来的回放：只看，不结算、不回院子 */
  viewOnly?: boolean
  /** 已经分享过的话，链接 id（再点分享不重复建） */
  shareId?: string
  /** 观众入场情绪，看台 UI 从它起算 */
  startMood: number
  /** 本场打上去的社会地位新等级；没升级则 undefined */
  statusUp?: number
  /** 蓝/红方原始 roster — 用于 BattlePage 即使战斗未结束也能渲染初始状态 */
  blueRoster: readonly Fighter[]
  redRoster: readonly Fighter[]
  /** 战斗是否仍在引擎里跑 */
  running: boolean
}

interface SaveState {
  save: Save | null
  loading: boolean
  error?: string
  /**
   * 原始错误对象。error 只留了中文 message；LudusError 带着结构化 issues，
   * 界面用 i18n/glossary/ludus.ts 的 ludusErrorText() 按当前语言重拼。
   */
  errorCause?: unknown
  /** 最近一只抽到的斗士（招募页用） */
  lastRecruit?: Fighter
  /** 当前战斗会话（战斗页用） */
  battleSession?: BattleSession
  /** 最近一次"收工"的当日简报（主页用，点掉即消失） */
  lastDailyReport?: DailyReport
  /**
   * 待办的讣告队列。**战斗阵亡与远征阵亡共用这一个** ——
   * 它原本挂在 battleSession 上，于是日推进里死掉的人够不着它，
   * 远征只能在简报里报个名字。死在墙外和死在沙地上一样值得一封信。
   * 见 docs/99 §7.22。
   */
  pendingFallen: readonly FallenFighter[]
  /** 日推进正在写盘 */
  advancingDay: boolean

  loadFor(ownerId: string, managerName: string): Promise<void>
  recruit(): Promise<void>
  clearLastRecruit(): void
  /** 从奴隶市场买下一个看得见的人 */
  buyFromMarket(slot: MarketSlot): Promise<void>

  setStrategist(fighterId: string, type: StrategistType): Promise<void>
  setSettings(patch: Partial<SaveSettings>): Promise<void>
  grantGold(amount: number): Promise<void>

  /** 收工进入下一日 */
  advanceDay(): Promise<void>
  clearDailyReport(): void

  /** 还高利贷。给多少还多少。 */
  repayDebt(amount: number): Promise<void>
  /** 破产之后抹档重开 */
  restart(): Promise<void>

  /** 为讣告队列里的第一位办葬礼 / 草草处理，两者都会把 ta 移出队列 */
  buryFallen(withFuneral: boolean): Promise<void>

  /** 扩建宿舍 */
  expandBarracks(): Promise<void>
  /** 扩建庄园 */
  expandEstate(): Promise<void>
  /** 派一支队伍出远门 */
  sendExpedition(kind: ExpeditionKind, fighterIds: readonly string[]): Promise<void>
  /** 建 / 升一处设施 */
  upgradeFacility(key: FacilityKey): Promise<void>
  /** 卖给中介：当日成交，价低 */
  sellToBroker(fighterId: string): Promise<void>
  /** 挂到奴隶市场 */
  listOnMarket(fighterId: string, askKey: AskKey): Promise<void>
  /** 撤牌 */
  unlist(fighterId: string): Promise<void>
  /** 退役：不给钱，但立刻腾床 */
  retireFighter(fighterId: string): Promise<void>
  /** 剧情 / 提示演完一段 */
  markStory(id: StoryBeatId): Promise<void>
  /** 赛季结算：挑一份奖赏 */
  claimSeason(season: number, boon: SeasonBoonId): Promise<void>
  /** 进训练机构练一次（这个人今天就不能出战了） */
  trainFighter(fighterId: string, target: TrainingTarget): Promise<void>
  /** 最近一次卖人拿到多少钱，UI 闪一下 */
  lastSale?: { name: string; price: number }
  clearLastSale(): void

  /** 引导：开场信看过了 / 单子收起了。落存档，跟着账号走。 */
  markGuide(patch: { letterSeen?: boolean; dismissed?: boolean }): Promise<void>

  /** 按报名/自办时定死的方案开赛（对手、票价、到场人数都已在 plan 里）。 */
  startMatch(plan: MatchPlan): Promise<void>
  clearBattle(): void
  /** 把刚打完的这一场存成公开回放，返回分享 id（同一场只建一次） */
  shareBattle(): Promise<string>
  /** 打开别人分享来的回放 */
  watchShared(shared: SharedBattle, id: string): void
}

export const useSaveStore = create<SaveState>((set, get) => ({
  save: null,
  loading: false,
  advancingDay: false,
  pendingFallen: [],

  async loadFor(ownerId, managerName) {
    set({ loading: true, error: undefined, errorCause: undefined })
    try {
      const save = await saveService.loadOrCreate(ownerId, managerName)
      set({ save, loading: false })
    } catch (e) {
      set({ loading: false, error: (e as Error).message, errorCause: e })
    }
  },

  async recruit() {
    const save = get().save
    if (!save) return
    try {
      const { save: next, fighter } = await recruitService.recruit(save)
      set({ save: next, lastRecruit: fighter })
    } catch (e) {
      set({ error: (e as Error).message, errorCause: e })
    }
  },

  clearLastRecruit() {
    set({ lastRecruit: undefined })
  },

  async buyFromMarket(slot) {
    const save = get().save
    if (!save) return
    try {
      const { save: next, fighter } = await recruitService.buy(save, slot)
      set({ save: next, lastRecruit: fighter })
    } catch (e) {
      set({ error: (e as Error).message, errorCause: e })
    }
  },

  async setStrategist(fighterId, type) {
    const save = get().save
    if (!save) return
    const next = await saveService.updateFighter(save, fighterId, { strategist: type })
    set({ save: next })
  },

  async setSettings(patch) {
    const save = get().save
    if (!save) return
    const next: Save = { ...save, settings: { ...save.settings, ...patch } }
    await saveService.save(next)
    set({ save: next })
  },

  async grantGold(amount) {
    const save = get().save
    if (!save) return
    const next = await saveService.grantGold(save, amount)
    set({ save: next })
  },

  async advanceDay() {
    const save = get().save
    if (!save || get().advancingDay) return
    set({ advancingDay: true, error: undefined, errorCause: undefined })
    try {
      const { save: next, report } = await saveService.advanceDay(save, () =>
        generateFighter(new Rng(randomSeed())),
      )
      set({
        save: next,
        lastDailyReport: report,
        advancingDay: false,
        pendingFallen: [...get().pendingFallen, ...report.lostAbroad],
      })
    } catch (e) {
      set({ advancingDay: false, error: (e as Error).message, errorCause: e })
    }
  },

  clearDailyReport() {
    set({ lastDailyReport: undefined })
  },

  async restart() {
    const save = get().save
    if (!save) return
    set({ loading: true })
    try {
      const fresh = await saveService.restart(save.ownerId, save.manager.name)
      set({ save: fresh, loading: false, lastDailyReport: undefined, battleSession: undefined })
    } catch (e) {
      set({ loading: false, error: (e as Error).message, errorCause: e })
    }
  },

  async repayDebt(amount) {
    const save = get().save
    if (!save) return
    try {
      set({ save: await saveService.repayDebt(save, amount) })
    } catch (e) {
      set({ error: (e as Error).message, errorCause: e })
    }
  },

  async expandBarracks() {
    const save = get().save
    if (!save) return
    try {
      set({ save: await saveService.expandBarracks(save) })
    } catch (e) {
      set({ error: (e as Error).message, errorCause: e })
    }
  },

  async expandEstate() {
    const save = get().save
    if (!save) return
    try {
      set({ save: await saveService.expandEstate(save) })
    } catch (e) {
      set({ error: (e as Error).message, errorCause: e })
    }
  },

  async sendExpedition(kind, fighterIds) {
    const save = get().save
    if (!save) return
    try {
      set({ save: await saveService.sendExpedition(save, kind, fighterIds) })
    } catch (e) {
      set({ error: (e as Error).message, errorCause: e })
    }
  },

  async upgradeFacility(key) {
    const save = get().save
    if (!save) return
    try {
      set({ save: await saveService.upgradeFacility(save, key) })
    } catch (e) {
      set({ error: (e as Error).message, errorCause: e })
    }
  },

  async markStory(id) {
    const save = get().save
    if (!save) return
    try {
      set({ save: await saveService.markStory(save, id) })
    } catch (e) {
      set({ error: (e as Error).message, errorCause: e })
    }
  },

  async claimSeason(season, boon) {
    const save = get().save
    if (!save) return
    try {
      set({ save: await saveService.claimSeason(save, season, boon) })
    } catch (e) {
      set({ error: (e as Error).message, errorCause: e })
    }
  },

  async trainFighter(fighterId, target) {
    const save = get().save
    if (!save) return
    try {
      set({ save: await saveService.trainFighter(save, fighterId, target) })
    } catch (e) {
      set({ error: (e as Error).message, errorCause: e })
    }
  },

  async sellToBroker(fighterId) {
    const save = get().save
    if (!save) return
    const name = save.fighters.find((f) => f.id === fighterId)?.name ?? '某人'
    try {
      const { save: next, price } = await saveService.sellToBroker(save, fighterId)
      set({ save: next, lastSale: { name, price } })
    } catch (e) {
      set({ error: (e as Error).message, errorCause: e })
    }
  },

  async listOnMarket(fighterId, askKey) {
    const save = get().save
    if (!save) return
    try {
      set({ save: await saveService.listOnMarket(save, fighterId, askKey) })
    } catch (e) {
      set({ error: (e as Error).message, errorCause: e })
    }
  },

  async unlist(fighterId) {
    const save = get().save
    if (!save) return
    try {
      set({ save: await saveService.unlist(save, fighterId) })
    } catch (e) {
      set({ error: (e as Error).message, errorCause: e })
    }
  },

  async retireFighter(fighterId) {
    const save = get().save
    if (!save) return
    try {
      set({ save: await saveService.retireFighter(save, fighterId) })
    } catch (e) {
      set({ error: (e as Error).message, errorCause: e })
    }
  },

  clearLastSale() {
    set({ lastSale: undefined })
  },

  async buryFallen(withFuneral) {
    const { save, pendingFallen } = get()
    if (!save || pendingFallen.length === 0) return
    let next = save
    if (withFuneral) {
      try {
        next = await saveService.holdFuneral(save)
      } catch (e) {
        set({ error: (e as Error).message, errorCause: e })
        return
      }
    }
    set({ save: next, pendingFallen: pendingFallen.slice(1) })
  },

  async markGuide(patch) {
    const save = get().save
    if (!save) return
    try {
      set({ save: await saveService.markGuide(save, patch) })
    } catch (e) {
      set({ error: (e as Error).message, errorCause: e })
    }
  },

  async startMatch(plan) {
    const save = get().save
    if (!save || plan.blueIds.length === 0) return
    const blueRoster = save.fighters.filter((f) => plan.blueIds.includes(f.id))
    const startMood = matchService.startMood(save, plan.ticket, plan)

    // 立即 set 一个空 session — UI 切到 battle 页就能看见双方上场动画 + 等待提示
    set({
      battleSession: {
        events: [],
        plan,
        tier: plan.match.def.tier,
        startMood,
        blueRoster,
        redRoster: plan.redRoster,
        running: true,
      },
    })

    // 流式收集 events —— 每个 event 来都 set 新 array 引用让 useCombatSession 重 compute
    let accumulated: BattleEvent[] = []
    const onEvent = (e: BattleEvent) => {
      accumulated = [...accumulated, e]
      const cur = get().battleSession
      if (!cur || !cur.running) return // 战斗已被替换，丢弃
      set({ battleSession: { ...cur, events: accumulated } })
    }

    try {
      const {
        save: nextSave,
        output,
        replay,
        settlement,
        statusUp,
        fallen,
      } = await battleService.start({
        save,
        plan,
        startMood,
        onEvent,
        replyLanguage: LLM_REPLY_LANGUAGE[useLocaleStore.getState().locale],
      })
      const cur = get().battleSession
      // 只在当前 session 还是这场战斗时 finalize（避免 race）
      if (cur && cur.running) {
        set({
          save: nextSave,
          battleSession: {
            ...cur,
            events: output.events,
            result: output.result,
            replay,
            settlement,
            statusUp,
            running: false,
          },
          // 讣告进全局队列 —— 和远征阵亡共用同一条
          pendingFallen: [...get().pendingFallen, ...fallen],
        })
      } else {
        set({ save: nextSave })
      }
    } catch (e) {
      const cur = get().battleSession
      if (cur && cur.running) {
        set({
          battleSession: { ...cur, running: false },
          error: (e as Error).message,
          errorCause: e,
        })
      } else {
        set({ error: (e as Error).message, errorCause: e })
      }
    }
  },

  clearBattle() {
    set({ battleSession: undefined })
  },

  async shareBattle() {
    const cur = get().battleSession
    const save = get().save
    if (cur?.shareId) return cur.shareId
    if (!cur || cur.running || !cur.result) throw new Error('战斗还没打完')
    const ownerId = cur.viewOnly ? undefined : save?.ownerId
    if (!ownerId) throw new Error('没有登录')
    const id = await shareService.share({
      v: 1,
      ownerId,
      createdAt: Date.now(),
      ...(cur.tier ? { tier: cur.tier } : null),
      hosted: cur.plan.hosted,
      ticket: cur.plan.ticket,
      attendance: cur.plan.attendance,
      seed: cur.plan.seed,
      startMood: cur.startMood,
      blueRoster: cur.blueRoster,
      redRoster: cur.redRoster,
      events: cur.events,
      result: cur.result,
    })
    const now = get().battleSession
    if (now === cur) set({ battleSession: { ...cur, shareId: id } })
    return id
  },

  watchShared(shared, id) {
    set({
      battleSession: {
        events: shared.events,
        result: shared.result,
        plan: {
          seed: shared.seed,
          hosted: shared.hosted,
          ticket: shared.ticket,
          attendance: shared.attendance,
        },
        tier: shared.tier,
        startMood: shared.startMood,
        blueRoster: shared.blueRoster,
        redRoster: shared.redRoster,
        running: false,
        viewOnly: true,
        shareId: id,
      },
    })
  },
}))

// ?offline 沙盒：把 store 挂到 window 上，截图脚本好直接招人、加钱
if (import.meta.env.DEV && typeof window !== 'undefined') {
  ;(window as unknown as { __saveStore?: typeof useSaveStore }).__saveStore = useSaveStore
}
