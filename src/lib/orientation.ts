// 手机看战斗：尽量锁横屏。

/** 安卓 Chrome 全屏时可以锁横屏；不支持或被拒（iOS、非全屏）就静默忽略 */
export function tryLockLandscape() {
  const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }
  o?.lock?.('landscape').catch(() => {})
}

/** 手机战斗页收起时底部字幕条占的高度（Battle3D 的取景按它让出下边） */
export const TICKER_SHARE = 0.15
/** 横屏展开时右侧纪事侧栏占的宽度 */
export const SIDEBAR_SHARE = 0.28
