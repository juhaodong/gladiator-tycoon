// 3D 场景的共用配色。和 src/index.css 的 --color-* 是同一套颜色：
// 羊皮纸、青铜、血红、沙地。three.js 读不到 CSS 变量，所以在这里抄一份。

export const PALETTE = {
  sand: '#c9a46a',
  sandDark: '#9c7a48',
  sandLight: '#e0c28a',
  stone: '#b8a88c',
  stoneDark: '#7d6f5a',
  bronze: '#c08a3e',
  bronzeDark: '#8a5a1f',
  iron: '#8f949a',
  ironDark: '#5c6066',
  wood: '#6e4a2a',
  woodLight: '#9a6d40',
  leather: '#5a3a22',
  leatherLight: '#7a5232',
  blood: '#8a1c1c',
  ink: '#241a10',
  parchment: '#f1e8c8',
  sky: '#2a2119',
  blue: '#5b7fbf',
  red: '#a13a30',
} as const
