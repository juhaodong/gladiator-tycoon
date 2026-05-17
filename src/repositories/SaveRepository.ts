// 存档仓储接口。具体实现见 FirebaseSaveRepository.ts。
// services/ 仅依赖此接口，不直接接触 Firestore。

import type { Save } from '../models/Save'

export interface SaveRepository {
  load(ownerId: string): Promise<Save | null>
  upsert(save: Save): Promise<void>
  delete(ownerId: string): Promise<void>
}
