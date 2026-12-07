// 手机看战斗：尽量锁横屏。

/** 安卓 Chrome 全屏时可以锁横屏；不支持或被拒（iOS、非全屏）就静默忽略 */
export function tryLockLandscape() {
  const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }
  o?.lock?.('landscape').catch(() => {})
}
