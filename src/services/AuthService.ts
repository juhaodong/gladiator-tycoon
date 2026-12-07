// Google 一键登录 + 当前用户订阅。详见 docs/08 §9。

import { onAuthStateChanged, signInWithPopup, signOut as fbSignOut, type User } from 'firebase/auth'

import { auth, googleProvider } from '../lib/firebase'
import { OFFLINE } from '../lib/offline'

// ?offline 沙盒里的假用户：只带界面用得到的几个字段
const OFFLINE_USER = {
  uid: 'offline',
  displayName: 'Nova',
  email: null,
} as unknown as User

export async function signInWithGoogle(): Promise<User> {
  if (OFFLINE) return OFFLINE_USER
  const cred = await signInWithPopup(auth, googleProvider)
  return cred.user
}

export async function signOut(): Promise<void> {
  if (OFFLINE) return
  await fbSignOut(auth)
}

export function subscribeAuth(cb: (user: User | null) => void): () => void {
  if (OFFLINE) {
    queueMicrotask(() => cb(OFFLINE_USER))
    return () => {}
  }
  return onAuthStateChanged(auth, cb)
}

export function currentUser(): User | null {
  if (OFFLINE) return OFFLINE_USER
  return auth.currentUser
}
