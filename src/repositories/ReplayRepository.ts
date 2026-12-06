import { addDoc, collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore'

import { firestore } from '../lib/firebase'
import type { BattleReplay } from '../models/Battle'

export interface ReplayRepository {
  save(replay: BattleReplay): Promise<string>
  listRecent(ownerId: string, limitN: number): Promise<BattleReplay[]>
}

const REPLAYS_COL = 'replays'

export class FirebaseReplayRepository implements ReplayRepository {
  async save(replay: BattleReplay): Promise<string> {
    const docRef = await addDoc(
      collection(firestore, REPLAYS_COL),
      replay as unknown as Record<string, unknown>,
    )
    return docRef.id
  }

  async listRecent(ownerId: string, limitN: number): Promise<BattleReplay[]> {
    const q = query(
      collection(firestore, REPLAYS_COL),
      where('ownerId', '==', ownerId),
      orderBy('createdAt', 'desc'),
      limit(limitN),
    )
    const snap = await getDocs(q)
    return snap.docs.map((d) => d.data() as BattleReplay)
  }
}
