import { create } from 'zustand'

import type { ScheduledMatch } from '../domain/progression'

export type Page =
  | 'home'
  | 'recruit'
  | 'collection'
  | 'fighter-detail'
  | 'battle-setup'
  | 'battle'
  | 'calendar'

interface UIState {
  page: Page
  selectedFighterId?: string
  /** 报名中的赛事 —— battle-setup 页要知道派几个人、打的是什么档次 */
  selectedMatch?: ScheduledMatch
  navigate(page: Page, opts?: { fighterId?: string; match?: ScheduledMatch }): void
}

export const useUIStore = create<UIState>((set) => ({
  page: 'home',
  navigate(page, opts) {
    set({
      page,
      selectedFighterId: opts?.fighterId,
      // 只有进报名/战斗页时才带赛事；回主页要清掉，免得旧场次残留
      selectedMatch: page === 'battle-setup' || page === 'battle' ? opts?.match : undefined,
    })
  },
}))
