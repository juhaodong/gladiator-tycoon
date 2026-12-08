// 发版后的自救：页面还是旧的，去要的分包文件名已经换了（请求落空）。
// 自动整页刷新一次拿新版；用 sessionStorage 记时间，短时间内不重复刷，免得真出错时死循环。
const KEY = 'gladiator-tycoon.reloadedAt'
const COOLDOWN_MS = 60_000

/** 刷新了返回 true；刚刷过（还在冷却里）返回 false，由调用方把错误显示出来 */
export function reloadOnce(): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY) ?? 0)
    if (Date.now() - last < COOLDOWN_MS) return false
    sessionStorage.setItem(KEY, String(Date.now()))
  } catch {
    return false
  }
  window.location.reload()
  return true
}
