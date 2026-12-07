// 立绘图：public/portraits/{流派}-{队}.webp —— 用 #portraits 摄影棚、透明底拍的 3D 亮相。
// 现在 3D 斗士的外观只随流派变（肤色、发色也按流派定，见 scene/vrm/VrmFighter 的 LOOK），
// 所以七流派 × 两队 14 张图就够了。哪天每人长得不一样了，再换成按人实时渲染。

import type React from 'react'

import type { WeaponType } from '../../data/weapons'

type Gear = 'murmillo' | 'thraex' | 'barbarian' | 'hoplo' | 'veles' | 'archer' | 'pugil'

/** 武器 → 流派：和 scene/fighter/kit.ts 的 GEAR_OF 同一张表（那边拉着 three.js，界面不引它） */
const GEAR_OF: Record<WeaponType, Gear> = {
  Shield: 'murmillo',
  Single: 'thraex',
  Double: 'barbarian',
  Long: 'hoplo',
  Spire: 'veles',
  Arrow: 'archer',
  BareHand: 'pugil',
}

export function portraitUrl(weapon: WeaponType, team: 'blue' | 'red' = 'blue'): string {
  return `${import.meta.env.BASE_URL}portraits/${GEAR_OF[weapon]}-${team}.webp`
}

export function gearOfWeapon(weapon: WeaponType): Gear {
  return GEAR_OF[weapon]
}

/** 每张立绘里脸在哪（占图宽高的比例）：卡片裁半身时让脸落在同一个位置 */
const FACE: Record<Gear, { x: number; y: number }> = {
  murmillo: { x: 0.45, y: 0.2 },
  thraex: { x: 0.43, y: 0.3 },
  barbarian: { x: 0.49, y: 0.22 },
  hoplo: { x: 0.49, y: 0.24 },
  veles: { x: 0.45, y: 0.27 },
  archer: { x: 0.46, y: 0.25 },
  pugil: { x: 0.46, y: 0.12 },
}

/**
 * 半身裁切：图放大到框高的 zoom 倍，脸摆在框里 (50%, faceAt)。
 * 返回给 <img> 的 style（框要 position: relative; overflow: hidden）。
 */
export function bustStyle(weapon: WeaponType, zoom = 2, faceAt = 0.28): React.CSSProperties {
  const f = FACE[GEAR_OF[weapon]]
  return {
    position: 'absolute',
    height: `${zoom * 100}%`,
    width: 'auto',
    maxWidth: 'none',
    top: `${(faceAt - f.y * zoom) * 100}%`,
    left: '50%',
    transform: `translateX(${-f.x * 100}%)`,
  }
}
