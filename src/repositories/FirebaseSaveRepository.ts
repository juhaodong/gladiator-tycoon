// SaveRepository 的 Firestore 实现。MVP 用单文档存档模式：docId = ownerId。
// Firestore 自带 IndexedDB offline persistence，断网时读写仍可用。

import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore'

import { firestore } from '../lib/firebase'
import type { Save } from '../models/Save'
import type { SaveRepository } from './SaveRepository'

const SAVES_COL = 'saves'

export class FirebaseSaveRepository implements SaveRepository {
  async load(ownerId: string): Promise<Save | null> {
    const snap = await getDoc(doc(firestore, SAVES_COL, ownerId))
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
