// Service 容器 — 单例。stores 与 pages 都从这里 import。
// 想换 repo 实现（mock / 本地）时只在这里 swap。

import { FirebaseSaveRepository } from '../repositories/FirebaseSaveRepository'
import { FirebaseReplayRepository } from '../repositories/ReplayRepository'
import { BattleService } from './BattleService'
import { MatchService } from './MatchService'
import { RecruitService } from './RecruitService'
import { SaveService } from './SaveService'

const saveRepo = new FirebaseSaveRepository()
const replayRepo = new FirebaseReplayRepository()

export const saveService = new SaveService(saveRepo)
export const recruitService = new RecruitService(saveService)
export const battleService = new BattleService(saveService, replayRepo)
export const matchService = new MatchService()

export { signInWithGoogle, signOut, subscribeAuth, currentUser } from './AuthService'
