import { Bytes, addDoc, collection, doc, getDoc } from 'firebase/firestore'

import { firestore } from '../lib/firebase'
import { gunzip, gzip } from '../lib/gzip'
import type { SharedBattle } from '../models/Battle'

/**
 * 分享出去的战斗。公开可读（不登录也能看），只有本人能建。
 *
 * 整场打包成一段 gzip 过的 JSON 存进一个 Bytes 字段，而不是把事件逐个摊成字段：
 *  - Firestore 不收「数组里直接套数组」，事件里的 move.path 就是 Pos[]；
 *  - 也不收 undefined 字段值，事件里到处是可选字段；
 *  - 一场 5v5 的事件流原样有几百 KB，压一下才稳稳落在单文档 1 MiB 之内。
 */
export interface ShareRepository {
  create(battle: SharedBattle): Promise<string>
  get(id: string): Promise<SharedBattle | null>
}

const SHARES_COL = 'shares'

export class FirebaseShareRepository implements ShareRepository {
  async create(battle: SharedBattle): Promise<string> {
    const data = await gzip(JSON.stringify(battle))
    const ref = await addDoc(collection(firestore, SHARES_COL), {
      ownerId: battle.ownerId,
      createdAt: battle.createdAt,
      v: battle.v,
      data: Bytes.fromUint8Array(data),
    })
    return ref.id
  }

  async get(id: string): Promise<SharedBattle | null> {
    const snap = await getDoc(doc(firestore, SHARES_COL, id))
    if (!snap.exists()) return null
    const raw = snap.get('data') as Bytes | undefined
    if (!raw) return null
    return JSON.parse(await gunzip(raw.toUint8Array())) as SharedBattle
  }
}

/** ?offline 沙盒：放 localStorage，同一个浏览器里能打开自己分享的链接 */
export class LocalShareRepository implements ShareRepository {
  async create(battle: SharedBattle): Promise<string> {
    const id = `local${Date.now().toString(36)}`
    localStorage.setItem(`gt-share:${id}`, JSON.stringify(battle))
    return id
  }
  async get(id: string): Promise<SharedBattle | null> {
    const raw = localStorage.getItem(`gt-share:${id}`)
    return raw ? (JSON.parse(raw) as SharedBattle) : null
  }
}
