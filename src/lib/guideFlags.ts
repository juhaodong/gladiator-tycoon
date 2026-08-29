// 引导的两个本地标记。**只记在浏览器里**，不进存档：
// 引导是"这台设备上的这个人第一次玩"这件事，换设备重新看一遍反而是对的。

const LETTER_KEY = 'gt.guide.letterSeen'
const DISMISS_KEY = 'gt.guide.dismissed'
const HOSTED_KEY = 'gt.guide.hosted'

function read(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}

function write(key: string, v: boolean): void {
  try {
    localStorage.setItem(key, v ? '1' : '0')
  } catch {
    // 隐私模式：这次会话内仍然生效
  }
}

export const guideFlags = {
  letterSeen: () => read(LETTER_KEY),
  markLetterSeen: () => write(LETTER_KEY, true),
  dismissed: () => read(DISMISS_KEY),
  dismiss: () => write(DISMISS_KEY, true),
  /** 自办过一场 —— playedMatchIds 收工会清空，事后查不出来，所以在这儿留一笔 */
  hosted: () => read(HOSTED_KEY),
  markHosted: () => write(HOSTED_KEY, true),
}
