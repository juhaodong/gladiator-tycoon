import type { User } from 'firebase/auth'
import { create } from 'zustand'

import { signInWithGoogle, signOut, subscribeAuth } from '../services'

interface AuthState {
  user: User | null
  loading: boolean
  init(): () => void
  signIn(): Promise<void>
  signOut(): Promise<void>
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  loading: true,
  init() {
    return subscribeAuth((u) => set({ user: u, loading: false }))
  },
  async signIn() {
    await signInWithGoogle()
  },
  async signOut() {
    await signOut()
  },
}))
