// SaveRepository 的 Firestore 实现。MVP 用单文档存档模式：docId = ownerId。
// 给 load 加 8s 超时兜底 —— 如果 Firestore SDK 卡住（IndexedDB / WebChannel 死锁），
// UI 至少能拿到错误并回退到"新存档"流程，而不是无限 loading。

import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore'

import { firestore } from '../lib/firebase'
import type { Save } from '../models/Save'
import type { SaveRepository } from './SaveRepository'

const SAVES_COL = 'saves'
const LOAD_TIMEOUT_MS = 8000

function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`${label} 超时（${ms}ms）`)), ms)
    p.then(
      (v) => {
        clearTimeout(t)
        resolve(v)
      },
      (e) => {
        clearTimeout(t)
        reject(e)
      },
    )
  })
}

export class FirebaseSaveRepository implements SaveRepository {
  async load(ownerId: string): Promise<Save | null> {
    const snap = await withTimeout(
      getDoc(doc(firestore, SAVES_COL, ownerId)),
      LOAD_TIMEOUT_MS,
      'Firestore getDoc',
    )
    if (!snap.exists()) return null
    return snap.data() as Save
  }

  async upsert(save: Save): Promise<void> {
    const payload: Save = { ...save, updatedAt: Date.now() }
    await setDoc(doc(firestore, SAVES_COL, save.ownerId), payload)
  }

  async delete(ownerId: string): Promise<void> {
    await deleteDoc(doc(firestore, SAVES_COL, ownerId))
  }
}
