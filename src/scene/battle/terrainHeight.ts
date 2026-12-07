/** 高台台面离地多高（米）：站上去的人整个抬这么高 */
export const PLATFORM_H = 0.45

/**
 * 站在 (x, z) 的人脚下有多高：高台正上方 = 台面高，走上走下那半格是斜坡。
 * centers 是各座高台中心的世界坐标。
 */
export function elevationAt(centers: readonly [number, number][], x: number, z: number) {
  let y = 0
  for (const [cx, cz] of centers) {
    const d = Math.max(Math.abs(x - cx), Math.abs(z - cz))
    const k = Math.min(1, Math.max(0, (0.95 - d) / 0.45))
    y = Math.max(y, PLATFORM_H * k * k * (3 - 2 * k))
  }
  return y
}
