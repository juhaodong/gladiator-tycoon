import { create } from 'zustand'

export type Page = 'home' | 'recruit' | 'collection' | 'fighter-detail' | 'battle-setup' | 'battle'

interface UIState {
  page: Page
  selectedFighterId?: string
  navigate(page: Page, opts?: { fighterId?: string }): void
}

export const useUIStore = create<UIState>((set) => ({
  page: 'home',
  navigate(page, opts) {
    set({ page, selectedFighterId: opts?.fighterId })
  },
}))
