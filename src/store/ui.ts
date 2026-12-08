import { create } from 'zustand'

import type { ScheduledMatch } from '../domain/progression'

export type Page =
  | 'home'
  | 'recruit'
  | 'collection'
  | 'fighter-detail'
  | 'battle'
  | 'calendar'
  | 'codex'

interface UIState {
  page: Page
  selectedFighterId?: string
  /** 正在打的那一场 —— 战斗页要它来显示档次名 */
  selectedMatch?: ScheduledMatch
  navigate(page: Page, opts?: { fighterId?: string; match?: ScheduledMatch }): void
}

export const useUIStore = create<UIState>((set) => ({
  page: 'home',
  navigate(page, opts) {
    set({
      page,
      selectedFighterId: opts?.fighterId,
      // 只有进战斗页时才带赛事；回主页要清掉，免得旧场次残留
      selectedMatch: page === 'battle' ? opts?.match : undefined,
    })
  },
}))

// ?offline 沙盒：截图脚本要直接跳页
if (import.meta.env.DEV && typeof window !== 'undefined') {
  ;(window as unknown as { __uiStore?: typeof useUIStore }).__uiStore = useUIStore
}
