// Service 容器 — 单例。stores 与 pages 都从这里 import。
// 想换 repo 实现（mock / 本地）时只在这里 swap。

import { FirebaseSaveRepository } from '../repositories/FirebaseSaveRepository'
import { FirebaseReplayRepository } from '../repositories/ReplayRepository'
import { LocalReplayRepository, LocalSaveRepository } from '../repositories/LocalSaveRepository'
import { FirebaseShareRepository, LocalShareRepository } from '../repositories/ShareRepository'
import { OFFLINE } from '../lib/offline'
import { BattleService } from './BattleService'
import { MatchService } from './MatchService'
import { RecruitService } from './RecruitService'
import { SaveService } from './SaveService'
import { ShareService } from './ShareService'

// ?offline 沙盒（仅开发服务器）：存档放 localStorage，不碰 Firestore
const saveRepo = OFFLINE ? new LocalSaveRepository() : new FirebaseSaveRepository()
const replayRepo = OFFLINE ? new LocalReplayRepository() : new FirebaseReplayRepository()
const shareRepo = OFFLINE ? new LocalShareRepository() : new FirebaseShareRepository()

export const saveService = new SaveService(saveRepo)
export const recruitService = new RecruitService(saveService)
export const battleService = new BattleService(saveService, replayRepo)
export const matchService = new MatchService()
export const shareService = new ShareService(shareRepo)

export { signInWithGoogle, signOut, subscribeAuth, currentUser } from './AuthService'
