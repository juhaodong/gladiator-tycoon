// SaveRepository / ReplayRepository 的 localStorage 实现 —— 只给 ?offline 沙盒用。

import type { BattleReplay } from '../models/Battle'
import type { Save } from '../models/Save'
import type { ReplayRepository } from './ReplayRepository'
import type { SaveRepository } from './SaveRepository'

const KEY = (ownerId: string) => `gt.offline.save.${ownerId}`

export class LocalSaveRepository implements SaveRepository {
  async load(ownerId: string): Promise<Save | null> {
    const raw = localStorage.getItem(KEY(ownerId))
    return raw ? (JSON.parse(raw) as Save) : null
  }
  async upsert(save: Save): Promise<void> {
    localStorage.setItem(KEY(save.ownerId), JSON.stringify(save))
  }
  async delete(ownerId: string): Promise<void> {
    localStorage.removeItem(KEY(ownerId))
  }
}

export class LocalReplayRepository implements ReplayRepository {
  private replays: BattleReplay[] = []
  async save(replay: BattleReplay): Promise<string> {
    this.replays.unshift(replay)
    return String(this.replays.length)
  }
  async listRecent(ownerId: string, limitN: number): Promise<BattleReplay[]> {
    return this.replays.filter((r) => r.ownerId === ownerId).slice(0, limitN)
  }
}
