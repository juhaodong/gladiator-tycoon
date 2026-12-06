// Google 一键登录 + 当前用户订阅。详见 docs/08 §9。

import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as fbSignOut,
  type User,
} from 'firebase/auth'

import { auth, googleProvider } from '../lib/firebase'

export async function signInWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider)
  return cred.user
}

export async function signOut(): Promise<void> {
  await fbSignOut(auth)
}

export function subscribeAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb)
}

export function currentUser(): User | null {
  return auth.currentUser
}
