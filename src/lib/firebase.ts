import { initializeApp, type FirebaseApp } from 'firebase/app'
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  browserPopupRedirectResolver,
  indexedDBLocalPersistence,
  initializeAuth,
  type Auth,
} from 'firebase/auth'
import { initializeFirestore, type Firestore } from 'firebase/firestore'

import { OFFLINE } from './offline'

const config = {
  // ?offline 沙盒没有密钥：给个占位值让 initializeAuth 不抛错，之后不会真连
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? (OFFLINE ? 'offline-sandbox' : undefined),
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

export const firebaseApp: FirebaseApp = initializeApp(config)

// 用 SDK 默认 in-memory cache —— 之前用 persistentMultipleTabManager 会让
// SDK 等 IndexedDB leader 协商，OAuth popup 回流时容易死锁。
// Phase 2.5 再加回 persistentLocalCache（不带 multi-tab manager）。
export const firestore: Firestore = initializeFirestore(firebaseApp, {})

// 显式 auth persistence：indexedDB 优先，落回 localStorage。
// 不传 persistence 字段时，initializeAuth 默认 in-memory —— 刷新就丢登录。
export const auth: Auth = initializeAuth(firebaseApp, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence],
  popupRedirectResolver: browserPopupRedirectResolver,
})

export const googleProvider = new GoogleAuthProvider()
