import { create } from 'zustand'

import type { Fighter, StrategistType } from '../models/Fighter'
import type { Save, SaveSettings } from '../models/Save'
import { battleService, recruitService, saveService } from '../services'
import type { BattleReplay, BattleEvent, BattleResult } from '../models/Battle'
import { generateFighter } from '../domain/fighter/generate'
import { Rng, randomSeed } from '../domain/rng'
import { LLM_REPLY_LANGUAGE } from '../i18n'
import { useLocaleStore } from './locale'

interface BattleSession {
  events: readonly BattleEvent[]
  /** 战斗仍在跑时是 undefined；UI 用它判断是否显示结算 modal */
  result?: BattleResult
  /** 完成后才 set */
  replay?: BattleReplay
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
  /** 最近一只抽到的斗士（招募页用） */
  lastRecruit?: Fighter
  /** 当前战斗会话（战斗页用） */
  battleSession?: BattleSession

  loadFor(ownerId: string, managerName: string): Promise<void>
  recruit(): Promise<void>
  clearLastRecruit(): void

  setStrategist(fighterId: string, type: StrategistType): Promise<void>
  setSettings(patch: Partial<SaveSettings>): Promise<void>
  grantGold(amount: number): Promise<void>

  /** 派多名己方斗士开打，红方按相同人数随机生成 */
  startMatch(blueIds: readonly string[]): Promise<void>
  clearBattle(): void
}

function makeNpcRoster(seed: number, count: number): Fighter[] {
  const rng = new Rng(seed)
  const npcs: Fighter[] = []
  for (let i = 0; i < count; i++) npcs.push(generateFighter(rng))
  return npcs
}

export const useSaveStore = create<SaveState>((set, get) => ({
  save: null,
  loading: false,

  async loadFor(ownerId, managerName) {
    set({ loading: true, error: undefined })
    try {
      const save = await saveService.loadOrCreate(ownerId, managerName)
      set({ save, loading: false })
    } catch (e) {
      set({ loading: false, error: (e as Error).message })
    }
  },

  async recruit() {
    const save = get().save
    if (!save) return
    try {
      const { save: next, fighter } = await recruitService.recruit(save)
      set({ save: next, lastRecruit: fighter })
    } catch (e) {
      set({ error: (e as Error).message })
    }
  },

  clearLastRecruit() {
    set({ lastRecruit: undefined })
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

  async startMatch(blueIds) {
    const save = get().save
    if (!save || blueIds.length === 0) return
    const seed = randomSeed()
    const red = makeNpcRoster(seed, blueIds.length)
    const blueRoster = save.fighters.filter((f) => blueIds.includes(f.id))

    // 立即 set 一个空 session — UI 切到 battle 页就能看见双方上场动画 + 等待提示
    set({
      battleSession: {
        events: [],
        blueRoster,
        redRoster: red,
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
      } = await battleService.start({
        save,
        blueIds,
        redRoster: red,
        seed,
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
            running: false,
          },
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
        })
      } else {
        set({ error: (e as Error).message })
      }
    }
  },

  clearBattle() {
    set({ battleSession: undefined })
  },
}))
