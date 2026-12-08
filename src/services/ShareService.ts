import type { SharedBattle } from '../models/Battle'
import type { ShareRepository } from '../repositories/ShareRepository'

/** 分享链接的路径前缀：/watch/<id> 打开一场别人分享的战斗（不用登录） */
export const WATCH_PATH = '/watch/'

/** 地址栏是 /watch/<id> 时返回 id */
export function watchIdFromPath(pathname: string): string | null {
  if (!pathname.startsWith(WATCH_PATH)) return null
  const id = pathname.slice(WATCH_PATH.length).replace(/\/+$/, '')
  return /^[A-Za-z0-9_-]{1,64}$/.test(id) ? id : null
}

export function watchUrl(id: string): string {
  return `${window.location.origin}${WATCH_PATH}${id}`
}

export class ShareService {
  private repo: ShareRepository
  constructor(repo: ShareRepository) {
    this.repo = repo
  }

  share(battle: SharedBattle): Promise<string> {
    return this.repo.create(battle)
  }

  load(id: string): Promise<SharedBattle | null> {
    return this.repo.get(id)
  }
}
